import { readFile } from 'node:fs/promises';
import { parseDocument } from 'yaml';
import type { AnySchema } from 'ajv';
import type { LoadedYamlBundle, LoadedAnySchemaBundle, LoadedLdcCompDefsBundle, LoadedLdcDocBundle } from './types/loader.js';
import type { LdcComponentDefs, LdcDoc } from './types/generated.js';

async function loadYamlFile<T>(filePath: string): Promise<LoadedYamlBundle<T>> {
  const source = await readFile(filePath, 'utf8');
  const doc = parseDocument(source);
  const value = doc.toJS() as T;
  return { source, doc, value };
}

async function loadAnySchemaFile(filePath: string): Promise<LoadedAnySchemaBundle> {
  return loadYamlFile<AnySchema>(filePath);
}

async function loadLdcCompDefsFile(filePath: string): Promise<LoadedLdcCompDefsBundle> {
  return loadYamlFile<LdcComponentDefs>(filePath);
}

async function loadLdcDocFile(filePath: string): Promise<LoadedLdcDocBundle> {
  return loadYamlFile<LdcDoc>(filePath);
}

export { loadYamlFile, loadAnySchemaFile, loadLdcCompDefsFile, loadLdcDocFile };
