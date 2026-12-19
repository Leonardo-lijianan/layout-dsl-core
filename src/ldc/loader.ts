import { loadYamlFile } from '../adc/loader.js';
import type { LoadedLdcCompDefsBundle, LoadedLdcDocBundle } from './types/loader.js';
import type { LdcComponentDefs, LdcDoc } from './types/generated.js';

async function loadLdcCompDefsFile(filePath: string): Promise<LoadedLdcCompDefsBundle> {
  return loadYamlFile<LdcComponentDefs>(filePath);
}

async function loadLdcDocFile(filePath: string): Promise<LoadedLdcDocBundle> {
  return loadYamlFile<LdcDoc>(filePath);
}

export { loadLdcCompDefsFile, loadLdcDocFile };
