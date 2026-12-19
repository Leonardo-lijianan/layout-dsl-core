// src/validate/checker.ts
import type { ErrorObject } from 'ajv';
import type { JsonObject } from '../types/generated.js';
import { ajvToLocated } from '../error/render.js';
import type { LocatedError } from '../error/format.js';

// ── 自定义错误工厂：跟 ajv 出来的 LocatedError 同一契约 ──
function makeError(
  instancePath: string,
  message: string,
  extra: { keyword?: string; params?: Record<string, unknown> } = {}
): LocatedError {
  return {
    keyword: extra.keyword ?? 'custom',
    instancePath,
    message,
    params: extra.params ?? {}
  }
}

// 语义化构造器：keyword 决定 KEYWORD_HINT 查表文案
const errUnknownComponent = (path: string, type: string) =>
  makeError(path, `component类型 ${type} 不存在`, { keyword: 'componentExists', params: { type } });

const errDictNotFound = (path: string, dict: string) =>
  makeError(path, `字典 ${dict} 不存在`, { keyword: 'dictExists', params: { dict } });

// ── props 校验：包一层 ajv，把路径拼成文档绝对路径 ──
// 跟 ajv 的 validateXxx 同形状：给数据，还 LocatedError[]，不打印
function validateProps(
  type: string,
  props: JsonObject | undefined,
  basePath: string,                       // 如 /layout/props，由调用方给
  validate: (p: JsonObject | undefined) => boolean,   // propsSchemaMap.get(type)
  rawErrors: () => ErrorObject[] | null | undefined   // validate.errors 的取法
): LocatedError[] {
  if (!validate) return [errUnknownComponent(basePath.replace(/\/props$/, ''), type)];
  if (validate(props)) return [];
  return (rawErrors() ?? []).map(e =>
    ajvToLocated({ ...e, instancePath: `${basePath}${e.instancePath}` } as ErrorObject)
  );
}
