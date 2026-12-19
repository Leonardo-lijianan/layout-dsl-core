import { readFile } from 'node:fs/promises';
import { parseDocument } from 'yaml';
import type { AnySchema } from 'ajv';
import type { LoadedYamlBundle, LoadedAnySchemaBundle } from './types/loader.js';

async function loadYamlFile<T>(filePath: string): Promise<LoadedYamlBundle<T>> {
  const source = await readFile(filePath, 'utf8');
  const doc = parseDocument(source);
  const value = doc.toJS() as T;
  return { source, doc, value };
}

async function loadAnySchemaFile(filePath: string): Promise<LoadedAnySchemaBundle> {
  return loadYamlFile<AnySchema>(filePath);
}

export { loadYamlFile, loadAnySchemaFile };
