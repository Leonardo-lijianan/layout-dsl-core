import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { parseDocument } from 'yaml';
import type { AnySchema } from 'ajv';
import type { LoadedYamlBundle, LoadedAnySchemaBundle, LoadedAdcSchemaBundle } from './types/loader.js';
import type { AdcSchema } from './types/generated.js';


async function listYamlFiles(dir: string, pattern: RegExp = /\.yaml$/): Promise<string[]> {
  const entries = await readdir(dir, { withFileTypes: true });
  return entries
    .filter(e => e.isFile() && pattern.test(e.name))
    .map(e => join(dir, e.name))
    .sort();
}

async function loadYamlFile<T>(filePath: string): Promise<LoadedYamlBundle<T>> {
  const source = await readFile(filePath, 'utf8');
  const doc = parseDocument(source);
  const value = doc.toJS() as T;
  return { source, doc, value };
}

async function loadAnySchemaFile(filePath: string): Promise<LoadedAnySchemaBundle> {
  return loadYamlFile<AnySchema>(filePath);
}

async function loadAdcSchemaFile(filePath: string): Promise<LoadedAdcSchemaBundle> {
  return loadYamlFile<AdcSchema>(filePath);
}

export { listYamlFiles, loadYamlFile, loadAnySchemaFile, loadAdcSchemaFile };
