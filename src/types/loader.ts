import type { AnySchema } from 'ajv';
import type { LdcComponentDefs, LdcDoc } from './generated.js';
import type { YamlDocument } from './aliases.js';

interface LoadedYamlBundle<T> {
  source: string,
  doc: YamlDocument,
  value: T
};

type LoadedAnySchemaBundle = LoadedYamlBundle<AnySchema>;
type LoadedLdcCompDefsBundle = LoadedYamlBundle<LdcComponentDefs>;
type LoadedLdcDocBundle = LoadedYamlBundle<LdcDoc>;

export type { YamlDocument, LoadedYamlBundle, LoadedAnySchemaBundle, LoadedLdcCompDefsBundle, LoadedLdcDocBundle };
