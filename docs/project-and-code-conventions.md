# LDC 项目与编码约定

本文只说明 `layout-dsl-core` 的职责边界、目录和领域资源约定。LDC 依赖
`any-dsl-core` 的公开 API；通用 `*.adc.yaml` 格式由 `any-dsl-core` 自己的文档定义。
这里不使用跨项目相对链接，避免两个 package 拆成独立项目后链接失效。

## 1. 职责与依赖

- `layout-dsl-core` 定义布局 DSL 的项目、组件和目录语义。
- ADC 负责通用 spec 加载、类型结构和约束校验；LDC 通过 `any-dsl-core` 的公开 API 调用
  这些能力，再实施布局领域校验。
- 依赖只能从 LDC 指向 ADC，不能让 `any-dsl-core` 引入 LDC 语义。
- LDC 源码和 CLI 应依赖 `any-dsl-core` 的 package 入口，不引用 ADC 内部实现文件。
- 导入 LDC 库入口只使用公开 API，不应触发 CLI 或文件扫描。

## 2. package 结构

```text
layout-dsl-core/
  src/
    index.ts
    checker.ts
    loader.ts
    types/
  assets/
    schemas/
    components/builtin/
  bin/ldc-validate.mjs
  docs/
  test/
    projects/
  README.md
```

当前 LDC 的 loader 和 checker 各由单个模块组成，因此文件保持平铺。只有当同职责模块
形成内聚分组时才新增目录；不要为了追求解耦而创建空目录或多层包装。

`index.ts` 是 LDC 的公开入口，只导出有意支持的 API。项目读取和组件目录加载留在 loader，
项目组合及领域规则留在 checker；跨 package 调用通过 `any-dsl-core` 公共入口。

## 3. 领域资源

- LDC spec、CDS component spec、ADC 配置和内置组件定义放在 `assets/`。
- 项目级规则放在 LDC checker；不要把组件命名、布局组合或其他 LDC 语义添加进 ADC schema
  或 `any-dsl-core` runtime。
- 示例项目放在 `test/projects/`，是测试夹具，不作为公共 npm 资源发布；应始终符合当前 LDC
  与 component schema。
- LDC 专属 API 和类型从 `src/index.ts` 导出；实现私有的类型留在使用它的模块中。

### Component props 类型

在 `cds:component-defs` 中，`componentDef.propsType` 指向 ADC `TypeNode`，不是 JSON Schema。
`polymorphic` 约束据此取得组件的 props 类型，并使用该 spec 的 `types` 表继续递归校验；
这属于 LDC 对通用 ADC 能力的使用方式，不应反向写进 ADC 核心规范。

## 4. 资源路径与验证命令

- package 自带的配置、spec 和组件目录应相对 `layout-dsl-core` 安装位置定位，不依赖调用方
  的工作目录。
- 用户项目文件以及显式传入的相对路径按 `rootDir` 解析；`rootDir` 默认是当前工作目录。
- 先构建 `any-dsl-core`，再在本 package 目录构建 LDC；依赖尚未发布时，用
  `npm install --no-save ../any-dsl-core` 将同仓库的包链接到 `node_modules`：

```sh
npm install --no-save ../any-dsl-core
npm run build
npm test
npm run validate:ldc -- test/projects/example.ldc.yaml
```

每个项目自带 `.github/workflows/ci.yml`，在 push 和 pull request 时安装本项目依赖，并运行
格式/lint 检查、构建及测试。
