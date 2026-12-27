import type { parseDocument } from 'yaml';

// 用 ReturnType 推断 parseDocument 的返回类型，不导入 Document，避免 DOM 冲突
type YamlDocument = ReturnType<typeof parseDocument>;

export type { YamlDocument };
