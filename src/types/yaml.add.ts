import { parseDocument } from 'yaml';
import type { AnySchema } from 'ajv';
import type { LdcComponentDefs, LdcDoc } from './generated.js';

// 用 ReturnType 推断 parseDocument 的返回类型，不导入 Document，避免 DOM 冲突
type YamlDocument = ReturnType<typeof parseDocument>;

interface LoadedYamlBundle<T> {
  source: string,
  doc: YamlDocument,
  value: T
};

type LoadedAnySchemaBundle = LoadedYamlBundle<AnySchema>;
type LoadedLdcCompDefsBundle = LoadedYamlBundle<LdcComponentDefs>;
type LoadedLdcDocBundle = LoadedYamlBundle<LdcDoc>;

export type { YamlDocument, LoadedYamlBundle, LoadedAnySchemaBundle, LoadedLdcCompDefsBundle, LoadedLdcDocBundle };
