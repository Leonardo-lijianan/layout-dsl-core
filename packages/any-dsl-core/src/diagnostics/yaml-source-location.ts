import type { ErrorObject } from 'ajv';
import { isMap, isNode, isScalar } from 'yaml';
import type { YamlDocument } from '../types/aliases.js';

type ErrorParams = Record<string, unknown>;
const stringify = JSON.stringify;

const ERROR_HINTS: Record<string, (params: ErrorParams) => string> = {
  additionalProperties: (params) => ` -> 多余属性: "${params.additionalProperty}"`,
  required: (params) => ` -> 缺失属性: "${params.missingProperty}"`,
  type: (params) => ` -> 期望类型: ${stringify(params.type)}`,
  enum: (params) => ` -> 允许值: ${stringify(params.allowedValues)}`,
  const: (params) => ` -> 期望值: ${stringify(params.allowedValue)}`,
  uniqueItems: (params) => ` -> 重复项位置: 第${params.i}个 和 第${params.j}个`,
  pattern: (params) => ` -> 需匹配正则: ${params.pattern}`,
  format: (params) => ` -> 期望格式: ${params.format}`,
  multipleOf: (params) => ` -> 必须是 ${params.multipleOf} 的倍数`,
  minimum: (params) => ` -> 需满足: ${params.comparison} ${params.limit}`,
  maximum: (params) => ` -> 需满足: ${params.comparison} ${params.limit}`,
  exclusiveMinimum: (params) => ` -> 需满足: ${params.comparison} ${params.limit}`,
  exclusiveMaximum: (params) => ` -> 需满足: ${params.comparison} ${params.limit}`,
  minLength: (params) => ` -> 长度限制: ${params.limit}`,
  maxLength: (params) => ` -> 长度限制: ${params.limit}`,
  minItems: (params) => ` -> 数组长度限制: ${params.limit}`,
  maxItems: (params) => ` -> 数组长度限制: ${params.limit}`,
  minProperties: (params) => ` -> 属性数量限制: ${params.limit}`,
  maxProperties: (params) => ` -> 属性数量限制: ${params.limit}`,
};

function getYamlPos(source: string, offset: number): { line: number; column: number } {
  if (offset < 0) return { line: 1, column: 1 };
  const before = source.slice(0, offset);
  const lines = before.split('\n');
  const line = lines.length;
  const column = (lines[lines.length - 1]?.length ?? 0) + 1;
  return { line, column };
}

function getYamlLine(source: string, offset: number): number {
  return getYamlPos(source, offset).line;
}

function pointerOf(err: ErrorObject): string {
  if (err.keyword === 'additionalProperties' && typeof err.params?.additionalProperty === 'string')
    return `${err.instancePath}/${err.params.additionalProperty}`;
  if (err.keyword === 'required' && typeof err.params?.missingProperty === 'string')
    return `${err.instancePath}/${err.params.missingProperty}`;
  return err.instancePath || '/';
}

function messageOf(err: ErrorObject): string {
  const hint = ERROR_HINTS[err.keyword];
  const suffix = hint
    ? hint(err.params ?? {})
    : Object.keys(err.params ?? {}).length > 0
      ? ` → ${JSON.stringify(err.params)}`
      : '';
  return `${err.message ?? err.keyword}${suffix}`;
}

function locateLine(
  doc: YamlDocument,
  source: string,
  pointer: string,
  atKey = false,
): number | '?' {
  const segments = pointer.split('/').filter(Boolean);

  if (atKey && segments.length > 0) {
    const key = segments[segments.length - 1];
    const parent: unknown = doc.getIn(segments.slice(0, -1), true);
    if (isMap(parent)) {
      for (const it of parent.items) {
        const keyNode = it.key;
        if (isScalar(keyNode) && keyNode.value === key && keyNode.range?.[0] != null) {
          return getYamlLine(source, keyNode.range[0]);
        }
      }
    }
  }

  const node: unknown = doc.getIn(segments, true);
  if (isNode(node) && node.range?.[0] != null) return getYamlLine(source, node.range[0]);

  // required 缺失键 / additionalProperties 等情况：回退到最近真实祖先
  for (let i = segments.length - 1; i > 0; i--) {
    const parent: unknown = doc.getIn(segments.slice(0, i), true);
    if (isNode(parent) && parent.range?.[0] != null) return getYamlLine(source, parent.range[0]);
  }
  const root: unknown = doc.contents;
  if (isNode(root) && root.range?.[0] != null) return getYamlLine(source, root.range[0]);
  return '?';
}

export { getYamlPos, locateLine, messageOf, pointerOf };
