import type { AnySchema } from 'ajv';
import type { YamlDocument } from './aliases.js';
import type { AdcSchema } from './generated.js';

interface LoadedYamlBundle<T> {
  source: string,
  doc: YamlDocument,
  value: T
};

type LoadedAnySchemaBundle = LoadedYamlBundle<AnySchema>;
type LoadedAdcSchemaBundle = LoadedYamlBundle<AdcSchema>;

export type { YamlDocument, LoadedYamlBundle, LoadedAnySchemaBundle, LoadedAdcSchemaBundle };
