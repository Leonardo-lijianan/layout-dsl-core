# any-dsl-core 项目与编码规范

本文规定 `any-dsl-core` 自身的职责边界、模块组织、命名和 TypeScript 编码约定。ADC schema
的字段、命名与校验语义以 [ADC Spec 格式](./adc-spec-format.md) 为准。本文不定义任何
具体 DSL 的业务语义。

## 1. 项目职责边界

- `any-dsl-core` 提供通用 spec 加载、类型结构校验及约束能力，不实现具体 DSL 的业务规则。
- CLI 是调用库 API 的适配层，放在本 package 的 `scripts/`；导入库模块不得自动执行 CLI。
- `assets/adc/` 保存 ADC meta-schema 和 core spec；生成文件必须有明确的源文件和生成命令。
- 本 package 位于 `packages/any-dsl-core/`，并通过 `index.ts` 暴露有意支持的公共 API。
- 使用说明和 `*.adc.yaml` 格式分别见本 package 的 `README.md` 与 `docs/adc-spec-format.md`。

依赖方向：

```text
any-dsl-core/scripts CLI ──> any-dsl-core public API

ADC runtime ──> spec loader ──> YAML file loader
      │              └───────> spec-reference validator
      └──> document validator ──> type-node validator
                    │                     ▲
                    └──> constraint validator
                                  │
                                  └─────────┘
validators ──> diagnostics / types
```

约束：

1. ADC 只依赖通用基础设施，不依赖任何具体 DSL 的规则或实现。
2. 外部集成通过 `index.ts` 明确导出的 API 使用 ADC；不要依赖 package 内部文件。
3. 模块间允许单向依赖。拆分的目的是隔离不同职责和变化原因，不是追求“零 import”。
   避免循环依赖和为了少量代码复用而建立抽象层。
4. `index.ts` 作为公开入口/barrel，不放大量实现、文件扫描或进程启动逻辑。
5. 极小且稳定的类型守卫等实现细节，不必为了消除几行重复而暴露为公共 API；若抽取会
   扩大公共接口，优先保留局部实现。

## 2. 目录与模块组织

目录应表达一组内聚的模块，而不是按“所有工具”“所有错误”等宽泛名词随意归类。
新增目录前先确认它至少包含多个职责相近的模块；不要留下空目录，也不要仅为一个文件
增加多层目录。

`any-dsl-core` 的职责分组：

```text
packages/any-dsl-core/
  src/
    index.ts
    runtime.ts
    core-error.ts
    record.ts
    loader/
    checker/
    diagnostics/
    types/
  assets/adc/
  docs/adc-spec-format.md
  docs/project-and-code-conventions.md
  scripts/adc/
  README.md
```

checker、loader、diagnostics 目录分别收纳多个内聚模块。模块关系由目录表达主要职责，
由依赖图表达调用方向，不能只靠目录树猜测依赖关系。

具体判断：

- YAML 行列定位属于 diagnostics；不要因为它处理错误位置就孤立放入只有一个文件的
  `error/` 目录。
- TypeNode、spec 引用、约束等校验实现属于 checker；若采用 `checker/`，应放入实际校验
  模块，而不是保留空目录。
- `types/` 收纳多个模块共享的契约和生成类型；单个模块的私有接口、上下文类型放在使用
  它的实现文件中。
- `utils/` 不是默认归宿。工具必须足够通用、存在真实共享场景；否则放在所属领域模块旁。
- `record.ts` 是 ADC 内多个模块共用的对象类型守卫，不是通用 `utils/` 收纳点；它仍是
  package 内部实现，不属于公共 API。

## 3. 命名规范

### 3.1 名称质量

名称必须同时满足：

1. **不歧义**：读者能区分它表示的数据、职责还是动作。
2. **常见易懂**：优先使用团队熟悉的领域词和工程词，避免生僻词、自造词和未解释缩写。
3. **不泛化**：避免 `common`、`meta`、`helper`、`manager`、`utils` 等无法说明职责的
   名称；需要限定对象时写清对象。
