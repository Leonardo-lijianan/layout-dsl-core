import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { ValidationDocument } from 'any-dsl-core';
import { createAdcRuntime, loadedDocument } from 'any-dsl-core';
import { parseYamlSource } from 'any-dsl-core/browser';
import {
  CCL_SPEC_ID,
  findDuplicateComponents,
  loadComponentCatalog,
  loadComponentCatalogFiles,
  validateOverlayPlacement,
} from './ccl/index.js';
import { loadLdcProjectFile } from './loader.js';
import type { ParsedRenderPackage } from './render-package/index.js';
import {
  loadRenderPackageDirectory,
  RENDER_PACKAGE_SPEC_ID,
  validateRenderPackageRelations,
} from './render-package/index.js';
import type { LdcOptions, LdcValidationResult } from './types/model.js';

const LDC_SPEC_ID = 'ldc:schema';
const DEFAULT_CONFIG_PATH = fileURLToPath(new URL('../assets/adc.config.yaml', import.meta.url));
const DEFAULT_LDC_SPEC_PATH = fileURLToPath(
  new URL('../assets/schemas/ldc.adc.yaml', import.meta.url),
);
const DEFAULT_COMPONENT_DIR = fileURLToPath(
  new URL('../assets/components/builtin', import.meta.url),
);
const DEFAULT_RENDER_PACKAGE_DIR = fileURLToPath(
  new URL('../assets/render-packages/builtin', import.meta.url),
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
  const renderPackageDirectories = [
    DEFAULT_RENDER_PACKAGE_DIR,
    ...(options.renderPackageDir ? [resolve(rootDir, options.renderPackageDir)] : []),
  ].filter((directory, index, directories) => directories.indexOf(directory) === index);
  const resolvedProjectPath = resolve(rootDir, projectPath);

  const runtime = await createAdcRuntime({ rootDir, configPath });
  const loaded = await runtime.loadSpecs(schemaPath);
  const projectBundle = await loadLdcProjectFile(resolvedProjectPath);
  const projectDocument = loadedDocument(LDC_SPEC_ID, projectBundle, resolvedProjectPath);

  const catalogPaths = await loadComponentCatalogFiles(componentDir);
  const catalogBundles = await Promise.all(catalogPaths.map(loadComponentCatalog));
  const renderPackageSources = (
    await Promise.all(renderPackageDirectories.map(loadRenderPackageDirectory))
  ).flat();
  const componentDocuments: ValidationDocument[] = catalogBundles.map((bundle, index) =>
    loadedDocument(CCL_SPEC_ID, bundle, catalogPaths[index] ?? componentDir),
  );
  const renderPackageBundles: ParsedRenderPackage[] = renderPackageSources.map((source) => ({
    source,
    bundle: parseYamlSource(source.source),
  }));
  const renderPackageDocuments: ValidationDocument[] = renderPackageBundles.map(
    ({ source, bundle }) => loadedDocument(RENDER_PACKAGE_SPEC_ID, bundle, source.fileName),
  );

  const componentDefs = catalogBundles.flatMap((bundle) => {
    if (!isRecord(bundle.value) || !Array.isArray(bundle.value.componentDefs)) return [];
    return bundle.value.componentDefs;
  });
  const combinedCatalog = { componentDefs };
  const targetCatalog = {
    specId: CCL_SPEC_ID,
    value: combinedCatalog,
  };
  const duplicateIssues = findDuplicateComponents(catalogBundles, catalogPaths);
  const issues = [
    ...duplicateIssues,
    ...runtime.validateDocuments(
      [...componentDocuments, ...renderPackageDocuments, projectDocument],
      loaded,
      [projectDocument, targetCatalog],
    ),
    ...validateRenderPackageRelations(
      projectBundle.value,
      resolvedProjectPath,
      componentDefs,
      renderPackageBundles,
      loaded.specs.get(CCL_SPEC_ID)?.types ?? {},
    ),
    ...validateOverlayPlacement(
      projectBundle.value,
      resolvedProjectPath,
      projectBundle,
      componentDefs,
    ),
  ];

  return {
    issues,
    project: projectBundle.value,
    componentCount: componentDefs.length,
  };
}

export { validateLdcProjectFile };
