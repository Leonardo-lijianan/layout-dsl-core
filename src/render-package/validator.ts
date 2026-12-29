import type { Issue, LoadedYamlBundle } from 'any-dsl-core/browser';
import { createIssue } from 'any-dsl-core/browser';
import type { ConditionExpression, TemplatePart, ValuePath } from './template-expression.js';
import {
  directCrpProperty,
  parseConditionTemplate,
  parseLoopExpression,
  parseTemplateParts,
} from './template-expression.js';
import type { RenderPackageSource } from './types.js';

interface ParsedRenderPackage {
  source: RenderPackageSource;
  bundle: LoadedYamlBundle;
}

type TypeNodeRecord = Record<string, unknown>;
type CoarseType = 'string' | 'number' | 'boolean' | 'null' | 'array' | 'object' | 'unknown';

interface TemplateAttribute {
  name: string;
  value: string;
}

interface TemplateElementNode {
  kind: 'element';
  name: string;
  attributes: TemplateAttribute[];
  children: TemplateNode[];
}

interface TemplateTextNode {
  kind: 'text';
  value: string;
}

type TemplateNode = TemplateElementNode | TemplateTextNode;

interface TemplateScopeFrame {
  variable: string;
  type: TypeNodeRecord | undefined;
}

interface TemplateScope {
  frames: TemplateScopeFrame[];
}

interface TemplateValidationContext {
  props: ReadonlySet<string>;
  slots: ReadonlySet<string>;
  propsType: TypeNodeRecord | undefined;
  capabilities: Record<string, unknown>;
  componentType: string;
  componentSlots: readonly unknown[];
  types: Readonly<Record<string, unknown>>;
  files: Map<string, string | Uint8Array>;
  templatePath: string;
  errors: string[];
}

interface PathResolution {
  type?: TypeNodeRecord;
  error?: string;
}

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

const structuralAttributes = new Set(['crp-if', 'crp-else-if', 'crp-else', 'crp-each']);

const voidTags = new Set([
  'area',
  'base',
  'br',
  'col',
  'embed',
  'hr',
  'img',
  'input',
  'link',
  'meta',
  'param',
  'source',
  'track',
  'wbr',
]);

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

function parseTemplateNodes(template: string): TemplateNode[] {
  const root: TemplateElementNode = {
    kind: 'element',
    name: '#root',
    attributes: [],
    children: [],
  };
  const stack: TemplateElementNode[] = [root];
  let index = 0;

  const appendText = (value: string): void => {
    if (!value) return;
    stack[stack.length - 1]?.children.push({
      kind: 'text',
      value: decodeHtmlEntities(value),
    });
  };

  while (index < template.length) {
    const tagStart = template.indexOf('<', index);
    if (tagStart === -1) {
      appendText(template.slice(index));
      break;
    }
    if (tagStart > index) appendText(template.slice(index, tagStart));
    index = tagStart;

    if (template.startsWith('<!--', index)) {
      const commentEnd = template.indexOf('-->', index + 4);
      index = commentEnd === -1 ? template.length : commentEnd + 3;
      continue;
    }
    if (template.startsWith('<!', index)) {
      const declarationEnd = template.indexOf('>', index + 2);
      index = declarationEnd === -1 ? template.length : declarationEnd + 1;
      continue;
    }
    if (template.startsWith('</', index)) {
      index += 2;
      while (index < template.length && /\s/.test(template[index] ?? '')) index += 1;
      const nameStart = index;
      while (index < template.length && /[a-z0-9:-]/i.test(template[index] ?? '')) index += 1;
      const name = template.slice(nameStart, index).toLowerCase();
      const closeTagEnd = template.indexOf('>', index);
      index = closeTagEnd === -1 ? template.length : closeTagEnd + 1;
      for (let stackIndex = stack.length - 1; stackIndex > 0; stackIndex -= 1) {
        if (stack[stackIndex]?.name === name) {
          stack.length = stackIndex;
          break;
        }
      }
      continue;
    }

    if (!/[a-z]/i.test(template[index + 1] ?? '')) {
      appendText('<');
      index += 1;
      continue;
    }
    index += 1;
    const nameStart = index;
    while (index < template.length && /[a-z0-9:-]/i.test(template[index] ?? '')) index += 1;
    const name = template.slice(nameStart, index).toLowerCase();
    const attributes: TemplateAttribute[] = [];
    let selfClosing = false;

    while (index < template.length) {
      while (index < template.length && /\s/.test(template[index] ?? '')) index += 1;
      const character = template[index];
      if (character === undefined) break;
      if (character === '>') {
        index += 1;
        break;
      }
      if (character === '/') {
        if (template[index + 1] === '>') {
          selfClosing = true;
          index += 2;
          break;
        }
        index += 1;
        continue;
      }
      const attributeStart = index;
      while (index < template.length && !/[\s=>/]/.test(template[index] ?? '')) index += 1;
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
      attributes.push({ name: attributeName, value: decodeHtmlEntities(attributeValue) });
    }

    const node: TemplateElementNode = { kind: 'element', name, attributes, children: [] };
    stack[stack.length - 1]?.children.push(node);
    if (!selfClosing && !voidTags.has(name)) stack.push(node);
  }

  return root.children;
}

