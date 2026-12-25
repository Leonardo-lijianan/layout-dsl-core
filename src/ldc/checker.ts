// src/ldc/checker.ts
import { Ajv2020 } from 'ajv/dist/2020.js';
import { loadAdcSchemaFile, loadAnySchemaFile } from "../adc/loader.js";
import { adcChecker } from "../adc/index.js";
import { loadLdcCompDefsFile } from './loader.js';
import { listCompDefFiles } from './loader.js';
import type { ErrorObject, ValidateFunction } from 'ajv';
import { ajvToLocated, renderLocatedErrors } from '../adc/error/render.js';
import type { ValidateTables } from '../adc/checker/symbol-table.js';
import type { LdcNode, LdcProject } from './types/generated.js';
import type { LocatedError } from '../adc/types/error.js';
import { walk, matchPointer, collectByPointer } from '../adc/checker/rules.js';
import { errDictNotFound, errDuplicateId, errRefNotFound, errUnknownComponent } from './error.js';

// 初始化ajv
const ldcAjv = new Ajv2020({ allErrors: true });
ldcAjv.addKeyword({ keyword: 'x-ui', schemaType: 'object', valid: true });
const commonSchemaBundle = await loadAnySchemaFile('assets/ldc/schemas/common.yaml');
ldcAjv.addSchema(commonSchemaBundle.value, "ldc:common");

// 生成 Component definitions 校验器
const compsDefSchemaBundle = await loadAnySchemaFile('assets/ldc/schemas/comps.schema.yaml');
const validateCompsDef = ldcAjv.compile(compsDefSchemaBundle.value);

// 生成 ldc 校验器并校验是否符合adc
const ldcSchemaBundle = await loadAdcSchemaFile('assets/ldc/schemas/ldc.adc.yaml');
const { decl, schema, errors } = adcChecker(ldcSchemaBundle.value);
if (errors.length) throw new Error('ldc.adc.yaml 声明形状错误 -> adc校验失败');   // 或边界 render，见下

// 处理decl
const refTargets       = decl.$refTargets as Record<string, string>; // {dict:'/dicts', state:'/state', overlay:'/overlays'}
const uniqueKeyPatterns = (decl.$uniqueKeys as string[]) ?? [];
const refineRules = (decl.$refine as RefineRule[]) ?? [];

// 处理schema
const validateLdc = ldcAjv.compile(schema);


const COMP_DEFS_DIR = 'assets/ldc/components/builtin/';
// 领域侧：只填，不判定
const validTables: ValidateTables = new Map();
const comps = new Map<string, ValidateFunction>();
validTables.set('components', comps);

// 替掉手抄的 COMPS_YAML_FILE_PATHS
for (const filePath of await listCompDefFiles(COMP_DEFS_DIR)) {
  // 导入真正的components文件并转成js原生对象
  console.log(`校验 ${filePath}:`);
  const bundle = await loadLdcCompDefsFile(filePath);

  // 验证
  if (validateCompsDef(bundle.value)) {
    console.log('validateCompsDef校验通过');
    for (const compDef of bundle.value.componentDefs) {
      const validatePropsParticle = ldcAjv.compile(compDef.propsSchema);
      comps.set(compDef.type, validatePropsParticle);
      console.log(`type: ${compDef.type}`);
    }
  } else {
    const errs: string = renderLocatedErrors(validateCompsDef.errors?.map(ajvToLocated) ?? [], bundle.doc, bundle.source);
    console.error(errs);
  }
}

type RefineRule = { field: string; by: string; table: string };

// 遍历 + 按兄弟字段动态选：返回数据，不打印
function validateTables(project: LdcProject): LocatedError[] {
  const out: LocatedError[] = [];
  const visit = (node: LdcNode, path: string) => {
    const rec = node as unknown as Record<string, unknown>;
    for (const rule of refineRules) {
      if (rule.field !== 'props') continue;              // 这一版只处理粗 object 的 props
      const key = String(rec[rule.by] ?? '');
      const validate = validTables.get(rule.table)?.get(key);
      if (!validate) { out.push(errUnknownComponent(path, key)); continue; }
      if (validate(rec[rule.field])) continue;
      for (const e of validate.errors ?? [])
        out.push(ajvToLocated({
          ...e, instancePath: `${path}/${rule.field}${e.instancePath}`
        } as ErrorObject));
    }
    node.children?.forEach((n, i) => visit(n, `${path}/children/${i}`));
    for (const [slot, nodes] of Object.entries(node.slots ?? {}))
      nodes.forEach((n, i) => visit(n, `${path}/slots/${slot}/${i}`));
  };
  visit(project.layout, '/layout');
  project.overlays?.forEach((n, i) => visit(n, `/overlays/${i}`));
  return out;
}

export { ldcChecker };
