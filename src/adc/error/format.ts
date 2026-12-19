import { DEFAULT_ERROR_HINT } from '../constants.js';
import type { LocatedError } from "../types/error.js";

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
