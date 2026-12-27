import type { Issue, LoadedYamlBundle } from 'any-dsl-core/browser';
import { createIssue } from 'any-dsl-core/browser';
import type { LdcRenderPackageSource } from './types/render-package.js';

interface ParsedRenderPackage {
  source: LdcRenderPackageSource;
  bundle: LoadedYamlBundle;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function normalizePath(value: string, basePath = ''): string | undefined {
  if (!value || value.includes('\\') || value.startsWith('/') || /^[a-z]+:/i.test(value)) {
    return undefined;
  }
  const parts = basePath ? basePath.split('/').slice(0, -1) : [];
  for (const part of value.split('/')) {
    if (!part || part === '.') continue;
    if (part === '..') {
      if (parts.length === 0) return undefined;
      parts.pop();
    } else {
      parts.push(part);
    }
  }
  return parts.join('/');
}

function textContent(content: string | Uint8Array | undefined): string | undefined {
  if (typeof content === 'string') return content;
  if (content instanceof Uint8Array) return new TextDecoder().decode(content);
  return undefined;
}

function collectMatches(source: string, pattern: RegExp): string[] {
  return [...source.matchAll(pattern)].map((match) => match[1] ?? '');
}

const htmlEntityNames: Record<string, string> = {
  amp: '&',
  apos: "'",
  colon: ':',
  gt: '>',
  lpar: '(',
  lt: '<',
  newline: '\n',
  nbsp: '\u00a0',
  num: '#',
  period: '.',
  quot: '"',
  rpar: ')',
  semi: ';',
  sol: '/',
  tab: '\t',
};

function decodeHtmlEntities(value: string): string {
  return value.replace(
    /&(?:#([0-9]+)|#x([0-9a-f]+)|([a-z][a-z0-9]+));?/gi,
    (match, dec, hex, name) => {
      if (dec !== undefined || hex !== undefined) {
        const codePoint = Number.parseInt(dec ?? hex, dec !== undefined ? 10 : 16);
        return Number.isInteger(codePoint) && codePoint > 0 && codePoint <= 0x10ffff
          ? String.fromCodePoint(codePoint)
          : '\ufffd';
      }
      return htmlEntityNames[String(name).toLowerCase()] ?? match;
    },
  );
}

function decodeCssEscapes(value: string): string {
  return value.replace(
    /\\([0-9a-f]{1,6})(?:\r\n|[ \n\r\t\f])?|\\([^\r\n\f0-9a-f])/gi,
    (match, hex, character) => {
      if (hex !== undefined) {
        const codePoint = Number.parseInt(hex, 16);
        return codePoint > 0 && codePoint <= 0x10ffff ? String.fromCodePoint(codePoint) : '\ufffd';
      }
      return character ?? match;
    },
  );
}

function compactResourceValue(value: string): string {
  let output = '';
  for (const character of value) {
    const codePoint = character.codePointAt(0) ?? 0;
    if (codePoint <= 0x20 || codePoint === 0x7f) continue;
    output += character;
  }
  return output;
}

function isUnsafeResourcePath(value: string): boolean {
  const compact = compactResourceValue(value);
  return (
    /^[a-z][a-z0-9+.-]*:/i.test(compact) ||
    compact.startsWith('//') ||
    compact.startsWith('/') ||
    compact.includes('\\')
  );
}

function resourceError(
  value: string,
  basePath: string,
  files: Map<string, string | Uint8Array>,
  kind: 'template' | 'stylesheet',
): string | undefined {
  const trimmed = value.trim();
  const compact = compactResourceValue(trimmed);
  if (compact.startsWith('#')) return undefined;
  if (!trimmed || isUnsafeResourcePath(trimmed)) {
    return kind === 'template'
      ? `Template resource "${value}" is missing or unsafe`
      : `Stylesheet resource "${value}" is missing or unsafe`;
  }
  const path = normalizePath(trimmed, basePath);
  if (!path || !files.has(path)) {
    return kind === 'template'
      ? `Template resource "${value}" is missing or unsafe`
      : `Stylesheet resource "${value}" is missing or unsafe`;
  }
  return undefined;
}

interface TemplateAttribute {
  name: string;
  value: string;
}

interface TemplateTag {
  name: string;
  attributes: TemplateAttribute[];
}

function parseTemplateTags(template: string): TemplateTag[] {
  const tags: TemplateTag[] = [];
  let index = 0;
  while (index < template.length) {
    const tagStart = template.indexOf('<', index);
    if (tagStart === -1) break;
    index = tagStart + 1;
    if (template.startsWith('!--', index)) {
      const commentEnd = template.indexOf('-->', index + 3);
      if (commentEnd !== -1) {
        index = commentEnd + 3;
        continue;
      }
    }
    let closing = false;
    if (template[index] === '/') {
      closing = true;
      index += 1;
    }
    while (index < template.length && /\s/.test(template[index] ?? '')) index += 1;
    if (!/[a-z]/i.test(template[index] ?? '')) continue;
    const nameStart = index;
    while (index < template.length && /[a-z0-9:-]/i.test(template[index] ?? '')) index += 1;
    const name = template.slice(nameStart, index).toLowerCase();
    const attributes: TemplateAttribute[] = [];
    while (index < template.length) {
      while (index < template.length && /\s/.test(template[index] ?? '')) index += 1;
      const char = template[index];
      if (char === undefined) break;
      if (char === '>') {
        index += 1;
        break;
      }
      if (char === '/') {
        index += 1;
        continue;
      }
      const attributeStart = index;
      while (index < template.length && !/[\s=>/]/.test(template[index] ?? '')) {
        index += 1;
      }
      if (index === attributeStart) {
        index += 1;
        continue;
      }
      const attributeName = template.slice(attributeStart, index).toLowerCase();
      while (index < template.length && /\s/.test(template[index] ?? '')) index += 1;
      let attributeValue = '';
      if (template[index] === '=') {
        index += 1;
        while (index < template.length && /\s/.test(template[index] ?? '')) index += 1;
        const quote = template[index];
        if (quote === '"' || quote === "'") {
          index += 1;
          const valueStart = index;
          while (index < template.length && template[index] !== quote) index += 1;
          attributeValue = template.slice(valueStart, index);
          if (index < template.length) index += 1;
        } else {
          const valueStart = index;
          while (index < template.length && !/[\s>]/.test(template[index] ?? '')) index += 1;
          attributeValue = template.slice(valueStart, index);
        }
      }
      if (!closing) {
        attributes.push({ name: attributeName, value: decodeHtmlEntities(attributeValue) });
      }
    }
    tags.push({ name, attributes });
  }
  return tags;
}

function validateHtmlTemplate(
  template: string,
  templatePath: string,
  files: Map<string, string | Uint8Array>,
  bindings: Record<string, unknown>,
): string[] {
  const errors: string[] = [];
  const forbiddenTags = new Set([
    'applet',
    'base',
    'embed',
    'foreignobject',
    'frame',
    'frameset',
    'iframe',
    'link',
    'math',
    'meta',
    'noscript',
    'object',
    'portal',
    'script',
    'style',
    'svg',
    'template',
  ]);
  const urlAttributes = new Set([
    'action',
    'background',
    'cite',
    'data',
    'formaction',
    'href',
    'longdesc',
    'manifest',
    'poster',
    'src',
    'usemap',
    'xlink:href',
  ]);
  for (const tag of parseTemplateTags(template)) {
    if (forbiddenTags.has(tag.name)) {
      errors.push('Template contains a forbidden executable or document-level element');
    }
    for (const attribute of tag.attributes) {
      if (
        attribute.name.startsWith('on') ||
        attribute.name === 'style' ||
        attribute.name === 'srcdoc'
      ) {
        errors.push('Template must not contain inline event handlers or inline styles');
        continue;
      }
      if (urlAttributes.has(attribute.name)) {
        const error = resourceError(attribute.value, templatePath, files, 'template');
        if (error) errors.push(error);
      } else if (attribute.name === 'srcset' || attribute.name === 'imagesrcset') {
        for (const candidate of attribute.value.split(',')) {
          const resource = candidate.trim().split(/\s+/)[0] ?? '';
          const error = resourceError(resource, templatePath, files, 'template');
          if (error) errors.push(error);
        }
      } else if (attribute.name === 'ping') {
        for (const resource of attribute.value.split(/\s+/).filter(Boolean)) {
          const error = resourceError(resource, templatePath, files, 'template');
          if (error) errors.push(error);
        }
      }
    }
  }

  const props = new Set(Array.isArray(bindings.props) ? bindings.props : []);
  const slots = new Set(Array.isArray(bindings.slots) ? bindings.slots : []);
  for (const prop of collectMatches(template, /\bdata-crp-prop\s*=\s*["']([^"']+)["']/gi)) {
    if (!props.has(prop)) errors.push(`Template binds undeclared prop "${prop}"`);
  }
  for (const prop of collectMatches(template, /\bdata-crp-style\s*=\s*["']([^"']+)["']/gi)) {
    if (prop !== 'style') errors.push(`Template uses unsupported style binding "${prop}"`);
    if (!props.has(prop)) errors.push(`Template binds undeclared prop "${prop}"`);
  }
  for (const classBinding of collectMatches(
    template,
    /\bdata-crp-class\s*=\s*["']([^"']+)["']/gi,
  )) {
    for (const prop of classBinding.split(/\s+/).filter(Boolean)) {
      if (!/^[A-Za-z][A-Za-z0-9_-]*$/.test(prop)) {
        errors.push(`Template uses invalid class binding "${prop}"`);
      } else if (!props.has(prop)) {
        errors.push(`Template binds undeclared prop "${prop}"`);
      }
    }
  }
  const allowedAttributes = new Set(['checked', 'disabled', 'hidden', 'readonly', 'required']);
  for (const attributeBinding of collectMatches(
    template,
    /\bdata-crp-attr\s*=\s*["']([^"']+)["']/gi,
  )) {
    for (const prop of attributeBinding.split(/\s+/).filter(Boolean)) {
      if (!allowedAttributes.has(prop)) {
        errors.push(`Template uses unsupported attribute binding "${prop}"`);
      } else if (!props.has(prop)) {
        errors.push(`Template binds undeclared prop "${prop}"`);
      }
    }
  }
  for (const slot of collectMatches(template, /\bdata-crp-slot\s*=\s*["']([^"']+)["']/gi)) {
    if (!slots.has(slot)) errors.push(`Template binds undeclared slot "${slot}"`);
  }
  if (collectMatches(template, /\bdata-crp-children\b/gi).length > 1) {
    errors.push('Template may contain at most one children binding');
  }
  if (/\bdata-crp-children\b/i.test(template) && bindings.children !== true) {
    errors.push('Template binds children but the manifest does not declare child support');
  }

  return errors;
}

function validateCssResourcePaths(
  css: string,
  cssPath: string,
  files: Map<string, string | Uint8Array>,
): string[] {
  const errors: string[] = [];
  const decoded = decodeCssEscapes(css.replace(/\/\*[\s\S]*?\*\//g, ''));
  if (/@import\b|expression\s*\(|-moz-binding|behavior\s*:/i.test(decoded)) {
    errors.push('Stylesheet contains a forbidden import or executable CSS feature');
  }
  for (const model of decoded.matchAll(/url\(\s*(?:"([^"]*)"|'([^']*)'|([^)\s]+))\s*\)/gi)) {
    const resource = model[1] ?? model[2] ?? model[3] ?? '';
    const error = resourceError(resource, cssPath, files, 'stylesheet');
    if (error) errors.push(error);
  }
  return errors;
}

function validateRenderPackageRelations(
  project: unknown,
  projectFileName: string,
  componentDefinitions: readonly unknown[],
  packages: readonly ParsedRenderPackage[],
): Issue[] {
  const issues: Issue[] = [];
  const definitions = new Map<string, Record<string, unknown>>();
  for (const definition of componentDefinitions) {
    if (!isRecord(definition) || typeof definition.type !== 'string') continue;
    definitions.set(definition.type, definition);
  }

  const packagesByReference = new Map<string, Record<string, unknown>>();
  for (const { source, bundle } of packages) {
    if (!isRecord(bundle.value)) continue;
    const manifest = bundle.value;
    if (typeof manifest.id !== 'string' || typeof manifest.version !== 'string') continue;
    const reference = `${manifest.id}@${manifest.version}`;
    const previous = packagesByReference.get(reference);
    if (previous) {
      issues.push(
        createIssue(
          'duplicate-render-package',
          `Render package "${reference}" is declared more than once`,
          '/id',
          { file: source.fileName, bundle },
        ),
      );
    } else {
      packagesByReference.set(reference, manifest);
    }

    if (!isRecord(manifest.component) || typeof manifest.component.type !== 'string') continue;
    const componentType = manifest.component.type;
    const component = definitions.get(componentType);
    if (!component) {
      issues.push(
        createIssue(
          'render-package-component-not-found',
          `Render package "${reference}" refers to unknown component "${componentType}"`,
          '/component/type',
          { file: source.fileName, bundle },
        ),
      );
      continue;
    }
    if (manifest.component.version !== component.version) {
      issues.push(
        createIssue(
          'render-package-component-version-mismatch',
          `Render package "${reference}" targets ${componentType} version ${String(manifest.component.version)}, but the catalog declares version ${String(component.version)}`,
          '/component/version',
          { file: source.fileName, bundle },
        ),
      );
    }

    const bindings = isRecord(manifest.bindings) ? manifest.bindings : {};
    const propsType = isRecord(component.propsType) ? component.propsType : {};
    const fields =
      propsType.type === 'object' && isRecord(propsType.fields) ? propsType.fields : undefined;
    if (fields && Array.isArray(bindings.props)) {
      for (const prop of bindings.props) {
        if (typeof prop === 'string' && !Object.hasOwn(fields, prop)) {
          issues.push(
            createIssue(
              'render-package-prop-not-found',
              `Render package "${reference}" binds unknown ${componentType} prop "${prop}"`,
              '/bindings/props',
              { file: source.fileName, bundle },
            ),
          );
        }
      }
    }

    const capabilities = isRecord(component.capabilities) ? component.capabilities : {};
    const componentSlots = Array.isArray(capabilities.slots) ? capabilities.slots : [];
    if (Array.isArray(bindings.slots)) {
      for (const slot of bindings.slots) {
        if (typeof slot === 'string' && !componentSlots.includes(slot)) {
          issues.push(
            createIssue(
              'render-package-slot-not-found',
              `Render package "${reference}" binds undeclared ${componentType} slot "${slot}"`,
              '/bindings/slots',
              { file: source.fileName, bundle },
            ),
          );
        }
      }
    }

    const files = new Map(source.files.map(({ path, content }) => [path, content]));
    if (!isRecord(manifest.variants)) continue;
    if (
      typeof manifest.defaultVariant !== 'string' ||
      !Object.hasOwn(manifest.variants, manifest.defaultVariant)
    ) {
      issues.push(
        createIssue(
          'render-package-default-variant-not-found',
          `Render package "${reference}" has no variant "${String(manifest.defaultVariant)}"`,
          '/defaultVariant',
          { file: source.fileName, bundle },
        ),
      );
    }

    for (const [variantName, variant] of Object.entries(manifest.variants)) {
      if (!isRecord(variant)) continue;
      const templatePath =
        typeof variant.template === 'string' ? normalizePath(variant.template) : undefined;
      if (!templatePath) {
        issues.push(
          createIssue(
            'render-package-invalid-path',
            `Variant "${variantName}" has an unsafe template path`,
            `/variants/${variantName}/template`,
            { file: source.fileName, bundle },
          ),
        );
      } else {
        const template = textContent(files.get(templatePath));
        if (template === undefined) {
          issues.push(
            createIssue(
              'render-package-asset-not-found',
              `Template file "${variant.template}" was not found`,
              `/variants/${variantName}/template`,
              { file: source.fileName, bundle },
            ),
          );
        } else {
          for (const message of validateHtmlTemplate(template, templatePath, files, bindings)) {
            issues.push(
              createIssue(
                'render-package-unsafe-template',
                message,
                `/variants/${variantName}/template`,
                { file: source.fileName, bundle },
              ),
            );
          }
        }
      }

      if (!Array.isArray(variant.styles)) continue;
      for (const [styleIndex, stylePathValue] of variant.styles.entries()) {
        const stylePath =
          typeof stylePathValue === 'string' ? normalizePath(stylePathValue) : undefined;
        if (!stylePath) {
          issues.push(
            createIssue(
              'render-package-invalid-path',
              `Variant "${variantName}" has an unsafe stylesheet path`,
              `/variants/${variantName}/styles/${styleIndex}`,
              { file: source.fileName, bundle },
            ),
          );
          continue;
        }
        const css = textContent(files.get(stylePath));
        if (css === undefined) {
          issues.push(
            createIssue(
              'render-package-asset-not-found',
              `Stylesheet file "${stylePathValue}" was not found`,
              `/variants/${variantName}/styles/${styleIndex}`,
              { file: source.fileName, bundle },
            ),
          );
          continue;
        }
        for (const message of validateCssResourcePaths(css, stylePath, files)) {
          issues.push(
            createIssue(
              'render-package-unsafe-stylesheet',
              message,
              `/variants/${variantName}/styles/${styleIndex}`,
              { file: source.fileName, bundle },
            ),
          );
        }
      }
    }
  }

  const projectRecord = isRecord(project) ? project : {};
  const renderers = isRecord(projectRecord.renderers) ? projectRecord.renderers : {};
  for (const [componentType, selection] of Object.entries(renderers)) {
    if (!definitions.has(componentType)) {
      issues.push(
        createIssue(
          'renderer-component-not-found',
          `Renderer selection refers to unknown component "${componentType}"`,
          `/renderers/${componentType}`,
          { file: projectFileName },
        ),
      );
      continue;
    }
    if (
      !isRecord(selection) ||
      typeof selection.package !== 'string' ||
      typeof selection.version !== 'string'
    ) {
      continue;
    }
    const reference = `${selection.package}@${selection.version}`;
    const manifest = packagesByReference.get(reference);
    if (!manifest) {
      issues.push(
        createIssue(
          'render-package-not-found',
          `Render package "${reference}" is not loaded`,
          `/renderers/${componentType}/package`,
          { file: projectFileName },
        ),
      );
      continue;
    }
    if (!isRecord(manifest.component) || manifest.component.type !== componentType) {
      issues.push(
        createIssue(
          'render-package-component-mismatch',
          `Render package "${reference}" does not render component "${componentType}"`,
          `/renderers/${componentType}/package`,
          { file: projectFileName },
        ),
      );
      continue;
    }
    if (
      typeof selection.variant === 'string' &&
      isRecord(manifest.variants) &&
      !Object.hasOwn(manifest.variants, selection.variant)
    ) {
      issues.push(
        createIssue(
          'render-package-variant-not-found',
          `Render package "${reference}" does not provide variant "${selection.variant}"`,
          `/renderers/${componentType}/variant`,
          { file: projectFileName },
        ),
      );
    }
  }
  return issues;
}

export type { ParsedRenderPackage };
export { validateRenderPackageRelations };