function getAttribute(node: TemplateElementNode, name: string): TemplateAttribute | undefined {
  return node.attributes.find((attribute) => attribute.name === name);
}

function derefType(
  value: unknown,
  types: Readonly<Record<string, unknown>>,
  seen = new Set<string>(),
): TypeNodeRecord | undefined {
  if (!isRecord(value)) return undefined;
  if (value.type !== 'ref') return value;
  const ref = value.ref;
  if (typeof ref !== 'string' || ref.includes('#') || seen.has(ref)) return undefined;
  const target = types[ref];
  if (!isRecord(target)) return undefined;
  seen.add(ref);
  return derefType(target, types, seen);
}

function unionTypeOf(types: readonly (TypeNodeRecord | undefined)[]): TypeNodeRecord | undefined {
  if (types.length === 0 || types.some((type) => type === undefined)) return undefined;
  const present = types as TypeNodeRecord[];
  if (present.length === 1) return present[0];
  if (present.every((type) => type.type === 'dynamic')) return { type: 'dynamic' };
  return { type: 'union', union: present };
}

function propertyTypeOf(
  value: unknown,
  name: string,
  types: Readonly<Record<string, unknown>>,
): TypeNodeRecord | undefined {
  const resolved = derefType(value, types);
  if (!resolved) return undefined;
  if (resolved.type === 'dynamic') return { type: 'dynamic' };
  if (resolved.type === 'object') {
    const fields = isRecord(resolved.fields) ? resolved.fields : undefined;
    if (fields && Object.hasOwn(fields, name)) {
      return isRecord(fields[name]) ? (fields[name] as TypeNodeRecord) : undefined;
    }
    const additional = resolved.additionalProperties;
    if (additional === true) return { type: 'dynamic' };
    if (isRecord(additional)) return additional;
    return undefined;
  }
  if (resolved.type === 'union') {
    if (!Array.isArray(resolved.union)) return undefined;
    return unionTypeOf(resolved.union.map((branch) => propertyTypeOf(branch, name, types)));
  }
  return undefined;
}

function indexTypeOf(
  value: unknown,
  types: Readonly<Record<string, unknown>>,
): TypeNodeRecord | undefined {
  const resolved = derefType(value, types);
  if (!resolved) return undefined;
  if (resolved.type === 'dynamic') return { type: 'dynamic' };
  if (resolved.type === 'array' || resolved.type === 'map') {
    return isRecord(resolved.of) ? (resolved.of as TypeNodeRecord) : undefined;
  }
  if (resolved.type === 'object') {
    if (resolved.additionalProperties === true) return { type: 'dynamic' };
    if (isRecord(resolved.additionalProperties)) return resolved.additionalProperties;
    return undefined;
  }
  if (resolved.type === 'union') {
    if (!Array.isArray(resolved.union)) return undefined;
    return unionTypeOf(resolved.union.map((branch) => indexTypeOf(branch, types)));
  }
  return undefined;
}

