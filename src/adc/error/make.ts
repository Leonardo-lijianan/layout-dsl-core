import type { LocatedError } from "../types/error.js";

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

export { makeError };
