import type { AnySchema } from 'ajv';
import type { YamlDocument } from './aliases.js';

interface LoadedYamlBundle<T> {
  source: string,
  doc: YamlDocument,
  value: T
};

type LoadedAnySchemaBundle = LoadedYamlBundle<AnySchema>;

export type { YamlDocument, LoadedYamlBundle, LoadedAnySchemaBundle };