function formatPath(path: ValuePath): string {
  let output = path.root;
  for (const step of path.steps) {
    if (step.kind === 'property') {
      output += `.${step.name}`;
    } else {
      output += `[${typeof step.key === 'number' ? String(step.key) : formatPath(step.key)}]`;
    }
  }
  return output;
}

function resolveTemplatePath(
  path: ValuePath,
  scope: TemplateScope,
  context: TemplateValidationContext,
): PathResolution {
  let current: TypeNodeRecord | undefined;
  if (path.root === 'crp') {
    if (path.steps.length === 0) {
      return { error: 'Template interpolation must access a crp property' };
    }
    const firstStep = path.steps[0];
    if (firstStep?.kind !== 'property') {
      return { error: 'Template interpolation must start with a crp property name' };
    }
    if (!context.props.has(firstStep.name)) {
      return { error: `Template binds undeclared prop "${firstStep.name}"` };
    }
    current = context.propsType;
  } else if (path.root === 'index') {
    if (scope.frames.length === 0) {
      return { error: 'Template variable "index" is only available inside crp-each' };
    }
    current = { type: 'number' };
  } else {
    const frame = [...scope.frames].reverse().find((item) => item.variable === path.root);
    if (!frame) return { error: `Template variable "${path.root}" is not declared` };
    current = frame.type;
  }

  for (const step of path.steps) {
    if (step.kind === 'index' && typeof step.key !== 'number') {
      const keyResolution = resolveTemplatePath(step.key, scope, context);
      if (keyResolution.error) return keyResolution;
    }
    if (current === undefined) continue;
    if (step.kind === 'property') {
      const next = propertyTypeOf(current, step.name, context.types);
      if (!next) {
        return {
          error: `Template path "${formatPath(path)}" accesses unknown field "${step.name}"`,
        };
      }
      current = next;
    } else {
      const next = indexTypeOf(current, context.types);
      if (!next) {
        return { error: `Template path "${formatPath(path)}" cannot be indexed here` };
      }
      current = next;
    }
  }
  return current === undefined ? {} : { type: current };
}

function valueCoarseType(value: unknown): CoarseType {
  if (value === null) return 'null';
  if (typeof value === 'string') return 'string';
  if (typeof value === 'number') return 'number';
  if (typeof value === 'boolean') return 'boolean';
  return 'unknown';
}

function coarseTypeOf(value: unknown, types: Readonly<Record<string, unknown>>): CoarseType {
  const resolved = derefType(value, types);
  if (!resolved) return 'unknown';
  switch (resolved.type) {
    case 'string':
      return 'string';
    case 'number':
    case 'integer':
      return 'number';
    case 'boolean':
      return 'boolean';
    case 'null':
      return 'null';
    case 'array':
      return 'array';
    case 'object':
    case 'map':
      return 'object';
    case 'enum': {
      if (!Array.isArray(resolved.enum) || resolved.enum.length === 0) return 'unknown';
      const kinds = new Set(resolved.enum.map((item) => valueCoarseType(item)));
      const [kind] = kinds;
      return kinds.size === 1 && kind ? kind : 'unknown';
    }
    case 'const':
      return valueCoarseType(resolved.const);
    case 'union': {
      if (!Array.isArray(resolved.union)) return 'unknown';
      const kinds = new Set(resolved.union.map((branch) => coarseTypeOf(branch, types)));
      const [kind] = kinds;
      return kinds.size === 1 && kind ? kind : 'unknown';
    }
    default:
      return 'unknown';
  }
}

function classBindingAllowed(value: unknown, types: Readonly<Record<string, unknown>>): boolean {
  const resolved = derefType(value, types);
  if (!resolved) return false;
  if (resolved.type === 'boolean' || resolved.type === 'string') return true;
  if (resolved.type === 'enum') {
    return (
      Array.isArray(resolved.enum) &&
      resolved.enum.every((item) => typeof item === 'string' || typeof item === 'boolean')
    );
  }
  if (resolved.type === 'const') {
    return typeof resolved.const === 'string' || typeof resolved.const === 'boolean';
  }
  if (resolved.type === 'union') {
    return (
      Array.isArray(resolved.union) &&
      resolved.union.every((branch) => classBindingAllowed(branch, types))
    );
  }
  return false;
}

