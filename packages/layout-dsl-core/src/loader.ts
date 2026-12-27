import type { Dirent } from 'node:fs';
import { readdir } from 'node:fs/promises';
import { join } from 'node:path';
import type { LoadedYamlBundle } from 'any-dsl-core';
import { AdcCoreError, loadYamlFile } from 'any-dsl-core';

async function loadLdcProjectFile(filePath: string): Promise<LoadedYamlBundle> {
  return loadYamlFile(filePath);
}

async function loadComponentCatalogFiles(directory: string): Promise<string[]> {
  let entries: Dirent[];
  try {
    entries = await readdir(directory, { withFileTypes: true });
  } catch (cause) {
    throw new AdcCoreError(`Unable to scan component directory: ${directory}`, cause);
  }
  return entries
    .filter((entry) => entry.isFile() && /\.cds\.yaml$/.test(entry.name))
    .map((entry) => join(directory, entry.name))
    .sort();
}

async function loadComponentCatalog(filePath: string): Promise<LoadedYamlBundle> {
  return loadYamlFile(filePath);
}

export { loadComponentCatalog, loadComponentCatalogFiles, loadLdcProjectFile };
