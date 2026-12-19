type P = Record<string, unknown>;
const J = JSON.stringify;

// 先放一对一的
const DEFAULT_ERROR_HINT: Record<string, (p: P) => string> = {
  additionalProperties: p => ` -> 多余属性: "${p.additionalProperty}"`,
  required:             p => ` -> 缺失属性: "${p.missingProperty}"`,
  type:                 p => ` -> 期望类型: ${J(p.type)}`,
  enum:                 p => ` -> 允许值: ${J(p.allowedValues)}`,
  const:                p => ` -> 期望值: ${J(p.allowedValue)}`,
  uniqueItems:          p => ` -> 重复项位置: 第${p.i}个 和 第${p.j}个`,
  pattern:              p => ` -> 需匹配正则: ${p.pattern}`,
  format:               p => ` -> 期望格式: ${p.format}`,
  multipleOf:           p => ` -> 必须是 ${p.multipleOf} 的倍数`
};

// 再批量挂“同文案”的键 —— 重复消失
const bindHints = (keys: string[], fn: (p: P) => string, table: Record<string, (p: P) => string>=DEFAULT_ERROR_HINT) =>
  keys.forEach(k => { table[k] = fn; });

// const bindHint = (key: string, fn: (p: P) => string, table: Record<string, (p: P) => string>=DEFAULT_ERROR_HINT) =>
//   table[key] = fn;

bindHints(
  ['minimum', 'maximum', 'exclusiveMinimum', 'exclusiveMaximum'],
  (p: P) => ` -> 需满足: ${p.comparison} ${p.limit}`
);
bindHints(
  ['minLength', 'maxLength'],
  (p: P) => ` -> 长度限制: ${p.limit}`
);
bindHints(
  ['minItems', 'maxItems'],
  (p: P) => ` -> 数组长度限制: ${p.limit}`
);
bindHints(
  ['minProperties', 'maxProperties'],
  (p: P) => ` -> 属性数量限制: ${p.limit}`
);

// ============

const CONTEXT_LINES: number  = 2;

export { DEFAULT_ERROR_HINT, CONTEXT_LINES };
