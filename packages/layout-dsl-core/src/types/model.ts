import type { Issue } from 'any-dsl-core';

interface LdcOptions {
  rootDir?: string;
  configPath?: string;
  schemaPath?: string;
  componentDir?: string;
}

interface LdcValidationResult {
  issues: Issue[];
  project: unknown;
  componentCount: number;
}

export type { LdcOptions, LdcValidationResult };
