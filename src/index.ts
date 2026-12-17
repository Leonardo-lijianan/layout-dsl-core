// Ajv2020会自动注册$schema: "https://json-schema.org/draft/2020-12/schema"
import { Ajv2020 } from 'ajv/dist/2020.js';
import type { ValidateFunction } from 'ajv';
import { getYamlValidateErrorDetail, loadAnySchemaFile, loadLdcCompDefsFile, loadLdcDocFile } from './utils.js';

const ajv = new Ajv2020({ allErrors: true });
// 声明自定义 UI 注解关键字，避免 strict mode 报 unknown keyword
ajv.addKeyword({ keyword: 'x-ui', schemaType: 'object', valid: true });
const commonSchemaBundle = await loadAnySchemaFile('assets/schemas/common.yaml');
ajv.addSchema(commonSchemaBundle.value, "ldc:common");

const compsDefSchemaBundle = await loadAnySchemaFile('assets/schemas/comps.schema.yaml');
const validateCompsDef = ajv.compile(compsDefSchemaBundle.value);

const ldcSchemaBundle = await loadAnySchemaFile('assets/schemas/ldc.schema.yaml');
const validateLdc = ajv.compile(ldcSchemaBundle.value);



const COMPS_YAML_FILE_PATHS: string[] = [
  'assets/components/builtin/layout.yaml',
  'assets/components/builtin/form.yaml',
  'assets/components/builtin/composite.yaml'
];

const propSchemaMap = new Map<string, ValidateFunction>();

for (const filePath of COMPS_YAML_FILE_PATHS) {
  // 导入真正的components文件并转成js原生对象
  console.log(`校验 ${filePath}:`);
  const bundle = await loadLdcCompDefsFile(filePath);

  // 验证
  if (validateCompsDef(bundle.value)) {
    console.log('数据校验通过');
    for (const comp of bundle.value.componentDefs) {
      const validatePropParticle = ajv.compile(comp.propsSchema);
      propSchemaMap.set(comp.type, validatePropParticle);
    }
  } else {
    const errs: string = getYamlValidateErrorDetail(validateCompsDef.errors, bundle.doc, bundle.source);
    console.error(errs);
  }
}


// ========================================

const projectFilePath: string = 'projects/example.ldc.yaml';

const ldcDocBundle = await loadLdcDocFile(projectFilePath);



// 验证ldcDoc
console.log(`校验 ${projectFilePath}:`);
if (validateLdc(ldcDocBundle.value)) {
  console.log('数据校验通过');
  // validateProps()
  // ldcDocBundle.value.layout.props
  // ldcDocBundle.value.layout.children
} else {
  const errs: string = getYamlValidateErrorDetail(validateLdc.errors, ldcDocBundle.doc, ldcDocBundle.source);
  console.error(errs);
}
