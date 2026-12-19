// // Ajv2020会自动注册$schema: "https://json-schema.org/draft/2020-12/schema"
// import { Ajv2020 } from 'ajv/dist/2020.js';
// import type { ValidateFunction } from 'ajv';
// import { renderAjvErrors, type LocatedError } from '../adc/error/render.js';
// import { loadAnySchemaFile } from '../adc/loader.js';
// import { loadLdcCompDefsFile, loadLdcDocFile } from './loader.js';
// import type { JsonObject } from '../adc/types/generated.js';
// import type { CheckCtx } from '../adc/checker/ctx.js';
//
// const ajv = new Ajv2020({ allErrors: true });
// // 声明自定义 UI 注解关键字，避免 strict mode 报 unknown keyword
// ajv.addKeyword({ keyword: 'x-ui', schemaType: 'object', valid: true });
// const commonSchemaBundle = await loadAnySchemaFile('assets/ldc/schemas/common.yaml');
// ajv.addSchema(commonSchemaBundle.value, "ldc:common");
//
// const compsDefSchemaBundle = await loadAnySchemaFile('assets/ldc/schemas/comps.schema.yaml');
// const validateCompsDef = ajv.compile(compsDefSchemaBundle.value);
//
// const ldcSchemaBundle = await loadAnySchemaFile('assets/ldc/schemas/ldc.schema.yaml');
// const validateLdc = ajv.compile(ldcSchemaBundle.value);
//
//
//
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
//
//
// // ========================================
//
// const projectFilePath: string = 'projects/example.ldc.yaml';
//
// const ldcDocBundle = await loadLdcDocFile(projectFilePath);
//
// function validateProps(type: string, props: JsonObject | undefined, ctx: CheckCtx)/* : LocatedError */ {
//   const validate = propsSchemaMap.get(type);
//   if (!validate) {
//     console.error(` [X] component类型${type}不存在！`);
//     return ;
//   }
//   if (validate(props)) {
//     console.log('validateProps校验通过');
//   } else {
//     // 关键：把 props 内的相对路径拼成文档绝对路径
//     const errs: string = renderAjvErrors(
//       validate.errors!.map(e => ({ ...e, instancePath: `${ctx.path}/props${e.instancePath}` })),
//       ctx.doc, ctx.source
//     );
//     console.error(errs);
//   }
// }
//
// // 验证ldcDoc
// console.log(`校验 ${projectFilePath}:`);
// if (validateLdc(ldcDocBundle.value)) {
//   console.log('validateLdc校验通过');
//   // validateProps()
//   // ldcDocBundle.value.layout.props
//   // ldcDocBundle.value.layout.children
//   const ctx: CheckCtx = {
//     doc: ldcDocBundle.doc,
//     source: ldcDocBundle.source,
//     path: '/layout'
//   };
//   validateProps(ldcDocBundle.value.layout.type, ldcDocBundle.value.layout.props, ctx);
// } else {
//   const errs: string = renderAjvErrors(validateLdc.errors, ldcDocBundle.doc, ldcDocBundle.source);
//   console.error(errs);
// }
