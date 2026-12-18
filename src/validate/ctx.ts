import type { YamlDocument } from '../types/aliases.js';

interface ValidateCtx {
  doc: YamlDocument,
  source: string,
  path: string        // 当前节点在文档中的路径，如 /layout/children/0
};

export type { ValidateCtx };