function arrayElementType(
  value: TypeNodeRecord | undefined,
  types: Readonly<Record<string, unknown>>,
): TypeNodeRecord | undefined {
  const resolved = derefType(value, types);
  if (resolved?.type !== 'array' || !isRecord(resolved.of)) return undefined;
  return resolved.of;
}

function inferConditionType(
  expression: ConditionExpression,
  scope: TemplateScope,
  context: TemplateValidationContext,
): PathResolution {
  if (expression.kind === 'literal') {
    const literalType =
      expression.value === null
        ? 'null'
        : typeof expression.value === 'string'
          ? 'string'
          : typeof expression.value === 'number'
            ? 'number'
            : 'boolean';
    return { type: { type: literalType } };
  }
  if (expression.kind === 'path') {
    return resolveTemplatePath(expression.path, scope, context);
  }
  if (expression.kind === 'not') {
    const operand = inferConditionType(expression.operand, scope, context);
    return operand.error ? operand : { type: { type: 'boolean' } };
  }
  const left = inferConditionType(expression.left, scope, context);
  if (left.error) return left;
  const right = inferConditionType(expression.right, scope, context);
  if (right.error) return right;
  if (expression.operator === '&&' || expression.operator === '||') {
    return { type: { type: 'boolean' } };
  }
  const leftCoarse = coarseTypeOf(left.type, context.types);
  const rightCoarse = coarseTypeOf(right.type, context.types);
  if (expression.operator === '==' || expression.operator === '!=') {
    if (
      leftCoarse !== 'unknown' &&
      rightCoarse !== 'unknown' &&
      leftCoarse !== 'null' &&
      rightCoarse !== 'null' &&
      leftCoarse !== rightCoarse
    ) {
      return { error: 'Condition compares incompatible types' };
    }
    return { type: { type: 'boolean' } };
  }
  if (
    leftCoarse !== 'unknown' &&
    rightCoarse !== 'unknown' &&
    !(
      (leftCoarse === 'number' && rightCoarse === 'number') ||
      (leftCoarse === 'string' && rightCoarse === 'string')
    )
  ) {
    return { error: 'Condition uses an ordering operator on incompatible types' };
  }
  return { type: { type: 'boolean' } };
}

function validateConditionAttribute(
  value: string,
  scope: TemplateScope,
  context: TemplateValidationContext,
): void {
  const parsed = parseConditionTemplate(value);
  if (!parsed.ok) {
    context.errors.push(`Template condition "${value}" is invalid: ${parsed.error}`);
    return;
  }
  const inferred = inferConditionType(parsed.value, scope, context);
  if (inferred.error) {
    context.errors.push(`Template condition "${value}" is invalid: ${inferred.error}`);
  }
}

function validateTextNode(
  value: string,
  scope: TemplateScope,
  context: TemplateValidationContext,
): void {
  const parsed = parseTemplateParts(value);
  if (!parsed.ok) {
    context.errors.push(`Template text has an invalid interpolation: ${parsed.error}`);
    return;
  }
  for (const part of parsed.value) {
    if (part.kind !== 'path') continue;
    const resolution = resolveTemplatePath(part.path, scope, context);
    if (resolution.error) context.errors.push(resolution.error);
  }
}

function validateClassParts(
  parts: readonly TemplatePart[],
  scope: TemplateScope,
  context: TemplateValidationContext,
): void {
  for (const part of parts) {
    if (part.kind !== 'path') continue;
    const prop = directCrpProperty(part.path);
    if (!prop) {
      context.errors.push('Template class bindings must reference a direct crp property');
      continue;
    }
    const resolution = resolveTemplatePath(part.path, scope, context);
    if (resolution.error) {
      context.errors.push(resolution.error);
      continue;
    }
    if (resolution.type && !classBindingAllowed(resolution.type, context.types)) {
      context.errors.push(
        `Template class binding "${prop}" must be a boolean, string, or enum prop`,
      );
    }
  }
}

