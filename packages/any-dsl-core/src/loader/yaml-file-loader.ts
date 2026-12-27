import type { Dirent } from 'node:fs';
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { parseDocument } from 'yaml';
import { AdcCoreError } from '../core-error.js';
import type { LoadedYamlBundle } from '../types/loader.js';

async function loadYamlFile<T = unknown>(filePath: string): Promise<LoadedYamlBundle<T>> {
  let source: string;
  try {
    source = await readFile(filePath, 'utf8');
  } catch (cause) {
    const code = (cause as NodeJS.ErrnoException).code;
    const reason =
      code === 'ENOENT'
        ? 'File does not exist'
        : code === 'EACCES'
          ? 'File is not readable'
          : code === 'EISDIR'
            ? 'Path is a directory'
            : 'Unable to read file';
    throw new AdcCoreError(`${reason}: ${filePath}`, cause);
  }

  const doc = parseDocument(source);
  return { source, doc, value: doc.toJS() as T };
}

async function listYamlFiles(dir: string, pattern: RegExp = /\.yaml$/): Promise<string[]> {
  let entries: Dirent[];
  try {
    entries = await readdir(dir, { withFileTypes: true });
  } catch (cause) {
    throw new AdcCoreError(`Unable to scan spec directory: ${dir}`, cause);
  }
  return entries
    .filter((entry) => entry.isFile() && pattern.test(entry.name))
    .map((entry) => join(dir, entry.name))
    .sort();
}

export { listYamlFiles, loadYamlFile };
