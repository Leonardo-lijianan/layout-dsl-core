// src/adc/checker/symbol-table.ts —— core 侧，零领域词
import type { ValidateFunction } from "ajv";


type ValidateTable = Map<string, ValidateFunction>;   // discriminator → validate
type ValidateTables = Map<string, ValidateTable>;             // table 名 → 表

function lookup(tables: ValidateTables, table: string, key: string): ValidateFunction | undefined {
  return undefined;
}

export type { ValidateTable, ValidateTables };
export { lookup };