4. **一致**：同一职责使用同一个术语和后缀，不混用 `checker`、`validator`、`verify`
   表达同一概念。
5. **简洁但不省略必要上下文**：所在目录已经表达的内容不必重复写入文件名；文件离开
   目录语境后若无法理解，则名称需要更具体。
6. **描述当前职责**：不按偶然实现方式命名，也不为尚不存在的未来功能预留名称。
7. **与导出内容一致**：文件名应对应其主要职责或主要导出，不要一个文件承担多个无关
   概念。

### 3.2 代码标识符

- 文件与目录：`kebab-case`，例如 `spec-loader.ts`。
- 类型、接口、类：`PascalCase`，例如 `ValidationDocument`。
- 函数、变量、属性：`camelCase`，例如 `validateDocuments`。
- 真正的模块级常量：`UPPER_SNAKE_CASE`；普通局部变量即使不可变也用 `camelCase`。
- 不给接口添加 `I` 前缀，不给泛型参数添加 `T` 前缀；泛型名称应体现语义。
- 单个对象用单数名词，集合用复数名词；避免用缩写掩盖类型或数量。

### 3.3 类型的放置与选择

- 公共 API 类型和多个模块共享的模型放在 `types/`。
- 私有的实现上下文、局部联合类型留在使用它的模块内。
- 对象形状优先使用 `interface`；联合、交叉、别名和需要组合的类型使用 `type`。
  不为统一关键字而把所有声明强行改成同一种形式。
- 生成类型只由对应 schema 和生成脚本维护；禁止手工修改生成产物。

## 4. TypeScript 与模块约定

- 使用原生 ESM 和 `NodeNext`；相对导入的源文件说明符使用 `.js` 后缀。
- 使用具名导出；公共入口只导出有意支持的 API。内部实现不因“方便”自动变成公共 API。
- 仅类型导入使用 `import type`，遵循 `verbatimModuleSyntax`。
- 保持 `strict`、`noUncheckedIndexedAccess` 和 `exactOptionalPropertyTypes` 检查通过；
  优先使用明确类型和类型守卫，不用宽泛类型断言绕过检查。
- 错误必须显式传播或转成结构化 `Issue`；不要宽泛捕获后静默忽略、返回成功形状或伪造
  默认结果。
- 注释说明原因、约束或非显然行为；不要复述代码本身。默认使用 ASCII，只有业务内容或
  现有文档惯例需要时才使用其他字符。

## 5. 格式、检查与测试

Biome 是格式和 lint 的唯一自动化入口，配置见 `biome.json`：

- 单引号、分号、2 空格缩进、尾随逗号，行宽 100。
- 使用 recommended lint 规则；不要为通过检查而无理由关闭规则。
- 日常检查：仓库根目录运行 `npm run check`。
- 自动修正格式和可安全修复的问题：`npm run check:fix`。
- 构建和类型检查：仓库根目录运行 `npm run build --workspace=any-dsl-core`。
- 测试使用 Node.js 内置 `node:test`；测试应覆盖外部可观察行为和边界条件。

测试优先验证外部可观察行为和边界条件；校验器、loader、runtime 的行为变化应增加少量
针对性回归用例。文档纯文本变更不要求运行测试。

## 6. Schema 与生成文件

- ADC 的 JSON Schema 是 ADC 类型生成的源；通过仓库根目录 `npm run gen:types` 更新生成类型，
  不手工编辑 `packages/any-dsl-core/src/types/generated.ts`。
- ADC core spec 由仓库根目录 `npm run gen:core` 生成；修改转换器或源 schema 后，检查生成
  警告并验证生成结果。
- ADC 只定义通用 schema 及校验语义；具体 DSL 的业务规则由相应领域项目维护，不应倒灌进
  `any-dsl-core`。
- 示例数据应符合当前 schema 契约；契约变更时同步更新示例和相关文档。
