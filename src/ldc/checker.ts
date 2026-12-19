// src/ldc/checker.ts
import { Ajv2020 } from 'ajv/dist/2020.js';
import { loadAdcSchemaFile, loadAnySchemaFile } from "../adc/loader.js";
import { adcAjv, adcChecker } from "../adc/index.js";

adcAjv.addKeyword({ keyword: 'x-ui', schemaType: 'object', valid: true });
const commonSchemaBundle = await loadAnySchemaFile('assets/ldc/schemas/common.yaml');
adcAjv.addSchema(commonSchemaBundle.value, "ldc:common");

const ajv = new Ajv2020({ allErrors: true });
const compsDefSchemaBundle = await loadAnySchemaFile('assets/ldc/schemas/comps.schema.yaml');
const validateCompsDef = ajv.compile(compsDefSchemaBundle.value);

const ldcSchemaBundle = await loadAdcSchemaFile('assets/ldc/schemas/ldc.schema.yaml');
const { decl, schema, errors } = adcChecker(ldcSchemaBundle.value);
const validateLdc = ajv.compile(schema);



// const COMPS_YAML_FILE_PATHS: string[] = [
//   'assets/ldc/components/builtin/layout.yaml',
//   'assets/ldc/components/builtin/form.yaml',
//   'assets/ldc/components/builtin/composite.yaml'
// ];
//
// const propsSchemaMap = new Map<string, ValidateFunction>();
//
// for (const filePath of COMPS_YAML_FILE_PATHS) {
//   // 导入真正的components文件并转成js原生对象
//   console.log(`校验 ${filePath}:`);
//   const bundle = await loadLdcCompDefsFile(filePath);
//
//   // 验证
//   if (validateCompsDef(bundle.value)) {
//     console.log('validateCompsDef校验通过');
//     for (const compDef of bundle.value.componentDefs) {
//       const validatePropsParticle = ajv.compile(compDef.propsSchema);
//       propsSchemaMap.set(compDef.type, validatePropsParticle);
//       console.log(`type: ${compDef.type}`);
//     }
//   } else {
//     const errs: string = renderAjvErrors(validateCompsDef.errors, bundle.doc, bundle.source);
//     console.error(errs);
//   }
// }


// // ── props 校验：包一层 ajv，把路径拼成文档绝对路径 ──
// // 跟 ajv 的 validateXxx 同形状：给数据，还 LocatedError[]，不打印
// function validateProps(
//   type: string,
//   props: JsonObject | undefined,
//   basePath: string,                       // 如 /layout/props，由调用方给
//   validate: (p: JsonObject | undefined) => boolean,   // propsSchemaMap.get(type)
//   rawErrors: () => ErrorObject[] | null | undefined   // validate.errors 的取法
// ): LocatedError[] {
//   if (!validate) return [errUnknownComponent(basePath.replace(/\/props$/, ''), type)];
//   if (validate(props)) return [];
//   return (rawErrors() ?? []).map(e =>
//     ajvToLocated({ ...e, instancePath: `${basePath}${e.instancePath}` } as ErrorObject)
//   );
// }
