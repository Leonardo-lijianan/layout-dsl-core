# LDC 项目与编码约定

本文只说明 `layout-dsl-core` 的职责边界、目录和领域资源约定。LDC 依赖
`any-dsl-core` 的公开 API；通用 `*.adc.yaml` 格式由 `any-dsl-core` 自己的文档定义。
这里不使用跨项目相对链接，避免两个 package 拆成独立项目后链接失效。

格式与兼容性文档：

- [LDC 项目文件格式](./ldc-project-format.md)
- [CCL 组件目录格式](./ccl-format.md)
- [CRP 渲染包与模板语法](./crp-template-syntax.md)
- [版本兼容性](./version-compatibility.md)

## 1. 职责与依赖

- `layout-dsl-core` 定义布局 DSL 的项目语义，并对外提供 LDC、Component Catalog（CCL）和
  Component Render Package（CRP）模块。
- ADC 负责通用 spec 加载、类型结构和约束校验；LDC 通过 `any-dsl-core` 的公开 API 调用
  这些能力，再实施布局领域校验。
- CCL 只依赖 ADC 核心 spec 的 `TypeNode`，不依赖 LDC 或 CRP；CRP 依赖 CCL；LDC 使用
  CCL 和 CRP。不能让 `any-dsl-core` 或 CCL 引入 LDC 语义。
- LDC 源码和 CLI 应依赖 `any-dsl-core` 的 package 入口，不引用 ADC 内部实现文件。
- 导入 LDC 库入口只使用公开 API，不应触发 CLI 或文件扫描。

## 2. package 结构

```text
layout-dsl-core/
  src/
    index.ts
    browser.ts
    checker.ts
    loader.ts
    ccl/
      index.ts
      browser.ts
      spec.ts
      types.ts
      loader.ts
      validator.ts
    render-package/
      index.ts
      browser.ts
      spec.ts
      types.ts
      loader.ts
      validator.ts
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

同职责的组件目录和渲染包代码分别放在 `ccl/` 和 `render-package/`；LDC 的 checker、loader
保留在 `src/` 根部。不要为了追求解耦而创建空目录或多层包装。

`index.ts` / `browser.ts` 是 LDC 的 Node/浏览器公开入口；`ccl/index.ts`、`ccl/browser.ts`、
`render-package/index.ts`、`render-package/browser.ts` 是对应的模块子入口。项目文件读取和
组件目录加载留在各自 loader，项目组合及领域规则留在 checker；跨 package 调用通过
`any-dsl-core` 公共入口。浏览器子入口不得引入 Node.js 模块。

## 3. 领域资源

- LDC spec、CCL component spec、ADC 配置和内置组件目录放在 `assets/`。
- `assets/schemas/ccl.adc.yaml` 的 spec id 是 `ccl:components`，只导入 `adc:core`；
  `assets/adc.config.yaml` 将 `ccl:components` 映射到该文件。内置目录文件使用
  `*.ccl.yaml` 后缀，组件属性中引用 CCL 本地类型，不再引用独立的 common spec。
- 项目级规则放在 LDC checker；不要把组件命名、布局组合或其他 LDC 语义添加进 ADC schema
  或 `any-dsl-core` runtime。
- 示例项目放在 `test/projects/`，是测试夹具，不作为公共 npm 资源发布；应始终符合当前 LDC
  与 CCL schema。
- CRP 模板只使用 `${...}` 插值、`crp-each`、`crp-if`/`crp-else-if`/`crp-else` 和原生
  `<slot>`；不再支持 `data-crp-*`，manifest 也不再声明 `bindings.children`。组件能否带
  `children`、可用哪些具名插槽由 CCL 的 `capabilities` 决定。
- LDC 专属 API 和类型从 `src/index.ts` 导出；实现私有的类型留在使用它的模块中。

### Component props 类型

在 `ccl:components` 中，`componentDef.propsType` 指向 ADC `TypeNode`，不是 JSON Schema。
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
