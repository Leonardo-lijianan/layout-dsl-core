两个都做，但**分工不同**——不是“二选一”。核心判断：渲染和造错是两件事，别混在一个函数里。

## 为什么不是二选一

- **抽渲染**：解决“报什么格式”。ajv 的错误、你自己查出来的引用错误（`dict` 不存在、`type` 找不到组件），都应该长成同一副样子。
- **造错函数**：解决“怎么让自定义错误进同一条流水线”。ajv 的 `validate.errors` 是 `ErrorObject[]`，你自己 `console.error` 的字符串进不来。

如果你只做渲染，自定义检查还是得拼字符串，格式迟早跟 ajv 的飘移。如果你只做造错，渲染逻辑还是锁在 `getYamlValidateErrorDetail` 里，别的地方用不上。

**正确结构：渲染层独立 + 自定义错误也走 ErrorObject。**

## 第一步：把渲染抽出来（低风险，先做）

现在那段拼字符串的逻辑，抽成只认“一个错误 + 定位信息”的纯函数：

```ts
// src/validate/render.ts
import type { ErrorObject } from 'ajv'
import type { YamlDocument } from 'yaml'

export interface LocatedError {
  keyword: string
  instancePath: string
  message: string
  params?: Record<string, unknown>
}

export function renderError(
  err: LocatedError,
  doc: YamlDocument,
  source: string
): string {
  const specificPath = expandPath(err)
  const segments = specificPath.split('/').filter(Boolean)
  const original = err.instancePath.split('/').filter(Boolean)

  let node: unknown = doc.getIn(segments, true)
  if (node === undefined) node = doc.getIn(original, true)

  let line: number | '?' = '?'
  if (isNode(node) && node.range?.[0] != null) {
    line = getYamlLine(source, node.range[0])
  } else if (isNode(doc.contents) && doc.contents.range?.[0] != null) {
    line = getYamlLine(source, doc.contents.range[0])
  }

  const ctx = typeof line === 'number' ? getContext(source, line, 2) : ''
  let msg = `  [X] ${err.message}`
  msg += `\n  路径: ${specificPath || '根'}\n  行号: 第${line}行`
  if (ctx) msg += `\n  上下文:\n${ctx}`
  return msg
}

function expandPath(err: LocatedError): string {
  if (err.keyword === 'additionalProperties' && err.params?.additionalProperty)
    return `${err.instancePath}/${err.params.additionalProperty}`
  if (err.keyword === 'required' && err.params?.missingProperty)
    return `${err.instancePath}/${err.params.missingProperty}`
  return err.instancePath
}
```

原来的 `getYamlValidateErrorDetail` 变成薄壳：

```ts
export function getYamlValidateErrorDetail(errors, doc, source) {
  if (!errors?.length) return ''
  return errors.map(e => renderError(ajvToLocated(e), doc, source)).join('\n\n')
}
```

这样**自定义检查直接调 `renderError`**，不用再拼一遍格式。

## 第二步：自定义检查也产出 ErrorObject（推荐做法）

不要往 `validate.errors` 里硬塞（那是 ajv 内部状态，会被下次校验覆盖）。**自己攒一个数组，最后跟 ajv 的合并渲染**：

```ts
// src/validate/custom-errors.ts
import type { ErrorObject } from 'ajv'

export function makeError(
  instancePath: string,
  message: string,
  extra: { keyword?: string; params?: Record<string, unknown> } = {}
): ErrorObject {
  return {
    instancePath,
    schemaPath: `#/${extra.keyword ?? 'custom'}`,
    keyword: extra.keyword ?? 'custom',
    params: extra.params ?? {},
    message
  } as ErrorObject
}

// 语义化的快捷构造
export const errUnknownComponent = (path: string, type: string) =>
  makeError(path, `component类型 ${type} 不存在`, {
    keyword: 'componentExists', params: { type }
  })

export const errDictNotFound = (path: string, dict: string) =>
  makeError(path, `字典 ${dict} 不存在`, {
    keyword: 'dictExists', params: { dict }
  })
```

然后你的引用检查就是“产出错误”而不是“打印错误”：

```ts
// src/validate/check-refs.ts
export function checkRefs(doc: LdcProject): ErrorObject[] {
  const errs: ErrorObject[] = []
  // 遍历节点，type 查清单、dict/bind/to 查各自区
  if (!componentMap.has(node.type))
    errs.push(errUnknownComponent(`${nodePath}/type`, node.type))
  return errs
}
```

入口统一收口：

```ts
const ajvErrs = validateLdc(bundle.value) ? [] : (validateLdc.errors ?? [])
const customErrs = checkRefs(bundle.value)
const all = [...ajvErrs, ...customErrs]
if (all.length) console.error(getYamlValidateErrorDetail(all, bundle.doc, bundle.source))
else console.log('数据校验通过')
```

## 为什么不建议“给 ajv validate 加 error”

有三条路，都不如上面干净：

| 做法 | 问题 |
|---|---|
| 直接 `validate.errors.push(...)` | 下次 `validate()` 调用会被 ajv 覆盖，且 `errors` 是 ajv 内部状态 |
| 自定义 ajv `keyword` | 适合“schema 里能声明的规则”，但 `type 存在性`要查外部清单，得靠 `$data` 或闭包传，绕 |
| 改 schema 用 `$data` 引用 | 表达力有限，跨区引用查不了 |

**自己攒数组 + 统一渲染**是最务实的：不跟 ajv 内部状态较劲，格式还统一。

## 一个要顺手处理的点

你 `renderError` 里依赖 `instancePath` 去 `doc.getIn()` 定位行号。自定义错误**必须给对 `instancePath`**（指向那个节点，不是指向 props 内部），否则行号会 fallback 到文档根，定位就废了。所以 `errUnknownComponent` 传的 path 要是 `/layout/children/0/type` 这种**绝对节点路径**——也就是我们上一轮说的 walker 要往下传 `ctx.path` 的原因，两件事在这里接上了。

## 落点

- `render.ts`：渲染逻辑独立，ajv 和自定义共用
- `custom-errors.ts`：`makeError` + 语义化工厂
- `check-refs.ts`：产出 `ErrorObject[]`，不打印
- 入口：合并两类错误，一次渲染

这样你刚才那个 `Container` 不存在，就从 `console.error` 的裸字符串变成**带路径带行号带上下文**的标准错误，跟 ajv 报的错长得一模一样。
