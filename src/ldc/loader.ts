import { loadYamlFile } from '../adc/loader.js';
import type { LoadedLdcCompDefsBundle, LoadedLdcProjectBundle } from './types/loader.js';
import type { LdcComponentDefs, LdcProject } from './types/generated.js';
import { listYamlFiles } from '../adc/loader.js';

async function listCompDefFiles(dir: string): Promise<string[]> {
  return listYamlFiles(dir);
}

async function loadLdcCompDefsFile(filePath: string): Promise<LoadedLdcCompDefsBundle> {
  return loadYamlFile<LdcComponentDefs>(filePath);
}

async function loadLdcProjectFile(filePath: string): Promise<LoadedLdcProjectBundle> {
  return loadYamlFile<LdcProject>(filePath);
}

export { listCompDefFiles, loadLdcCompDefsFile, loadLdcProjectFile };
