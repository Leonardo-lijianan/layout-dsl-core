import { readFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { AnySchema, ValidateFunction } from 'ajv';
import { Ajv2020 } from 'ajv/dist/2020.js';
import { validateDocuments } from './checker/document-validator.js';
import { AdcCoreError } from './core-error.js';
import { configDirectory, loadSpecs } from './loader/spec-loader.js';
import { loadYamlFile } from './loader/yaml-file-loader.js';
import type { AdcConfig } from './types/generated.js';
import type { AdcLoadOptions } from './types/loader.js';
import type { AdcRuntime } from './types/runtime.js';

const DEFAULT_ADC_SCHEMA = fileURLToPath(
  new URL('../assets/adc/schemas/adc.schema.yaml', import.meta.url),
);
const DEFAULT_CONFIG_SCHEMA = fileURLToPath(
  new URL('../assets/adc/schemas/adc.config.schema.yaml', import.meta.url),
);
const DEFAULT_CORE_SPEC = fileURLToPath(
  new URL('../assets/adc/schemas/core.adc.yaml', import.meta.url),
);

async function createAdcRuntime(options: AdcLoadOptions = {}): Promise<AdcRuntime> {
  const rootDir = resolve(options.rootDir ?? process.cwd());
  const metaSchemaPath = resolve(rootDir, options.adcSchemaPath ?? DEFAULT_ADC_SCHEMA);
  const configSchemaPath = resolve(rootDir, options.configSchemaPath ?? DEFAULT_CONFIG_SCHEMA);
  const ajv = new Ajv2020({ allErrors: true, strict: false });
  const metaSchema = await loadInfrastructureSchema(metaSchemaPath);
  const configSchema = await loadInfrastructureSchema(configSchemaPath);

  let validateAdc: ValidateFunction;
  let validateConfig: ValidateFunction;
  try {
    validateAdc = ajv.compile(metaSchema);
    validateConfig = ajv.compile(configSchema);
  } catch (cause) {
    throw new AdcCoreError('Unable to compile ADC or config meta-schema', cause);
  }

  const configPath = options.configPath
    ? resolve(rootDir, options.configPath)
    : await findConfig(rootDir);
  const config = configPath ? await loadConfig(configPath, validateConfig) : undefined;
  const configDir = configPath ? configDirectory(configPath) : rootDir;
  const mappings: Record<string, string> = { 'adc:core': DEFAULT_CORE_SPEC };
  for (const [id, path] of Object.entries(config?.mappings ?? {})) {
    mappings[id] = resolve(configDir, path);
  }
  for (const [id, path] of Object.entries(options.mappings ?? {})) {
    mappings[id] = resolve(rootDir, path);
  }
  const specDirs = [
    ...(config?.specDirs ?? []).map((path) => resolve(configDir, path)),
    ...(options.specDirs ?? []).map((path) => resolve(rootDir, path)),
  ];

  return {
    loadSpecs: (entryPath) =>
      loadSpecs(resolve(rootDir, entryPath), { mappings, specDirs }, validateAdc),
    validateDocuments: (documents, loaded, targetDocuments = documents) =>
      validateDocuments(documents, loaded, targetDocuments),
  };
}

async function loadInfrastructureSchema(filePath: string): Promise<AnySchema> {
  const bundle = await loadYamlFile<unknown>(filePath);
  if (bundle.doc.errors.length > 0) {
    throw new AdcCoreError(
      `Invalid YAML in engine schema ${filePath}: ${bundle.doc.errors[0]?.message ?? 'unknown error'}`,
    );
  }
  if (typeof bundle.value !== 'object' || bundle.value === null || Array.isArray(bundle.value)) {
    throw new AdcCoreError(`Engine schema must be a YAML object: ${filePath}`);
  }
  return bundle.value as AnySchema;
}

async function findConfig(startDirectory: string): Promise<string | undefined> {
  let directory = resolve(startDirectory);
  while (true) {
    for (const name of ['adc.config.yaml', 'adc.config.json']) {
      const filePath = resolve(directory, name);
      try {
        await readFile(filePath, 'utf8');
        return filePath;
      } catch (cause) {
        const code = (cause as NodeJS.ErrnoException).code;
        if (code !== 'ENOENT') {
          throw new AdcCoreError(`Unable to inspect config path ${filePath}`, cause);
        }
      }
    }
    const parent = dirname(directory);
    if (parent === directory) return undefined;
    directory = parent;
  }
}

async function loadConfig(filePath: string, validateConfig: ValidateFunction): Promise<AdcConfig> {
  const bundle = await loadYamlFile<unknown>(filePath);
  if (bundle.doc.errors.length > 0) {
    throw new AdcCoreError(
      `Invalid YAML in ADC config ${filePath}: ${bundle.doc.errors[0]?.message ?? 'unknown error'}`,
    );
  }
  if (!validateConfig(bundle.value)) {
    const errors = validateConfig.errors ?? [];
    throw new AdcCoreError(
      `ADC config does not match its schema: ${errors[0]?.instancePath || '/'} ${errors[0]?.message ?? ''}`,
    );
  }
  return bundle.value as AdcConfig;
}

export { createAdcRuntime };
