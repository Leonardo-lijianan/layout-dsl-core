// src/adc/checker/checker.ts
import { Ajv2020 } from 'ajv/dist/2020.js';
import type { AnySchema, SchemaObject, ValidateFunction } from 'ajv';
import { ajvToLocated } from '../error/render.js';
import type { LocatedError } from '../types/error.js';
import { SchemaError } from '../types/error.js';
import type { AdcSchema } from '../types/generated.js';

type SplitResult = {
  decl: Record<string, unknown>;
  schema: AnySchema;
  errors: LocatedError[];
};

function buildAdcChecker(adcSchema: AnySchema) {
  const adcAjv = new Ajv2020({ allErrors: true });

  if (typeof adcSchema === 'boolean')
    throw new SchemaError('adc.schema.yaml 必须是对象 schema');

  let validateAdc: ValidateFunction;
  try { validateAdc = adcAjv.compile(adcSchema); }
  catch (e) { throw new SchemaError('*.adc.yaml 编译失败', e); }
  const ADC_KEYS = new Set(Object.keys(adcSchema.properties ?? {}));

  function adcChecker(adcInstance: AdcSchema): SplitResult {
    if (typeof adcInstance === 'boolean') return { decl: {}, schema: adcInstance, errors: [] };

    const errors: LocatedError[] = [];
    if (!validateAdc(adcInstance)) errors.push(...(validateAdc.errors ?? []).map(ajvToLocated));

    const decl: Record<string, unknown> = {};
    const schema: SchemaObject = {};
    for (const [k, v] of Object.entries(adcInstance)) {
      if (ADC_KEYS.has(k)) decl[k] = v;
      else schema[k] = v;
    }
    return { decl, schema, errors };
  }

  return { adcAjv, adcChecker };
}

export { buildAdcChecker };
export type { SplitResult };