function validateStyleAttribute(
  value: string,
  scope: TemplateScope,
  context: TemplateValidationContext,
): void {
  const parsed = parseTemplateParts(value);
  const single = parsed.ok && parsed.value.length === 1 ? parsed.value[0] : undefined;
  const path = single?.kind === 'path' ? single.path : undefined;
  if (!path || directCrpProperty(path) !== 'style') {
    // biome-ignore lint/suspicious/noTemplateCurlyInString: error message quotes the CRP interpolation syntax.
    context.errors.push('Template style must be the single interpolation "${crp.style}"');
    return;
  }
  const resolution = resolveTemplatePath(path, scope, context);
  if (resolution.error) context.errors.push(resolution.error);
}

function validateSlot(node: TemplateElementNode, context: TemplateValidationContext): void {
  const slotName = (getAttribute(node, 'name')?.value ?? '').trim();
  if (!slotName) {
    if (context.capabilities.container !== true) {
      context.errors.push(
        `Template uses an unnamed slot but component "${context.componentType}" is not a container`,
      );
    }
    return;
  }
  if (!context.slots.has(slotName)) {
    context.errors.push(`Template binds undeclared slot "${slotName}"`);
    return;
  }
  if (!context.componentSlots.includes(slotName)) {
    context.errors.push(
      `Template uses slot "${slotName}" that component "${context.componentType}" does not provide`,
    );
  }
}

function validateLoop(
  each: TemplateAttribute,
  scope: TemplateScope,
  context: TemplateValidationContext,
): TemplateScope {
  const parsed = parseLoopExpression(each.value);
  let variable = 'item';
  let itemType: TypeNodeRecord | undefined;
  if (!parsed.ok) {
    context.errors.push(`Template crp-each expression is invalid: ${parsed.error}`);
  } else {
    variable = parsed.value.alias ?? 'item';
    const source = resolveTemplatePath(parsed.value.path, scope, context);
    if (source.error) {
      context.errors.push(source.error);
    } else {
      if (parsed.value.path.root !== 'crp') {
        context.errors.push('Template crp-each must iterate over a crp prop');
      }
      if (source.type && coarseTypeOf(source.type, context.types) !== 'array') {
        context.errors.push(
          `Template crp-each source "${formatPath(parsed.value.path)}" must be an array`,
        );
      }
      itemType = arrayElementType(source.type, context.types);
    }
  }
  return { frames: [...scope.frames, { variable, type: itemType }] };
}

function validateElement(
  node: TemplateElementNode,
  scope: TemplateScope,
  context: TemplateValidationContext,
): void {
  if (forbiddenTags.has(node.name)) {
    context.errors.push('Template contains a forbidden executable or document-level element');
  }

  let childScope = scope;
  const each = getAttribute(node, 'crp-each');
  if (node.name === 'template') {
    if (!each) {
      context.errors.push('A <template> element must have a crp-each attribute');
    } else {
      childScope = validateLoop(each, scope, context);
    }
  } else if (each) {
    context.errors.push('Template uses crp-each on a non-template element');
  }

  for (const attribute of node.attributes) {
    if (structuralAttributes.has(attribute.name)) continue;
    if (attribute.name.startsWith('data-crp-')) {
      context.errors.push(`Template uses unsupported legacy binding "${attribute.name}"`);
      continue;
    }
    if (attribute.name.startsWith('on') || attribute.name === 'srcdoc') {
      context.errors.push('Template must not contain inline event handlers or inline styles');
      continue;
    }
    if (attribute.name === 'style') {
      validateStyleAttribute(attribute.value, scope, context);
      continue;
    }
    const parsed = parseTemplateParts(attribute.value);
    if (!parsed.ok) {
      context.errors.push(
        `Template attribute "${attribute.name}" has an invalid interpolation: ${parsed.error}`,
      );
      continue;
    }
    if (attribute.name === 'class') {
      validateClassParts(parsed.value, scope, context);
      continue;
    }
    let pathCount = 0;
    for (const part of parsed.value) {
      if (part.kind !== 'path') continue;
      pathCount += 1;
      const resolution = resolveTemplatePath(part.path, scope, context);
      if (resolution.error) context.errors.push(resolution.error);
    }
    if (pathCount > 0) continue;
    const staticValue = parsed.value
      .map((part) => (part.kind === 'text' ? part.value : ''))
      .join('');
    if (urlAttributes.has(attribute.name)) {
      const error = resourceError(staticValue, context.templatePath, context.files, 'template');
      if (error) context.errors.push(error);
    } else if (attribute.name === 'srcset' || attribute.name === 'imagesrcset') {
      for (const candidate of staticValue.split(',')) {
        const resource = candidate.trim().split(/\s+/)[0] ?? '';
        const error = resourceError(resource, context.templatePath, context.files, 'template');
        if (error) context.errors.push(error);
      }
    } else if (attribute.name === 'ping') {
      for (const resource of staticValue.split(/\s+/).filter(Boolean)) {
        const error = resourceError(resource, context.templatePath, context.files, 'template');
        if (error) context.errors.push(error);
      }
    }
  }

  if (node.name === 'slot') validateSlot(node, context);
  validateChildren(node.children, childScope, context);
}

