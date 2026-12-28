import type { LoadedYamlBundle } from 'any-dsl-core';
import { loadYamlFile } from 'any-dsl-core';

async function loadLdcProjectFile(filePath: string): Promise<LoadedYamlBundle> {
  return loadYamlFile(filePath);
}

export { loadLdcProjectFile };
