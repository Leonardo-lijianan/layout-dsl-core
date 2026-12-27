import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Issue, ValidationDocument } from 'any-dsl-core';
import { createAdcRuntime, createIssue, loadedDocument } from 'any-dsl-core';
import { loadComponentCatalog, loadComponentCatalogFiles, loadLdcProjectFile } from './loader.js';
import type { LdcOptions, LdcValidationResult } from './types/model.js';

const LDC_SPEC_ID = 'ldc:schema';
const CDS_SPEC_ID = 'cds:component-defs';
const DEFAULT_CONFIG_PATH = fileURLToPath(
  new URL('../assets/ldc/adc.config.yaml', import.meta.url),
);
const DEFAULT_LDC_SPEC_PATH = fileURLToPath(
  new URL('../assets/ldc/schemas/ldc.adc.yaml', import.meta.url),
);
const DEFAULT_COMPONENT_DIR = fileURLToPath(
  new URL('../assets/ldc/components/builtin', import.meta.url),
);

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

async function validateLdcProjectFile(
  projectPath: string,
  options: LdcOptions = {},
): Promise<LdcValidationResult> {
  const rootDir = resolve(options.rootDir ?? process.cwd());
  const configPath = options.configPath
    ? resolve(rootDir, options.configPath)
    : DEFAULT_CONFIG_PATH;
  const schemaPath = options.schemaPath
    ? resolve(rootDir, options.schemaPath)
    : DEFAULT_LDC_SPEC_PATH;
  const componentDir = options.componentDir
    ? resolve(rootDir, options.componentDir)
    : DEFAULT_COMPONENT_DIR;
  const resolvedProjectPath = resolve(rootDir, projectPath);

  const runtime = await createAdcRuntime({ rootDir, configPath });
  const loaded = await runtime.loadSpecs(schemaPath);
  const projectBundle = await loadLdcProjectFile(resolvedProjectPath);
  const projectDocument = loadedDocument(LDC_SPEC_ID, projectBundle, resolvedProjectPath);

  const catalogPaths = await loadComponentCatalogFiles(componentDir);
  const catalogBundles = await Promise.all(catalogPaths.map(loadComponentCatalog));
  const componentDocuments: ValidationDocument[] = catalogBundles.map((bundle, index) =>
    loadedDocument(CDS_SPEC_ID, bundle, catalogPaths[index] ?? componentDir),
  );

  const componentDefs = catalogBundles.flatMap((bundle) => {
    if (!isRecord(bundle.value) || !Array.isArray(bundle.value.componentDefs)) return [];
    return bundle.value.componentDefs;
  });
  const combinedCatalog = { componentDefs };
  const targetCatalog = {
    specId: CDS_SPEC_ID,
    value: combinedCatalog,
  };
  const duplicateIssues = findDuplicateComponents(catalogBundles, catalogPaths);
  const issues = [
    ...duplicateIssues,
    ...runtime.validateDocuments([...componentDocuments, projectDocument], loaded, [
      projectDocument,
      targetCatalog,
    ]),
  ];

  return {
    issues,
    project: projectBundle.value,
    componentCount: componentDefs.length,
  };
}

function findDuplicateComponents(
  bundles: Awaited<ReturnType<typeof loadComponentCatalog>>[],
  paths: string[],
) {
  const seen = new Map<string, string>();
  const issues: Issue[] = [];
  for (const [bundleIndex, bundle] of bundles.entries()) {
    if (!isRecord(bundle.value) || !Array.isArray(bundle.value.componentDefs)) continue;
    for (const [definitionIndex, definition] of bundle.value.componentDefs.entries()) {
      if (!isRecord(definition) || typeof definition.type !== 'string') continue;
      const previousFile = seen.get(definition.type);
      if (previousFile) {
        issues.push(
          createIssue(
            'duplicate-component-type',
            `Component type "${definition.type}" is already declared in ${previousFile}`,
            `/componentDefs/${definitionIndex}/type`,
            {
              file: paths[bundleIndex],
              bundle,
            },
          ),
        );
      } else {
        seen.set(definition.type, paths[bundleIndex] ?? '<component-catalog>');
      }
    }
  }
  return issues;
}

export { validateLdcProjectFile };