function validateChildren(
  nodes: readonly TemplateNode[],
  scope: TemplateScope,
  context: TemplateValidationContext,
): void {
  let chain: 'none' | 'if' | 'else-if' | 'else' = 'none';
  for (const node of nodes) {
    if (node.kind === 'text') {
      if (node.value.trim()) chain = 'none';
      validateTextNode(node.value, scope, context);
      continue;
    }
    const ifAttribute = getAttribute(node, 'crp-if');
    const elseIfAttribute = getAttribute(node, 'crp-else-if');
    const elseAttribute = getAttribute(node, 'crp-else');
    const conditionCount =
      (ifAttribute ? 1 : 0) + (elseIfAttribute ? 1 : 0) + (elseAttribute ? 1 : 0);
    if (conditionCount > 1) {
      context.errors.push('Template element may use only one of crp-if, crp-else-if, and crp-else');
    }
    if (ifAttribute) {
      validateConditionAttribute(ifAttribute.value, scope, context);
      chain = 'if';
    } else if (elseIfAttribute) {
      if (chain !== 'if' && chain !== 'else-if') {
        context.errors.push('Template crp-else-if must follow a crp-if or crp-else-if');
      }
      validateConditionAttribute(elseIfAttribute.value, scope, context);
      chain = 'else-if';
    } else if (elseAttribute) {
      if (chain !== 'if' && chain !== 'else-if') {
        context.errors.push('Template crp-else must follow a crp-if or crp-else-if');
      }
      chain = 'else';
    } else {
      chain = 'none';
    }
    validateElement(node, scope, context);
  }
}

function validateHtmlTemplate(
  template: string,
  templatePath: string,
  files: Map<string, string | Uint8Array>,
  bindings: Record<string, unknown>,
  component: Record<string, unknown>,
  types: Readonly<Record<string, unknown>>,
): string[] {
  const props = new Set<string>();
  if (Array.isArray(bindings.props)) {
    for (const prop of bindings.props) {
      if (typeof prop === 'string') props.add(prop);
    }
  }
  const slots = new Set<string>();
  if (Array.isArray(bindings.slots)) {
    for (const slot of bindings.slots) {
      if (typeof slot === 'string') slots.add(slot);
    }
  }
  const capabilities = isRecord(component.capabilities) ? component.capabilities : {};
  const context: TemplateValidationContext = {
    props,
    slots,
    propsType: isRecord(component.propsType) ? component.propsType : undefined,
    capabilities,
    componentType: typeof component.type === 'string' ? component.type : '',
    componentSlots: Array.isArray(capabilities.slots) ? capabilities.slots : [],
    types,
    files,
    templatePath,
    errors: [],
  };
  validateChildren(parseTemplateNodes(template), { frames: [] }, context);
  return context.errors;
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
  types: Readonly<Record<string, unknown>> = {},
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
          for (const message of validateHtmlTemplate(
            template,
            templatePath,
            files,
            bindings,
            component,
            types,
          )) {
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
