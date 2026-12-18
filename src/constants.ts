type P = Record<string, unknown>;
const J = JSON.stringify;

const HINT = {
  cmp:     (p: P) => ` → 需满足: ${p.comparison} ${p.limit}`,
  len:     (p: P) => ` → 长度限制: ${p.limit}`,
  arrLen:  (p: P) => ` → 数组长度限制: ${p.limit}`,
  propLen: (p: P) => ` → 属性数量限制: ${p.limit}`
} as const;

// 先放一对一的
const KEYWORD_HINT: Record<string, (p: P) => string> = {
  additionalProperties: p => ` → 多余属性: "${p.additionalProperty}"`,
  required:             p => ` → 缺失属性: "${p.missingProperty}"`,
  type:                 p => ` → 期望类型: ${J(p.type)}`,
  enum:                 p => ` → 允许值: ${J(p.allowedValues)}`,
  const:                p => ` → 期望值: ${J(p.allowedValue)}`,
  uniqueItems:          p => ` → 重复项位置: 第${p.i}个 和 第${p.j}个`,
  pattern:              p => ` → 需匹配正则: ${p.pattern}`,
  format:               p => ` → 期望格式: ${p.format}`,
  multipleOf:           p => ` → 必须是 ${p.multipleOf} 的倍数`
};

// 再批量挂“同文案”的键 —— 重复消失
const alias = (keys: string[], fn: (p: P) => string) =>
  keys.forEach(k => { KEYWORD_HINT[k] = fn; });

alias(['minimum', 'maximum', 'exclusiveMinimum', 'exclusiveMaximum'], HINT.cmp);
alias(['minLength', 'maxLength'], HINT.len);
alias(['minItems', 'maxItems'], HINT.arrLen);
alias(['minProperties', 'maxProperties'], HINT.propLen);

// ============

const CONTEXT_LINES: number  = 2;

export { KEYWORD_HINT, CONTEXT_LINES };
