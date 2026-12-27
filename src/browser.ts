import type { AdcSchema, LoadedYamlBundle, LoadResult } from 'any-dsl-core/browser';
import {
  loadedDocument,
  parseYamlSource,
  validateDocuments,
  validateSpecReferences,
} from 'any-dsl-core/browser';
import { findDuplicateComponents } from './component-catalog-validator.js';
import type { ParsedRenderPackage } from './component-render-package-validator.js';
import { validateRenderPackageRelations } from './component-render-package-validator.js';
import type { LdcValidationResult } from './types/model.js';
import type { LdcRenderPackageSource } from './types/render-package.js';

const LDC_SPEC_ID = 'ldc:schema';
const CDS_SPEC_ID = 'cds:component-defs';
const CRP_SPEC_ID = 'crp:render-package';

interface LdcSourceFile {
  fileName: string;
  source: string;
}

interface LdcBrowserValidationOptions {
  project: LdcSourceFile;
  specs: readonly LdcSourceFile[];
  componentCatalogs: readonly LdcSourceFile[];
  renderPackages?: readonly LdcRenderPackageSource[];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function isAdcSchema(value: unknown): value is AdcSchema {
  return (
    isRecord(value) &&
    typeof value.id === 'string' &&
    isRecord(value.root) &&
    typeof value.root.type === 'string'
  );
}

function getComponentDefinitions(bundle: LoadedYamlBundle): unknown[] {
  if (!isRecord(bundle.value) || !Array.isArray(bundle.value.componentDefs)) return [];
  return bundle.value.componentDefs;
}

function validateLdcProjectSource(options: LdcBrowserValidationOptions): LdcValidationResult {
  const specs = new Map<string, AdcSchema>();
  const specFiles = new Map<string, string>();
  const specBundles = new Map<string, LoadedYamlBundle>();
  for (const sourceFile of options.specs) {
    const bundle = parseYamlSource(sourceFile.source);
    if (bundle.doc.errors.length > 0 || !isAdcSchema(bundle.value)) {
      throw new Error(`Invalid bundled ADC spec: ${sourceFile.fileName}`);
    }
    specs.set(bundle.value.id, bundle.value);
    specFiles.set(bundle.value.id, sourceFile.fileName);
    specBundles.set(bundle.value.id, bundle);
  }
  if (!specs.has(LDC_SPEC_ID) || !specs.has(CDS_SPEC_ID)) {
    throw new Error('Bundled specs must include the LDC schema and component definitions schema');
  }

  const loaded: LoadResult = {
    specs,
    files: specFiles,
    issues: validateSpecReferences(specs, specFiles, specBundles),
  };
  const projectBundle = parseYamlSource(options.project.source);
  const projectDocument = loadedDocument(LDC_SPEC_ID, projectBundle, options.project.fileName);
  const catalogBundles = options.componentCatalogs.map(({ source }) => parseYamlSource(source));
  const componentDocuments = catalogBundles.map((bundle, index) =>
    loadedDocument(
      CDS_SPEC_ID,
      bundle,
      options.componentCatalogs[index]?.fileName ?? '<component-catalog>',
    ),
  );
  const componentDefs = catalogBundles.flatMap(getComponentDefinitions);
  const renderPackageBundles: ParsedRenderPackage[] = (options.renderPackages ?? []).map(
    (source) => ({
      source,
      bundle: parseYamlSource(source.source),
    }),
  );
  const targetCatalog = {
    specId: CDS_SPEC_ID,
    value: { componentDefs },
  };
  const renderPackageDocuments = renderPackageBundles.map(({ source, bundle }) =>
    loadedDocument(CRP_SPEC_ID, bundle, source.fileName),
  );
  const duplicateIssues = findDuplicateComponents(
    catalogBundles,
    options.componentCatalogs.map(({ fileName }) => fileName),
  );

  return {
    issues: [
      ...duplicateIssues,
      ...validateDocuments(
        [...componentDocuments, ...renderPackageDocuments, projectDocument],
        loaded,
        [projectDocument, targetCatalog],
      ),
      ...validateRenderPackageRelations(
        projectBundle.value,
        options.project.fileName,
        componentDefs,
        renderPackageBundles,
      ),
    ],
    project: projectBundle.value,
    componentCount: componentDefs.length,
  };
}

export type {
  LdcRenderPackageFile,
  LdcRenderPackageManifest,
  LdcRenderPackageSource,
} from './types/render-package.js';
export type { LdcBrowserValidationOptions, LdcSourceFile };
export { validateLdcProjectSource };
