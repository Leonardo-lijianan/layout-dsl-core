import { DEFAULT_ERROR_HINT } from '../constants.js';

interface LocatedError {
  keyword: string
  instancePath: string
  message: string
  params?: Record<string, unknown>
}

function formatLocatedError(err: LocatedError): string {
  const p = err.params ?? {};
  const hint = DEFAULT_ERROR_HINT[err.keyword];
  const suffix = hint ? hint(p)
    : Object.keys(p).length > 0 ? ` → ${JSON.stringify(p)}` : '';
  return `[X] ${err.message}${suffix}`;
}

function expandPath(err: LocatedError): string {
  if (err.keyword === 'additionalProperties' && err.params?.additionalProperty)
    return `${err.instancePath}/${err.params.additionalProperty}`;
  if (err.keyword === 'required' && err.params?.missingProperty)
    return `${err.instancePath}/${err.params.missingProperty}`;
  return err.instancePath;
}

export { formatLocatedError, expandPath };
export type { LocatedError };
