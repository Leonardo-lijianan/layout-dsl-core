import type { ErrorObject } from 'ajv';
import type {  YamlDocument } from '../types/aliases.js';
import { isNode } from '../guards.js';
import { KEYWORD_HINT } from '../constants.js';

interface LocatedError {
  keyword: string,
  instancePath: string,
  message: string,
  params?: Record<string, unknown>
}

function expandPath(err: LocatedError): string {
  if (err.keyword === 'additionalProperties' && err.params?.additionalProperty)
    return `${err.instancePath}/${err.params.additionalProperty}`;
  if (err.keyword === 'required' && err.params?.missingProperty)
    return `${err.instancePath}/${err.params.missingProperty}`;
  return err.instancePath;
}

// 从字符偏移量算行号（返回从1开始的行号）（不依赖库方法，自己算更稳）
function getYamlLine(source: string, offset: number): number {
  if (offset < 0) return 1;
  return source.slice(0, offset).split('\n').length;
}

// 获取错误行前后各 context 行的上下文
function getContext(source: string, line: number, context = 2): string {
  const lines = source.split('\n');
  const idx = line - 1; // 转成0-based索引
  const start = Math.max(0, idx - context);
  const end = Math.min(lines.length - 1, idx + context);
  let result = '';
  for (let i = start; i <= end; i++) {
    const marker = i === idx ? '> ' : '  ';
    result += `${marker}${i + 1}: ${lines[i]}\n`;
  }
  return result;
}

// 由 formatAjvError 改名：现在吃的是 LocatedError
function formatLocatedError(err: LocatedError): string {
  const p = err.params ?? {};
  const hint = KEYWORD_HINT[err.keyword];                 // 存一次
  const suffix = hint ? hint(p)                                             // 已窄化
                      : Object.keys(p).length > 0 ? ` → ${JSON.stringify(p)}` : '';
  return `x ${err.message ?? '校验失败'}${suffix}`;
}

function renderError(err: LocatedError, doc: YamlDocument, source: string): string {
  const specificPath = expandPath(err);
  const segments = specificPath.split('/').filter(Boolean);
  const original = err.instancePath.split('/').filter(Boolean);

  let node: unknown = doc.getIn(segments, true);
  if (node === undefined) node = doc.getIn(original, true);

  let line: number | '?' = '?';
  if (isNode(node) && node.range?.[0] != null) {
    line = getYamlLine(source, node.range[0]);
  } else if (isNode(doc.contents) && doc.contents.range?.[0] != null) {
    line = getYamlLine(source, doc.contents.range[0]);
  }

  const ctx = typeof line === 'number' ? getContext(source, line) : '';
  let msg = `  [X] ${formatLocatedError(err)}`;        // ← 用上 formatLocatedError
  msg += `\n  路径: ${specificPath || '根'}\n  行号: 第${line}行`;
  if (ctx) msg += `\n  上下文:\n${ctx}`;
  return msg;
}

// ajv 原生 ErrorObject → 统一内部形态（自定义错误也直接造 LocatedError）
function ajvToLocated(err: ErrorObject): LocatedError {
  return {
    keyword: err.keyword,
    instancePath: err.instancePath,
    message: err.message ?? '校验失败',
    params: err.params as Record<string, unknown>
  }
}

// ajv 边界：ErrorObject[] 进，转一次
function renderAjvErrors(
  errors: ErrorObject[] | null | undefined,
  doc: YamlDocument,
  source: string
): string {
  if (!errors?.length) return ''
  return renderLocatedErrors(errors.map(ajvToLocated), doc, source)
}

// 内部：全程 LocatedError，供自定义检查直接用
function renderLocatedErrors(
  errors: LocatedError[],
  doc: YamlDocument,
  source: string
): string {
  return errors.map(e => renderError(e, doc, source)).join('\n\n')
}

export { getYamlLine, renderAjvErrors };
