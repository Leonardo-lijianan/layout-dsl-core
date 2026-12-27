import type { Dirent } from 'node:fs';
import { readdir, readFile } from 'node:fs/promises';
import { join, relative } from 'node:path';
import { AdcCoreError } from 'any-dsl-core';
import type { LdcRenderPackageFile, LdcRenderPackageSource } from './types/render-package.js';

async function readPackageFiles(
  packageRoot: string,
  directory: string,
): Promise<LdcRenderPackageFile[]> {
  let entries: Dirent[];
  try {
    entries = await readdir(directory, { withFileTypes: true });
  } catch (cause) {
    throw new AdcCoreError(`Unable to scan render package directory: ${directory}`, cause);
  }

  const files: LdcRenderPackageFile[] = [];
  for (const entry of entries) {
    const filePath = join(directory, entry.name);
    if (entry.isDirectory()) {
      files.push(...(await readPackageFiles(packageRoot, filePath)));
      continue;
    }
    if (!entry.isFile()) continue;
    const fileName = relative(packageRoot, filePath).replaceAll('\\', '/');
    if (fileName === 'package.crp.yaml') continue;
    try {
      files.push({ path: fileName, content: await readFile(filePath) });
    } catch (cause) {
      throw new AdcCoreError(`Unable to read render package asset: ${filePath}`, cause);
    }
  }
  return files;
}

async function loadRenderPackageDirectory(directory: string): Promise<LdcRenderPackageSource[]> {
  let entries: Dirent[];
  try {
    entries = await readdir(directory, { withFileTypes: true });
  } catch (cause) {
    throw new AdcCoreError(`Unable to scan render package directory: ${directory}`, cause);
  }

  const packages: LdcRenderPackageSource[] = [];
  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    const packageRoot = join(directory, entry.name);
    const manifestPath = join(packageRoot, 'package.crp.yaml');
    let source: string;
    try {
      source = await readFile(manifestPath, 'utf8');
    } catch (cause) {
      throw new AdcCoreError(`Unable to read render package manifest: ${manifestPath}`, cause);
    }
    packages.push({
      fileName: `${entry.name}/package.crp.yaml`,
      source,
      files: await readPackageFiles(packageRoot, packageRoot),
    });
  }
  return packages;
}

export { loadRenderPackageDirectory };
