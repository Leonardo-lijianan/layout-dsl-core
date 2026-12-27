import type { Issue } from './issue.js';
import type { LoadResult, ValidationDocument } from './loader.js';

interface AdcRuntime {
  loadSpecs(entryPath: string): Promise<LoadResult>;
  validateDocuments(
    documents: ValidationDocument[],
    loaded: LoadResult,
    targetDocuments?: ValidationDocument[],
  ): Issue[];
}

export type { AdcRuntime };
