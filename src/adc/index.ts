import { loadAdcSchemaFile } from "./loader.js";
import { buildAdcChecker } from "./checker/checker.js";

const adcSchemaBundle = await loadAdcSchemaFile('assets/adc/schemas/adc.schema.yaml');

const { adcAjv, adcChecker } = buildAdcChecker(adcSchemaBundle);

export { adcAjv, adcChecker };
