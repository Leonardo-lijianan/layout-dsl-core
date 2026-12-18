import type { ErrorObject } from 'ajv';
import type { YamlDocument } from '../types/aliases.js';
import { expandPath, formatLocatedError } from './format.js';
import { lineOf, getContext } from './locate.js';
import type { LocatedError } from './format.js';

function renderError(err: LocatedError, doc: YamlDocument, source: string): string {
  const specificPath = expandPath(err);
  const segments = specificPath.split('/').filter(Boolean);
  const original = err.instancePath.split('/').filter(Boolean);

  const line = lineOf(doc, source, segments, err.keyword, err.params ?? {})
           ?? lineOf(doc, source, original, err.keyword, err.params ?? {});

  const ctx = typeof line === 'number' ? getContext(source, line) : '';
  let msg = `  ${formatLocatedError(err)}`;
  msg += `\n  路径: ${specificPath || '根'}\n  行号: 第${line}行`;
  if (ctx) msg += `\n  上下文:\n${ctx}`;
  return msg;
}

// 边界：ajv → 内部。脏在这里洗一次
function ajvToLocated(err: ErrorObject): LocatedError {
  return {
    keyword: err.keyword,
    instancePath: err.instancePath,
    message: err.message ?? 'undefined ajv error',
    params: (err.params as Record<string, unknown>) ?? {}
  };
}

function renderAjvErrors(errors: ErrorObject[] | null | undefined, doc: YamlDocument, source: string): string {
  if (!errors?.length) return '';
  return renderLocatedErrors(errors.map(ajvToLocated), doc, source);
}

function renderLocatedErrors(errors: LocatedError[], doc: YamlDocument, source: string): string {
  return errors.map(e => renderError(e, doc, source)).join('\n\n');
}

export { renderAjvErrors, renderLocatedErrors, ajvToLocated };
export type { LocatedError };
