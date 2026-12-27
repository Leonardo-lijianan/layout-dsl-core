import type { Issue } from 'any-dsl-core/browser';

interface LdcOptions {
  rootDir?: string;
  configPath?: string;
  schemaPath?: string;
  componentDir?: string;
  renderPackageDir?: string;
}

interface LdcValidationResult {
  issues: Issue[];
  project: unknown;
  componentCount: number;
}

export type { LdcOptions, LdcValidationResult };
