import { renderAjvErrors, renderLocatedErrors } from "../adc/error/render.js";
import { validateLdc, validateTables } from "./checker.js";
import { loadLdcProjectFile } from "./loader.js";


const projectFilePath: string = 'projects/example.ldc.yaml';

const ldcProjectBundle = await loadLdcProjectFile(projectFilePath);

if (validateLdc(ldcProjectBundle.value)) {
  console.log('validateLdc校验通过');
  const locatedErrs = validateTables(ldcProjectBundle.value);
  if (locatedErrs.length>0) {
    const errs: string = renderLocatedErrors(locatedErrs, ldcProjectBundle.doc, ldcProjectBundle.source);
    console.error(errs);
  } else {
    console.log('validateTables校验通过');
  }
} else {
  const errs: string = renderAjvErrors(validateLdc.errors, ldcProjectBundle.doc, ldcProjectBundle.source);
  console.error(errs);
}
