import type { YamlDocument } from './aliases.js';
import type { AdcSchema } from './generated.js';
import type { Issue } from './issue.js';

interface LoadedYamlBundle<T = unknown> {
  source: string;
  doc: YamlDocument;
  value: T;
}

interface LoadResult {
  specs: Map<string, AdcSchema>;
  files: Map<string, string>;
  issues: Issue[];
}

interface AdcLoadOptions {
  rootDir?: string;
  configPath?: string;
  adcSchemaPath?: string;
  configSchemaPath?: string;
  mappings?: Record<string, string>;
  specDirs?: string[];
}

interface ValidationDocument {
  specId: string;
  value: unknown;
  filePath?: string;
  bundle?: LoadedYamlBundle;
}

export type { AdcLoadOptions, LoadedYamlBundle, LoadResult, ValidationDocument };
