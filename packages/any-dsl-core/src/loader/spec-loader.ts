import { dirname, resolve } from 'node:path';
import type { ValidateFunction } from 'ajv';
import { validateSpecReferences } from '../checker/spec-reference-validator.js';
import { ajvErrorsToIssues, createIssue, yamlSyntaxIssues } from '../diagnostics/issue.js';
import { isRecord } from '../record.js';
import type { AdcSchema } from '../types/generated.js';
import type { LoadResult } from '../types/loader.js';
import { listYamlFiles, loadYamlFile } from './yaml-file-loader.js';

interface LoadContext {
  idIndex: Map<string, string>;
  specs: Map<string, AdcSchema>;
  visiting: Set<string>;
  mappings: Record<string, string>;
  specDirs: string[];
  scannedIndex?: Map<string, string>;
}

async function listAdcSpecFiles(directory: string): Promise<string[]> {
  return listYamlFiles(directory, /\.adc\.yaml$/);
}

async function peekSpecId(filePath: string): Promise<string | null> {
  const bundle = await loadYamlFile(filePath);
  if (bundle.doc.errors.length > 0 || !isRecord(bundle.value)) return null;
  return typeof bundle.value.id === 'string' ? bundle.value.id : null;
}

async function resolveSpecId(id: string, context: LoadContext): Promise<string | null> {
  const loadedPath = context.idIndex.get(id);
  if (loadedPath) return loadedPath;

  const mappedPath = context.mappings[id];
  if (mappedPath) return mappedPath;

  if (!context.scannedIndex) {
    context.scannedIndex = new Map();
    for (const directory of context.specDirs) {
      for (const filePath of await listAdcSpecFiles(directory)) {
        const specId = await peekSpecId(filePath);
        if (specId && !context.scannedIndex.has(specId)) {
          context.scannedIndex.set(specId, filePath);
        }
      }
    }
  }
  return context.scannedIndex.get(id) ?? null;
}

async function loadSpecs(
  entryPath: string,
  options: { mappings: Record<string, string>; specDirs: string[] },
  validateAdc: ValidateFunction,
): Promise<LoadResult> {
  const context: LoadContext = {
    idIndex: new Map(),
    specs: new Map(),
    visiting: new Set(),
    mappings: options.mappings,
    specDirs: options.specDirs,
  };
  const result: LoadResult = { specs: context.specs, files: new Map(), issues: [] };

  const visit = async (filePath: string): Promise<void> => {
    const bundle = await loadYamlFile<unknown>(filePath);
    if (bundle.doc.errors.length > 0) {
      result.issues.push(...yamlSyntaxIssues(bundle, filePath));
      return;
    }
    if (!validateAdc(bundle.value)) {
      result.issues.push(...ajvErrorsToIssues(validateAdc.errors ?? [], bundle, filePath));
      return;
    }

    const spec = bundle.value as AdcSchema;
    const previousPath = context.idIndex.get(spec.id);
    if (previousPath && resolve(previousPath) !== resolve(filePath)) {
      result.issues.push(
        createIssue(
          'duplicate-spec-id',
          `Spec id "${spec.id}" is already registered by ${previousPath}`,
          '/id',
          { file: filePath, bundle },
        ),
      );
      return;
    }
    if (context.visiting.has(spec.id)) {
      result.issues.push(
        createIssue('import-cycle', `Import cycle detected at "${spec.id}"`, '/id', {
          file: filePath,
          bundle,
        }),
      );
      return;
    }
    if (context.specs.has(spec.id)) return;

    context.idIndex.set(spec.id, filePath);
    context.specs.set(spec.id, spec);
    result.files.set(spec.id, filePath);
    context.visiting.add(spec.id);

    for (const [index, importId] of (spec.imports ?? []).entries()) {
      if (context.visiting.has(importId)) {
        result.issues.push(
          createIssue(
            'import-cycle',
            `Import cycle detected through "${importId}"`,
            `/imports/${index}`,
            { file: filePath, bundle },
          ),
        );
        continue;
      }
      const importedPath = await resolveSpecId(importId, context);
      if (!importedPath) {
        result.issues.push(
          createIssue(
            'import-not-found',
            `Unable to resolve import "${importId}"`,
            `/imports/${index}`,
            { file: filePath, bundle },
          ),
        );
        continue;
      }
      await visit(importedPath);
    }
    context.visiting.delete(spec.id);
  };

  await visit(entryPath);
  result.issues.push(...validateSpecReferences(result.specs, result.files));
  return result;
}

function configDirectory(path: string): string {
  return dirname(resolve(path));
}

export { configDirectory, loadSpecs };
