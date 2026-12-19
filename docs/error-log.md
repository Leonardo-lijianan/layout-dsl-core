```log
Windows PowerShell
Copyright (C) Microsoft Corporation. All rights reserved.

加载个人及系统配置文件用了 3957 毫秒。
(base) (base) PS F:\Code\nodejsProgram\layout-dsl-core> npm run bs

> layout-dsl-core@1.0.0 bs
> npm run build && npm run start


> layout-dsl-core@1.0.0 build
> npm run gen:types && tsc


> layout-dsl-core@1.0.0 gen:types
> node scripts/adc/gen-types.mjs && node scripts/ldc/gen-types.mjs

[OK] adc类型生成完成 -> src/adc/types/generated.ts
[OK] ldc类型生成完成 -> src/ldc/types/generated.ts
src/ldc/checker.ts:10:24 - error TS2305: Module '"./types/generated.js"' has no exported member 'LdcProject'.

10 import type { LdcNode, LdcProject } from './types/generated.js';
                          ~~~~~~~~~~

src/ldc/checker.ts:80:30 - error TS7006: Parameter 'n' implicitly has an 'any' type.

80   project.overlays?.forEach((n, i) => visit(n, `/overlays/${i}`));
                                ~

src/ldc/checker.ts:80:33 - error TS7006: Parameter 'i' implicitly has an 'any' type.

80   project.overlays?.forEach((n, i) => visit(n, `/overlays/${i}`));
                                   ~

src/ldc/loader.ts:3:33 - error TS2305: Module '"./types/generated.js"' has no exported member 'LdcProject'.

3 import type { LdcComponentDefs, LdcProject } from './types/generated.js';
                                  ~~~~~~~~~~

src/ldc/types/loader.ts:1:33 - error TS2305: Module '"./generated.js"' has no exported member 'LdcProject'.

1 import type { LdcComponentDefs, LdcProject } from './generated.js';
                                  ~~~~~~~~~~


Found 5 errors in 3 files.

Errors  Files
     3  src/ldc/checker.ts:10
     1  src/ldc/loader.ts:3
     1  src/ldc/types/loader.ts:1

(base) (base) PS F:\Code\nodejsProgram\layout-dsl-core> npm run bs

> layout-dsl-core@1.0.0 bs
> npm run build && npm run start


> layout-dsl-core@1.0.0 build
> npm run gen:types && tsc


> layout-dsl-core@1.0.0 gen:types
> node scripts/adc/gen-types.mjs && node scripts/ldc/gen-types.mjs

[OK] adc类型生成完成 -> src/adc/types/generated.ts
[OK] ldc类型生成完成 -> src/ldc/types/generated.ts

> layout-dsl-core@1.0.0 start
> node dist/ldc/index.js

node:internal/fs/promises:640
  return new FileHandle(await PromisePrototypeThen(
                        ^

Error: ENOENT: no such file or directory, open 'F:\Code\nodejsProgram\layout-dsl-core\assets\ldc\schemas\ldc.schema.yaml'
    at async open (node:internal/fs/promises:640:25)
    at async readFile (node:internal/fs/promises:1290:14)
    at async loadYamlFile (file:///F:/Code/nodejsProgram/layout-dsl-core/dist/adc/loader.js:12:20)
    at async file:///F:/Code/nodejsProgram/layout-dsl-core/dist/ldc/checker.js:15:25 {
  errno: -4058,
  code: 'ENOENT',
  syscall: 'open',
  path: 'F:\\Code\\nodejsProgram\\layout-dsl-core\\assets\\ldc\\schemas\\ldc.schema.yaml'
}

Node.js v24.18.0
(base) (base) PS F:\Code\nodejsProgram\layout-dsl-core>
(base) (base) PS F:\Code\nodejsProgram\layout-dsl-core> npm run bs

> layout-dsl-core@1.0.0 bs
> npm run build && npm run start


> layout-dsl-core@1.0.0 build
> npm run gen:types && tsc


> layout-dsl-core@1.0.0 gen:types
> node scripts/adc/gen-types.mjs && node scripts/ldc/gen-types.mjs

[OK] adc类型生成完成 -> src/adc/types/generated.ts
[OK] ldc类型生成完成 -> src/ldc/types/generated.ts

> layout-dsl-core@1.0.0 start
> node dist/ldc/index.js

校验 assets\ldc\components\builtin\composite.yaml:
validateCompsDef校验通过
type: FilterBar
type: Table
type: Modal
type: Descriptions
type: Steps
type: Tree
type: Button
type: Tag
type: Avatar
type: Badge
type: Alert
type: Progress
type: Image
type: Statistic
type: Typography
校验 assets\ldc\components\builtin\form.yaml:
validateCompsDef校验通过
type: Form
type: Input
type: InputNumber
type: TextArea
type: Select
type: Radio
type: Checkbox
type: DatePicker
type: Switch
type: Slider
type: Rate
type: Upload
校验 assets\ldc\components\builtin\layout.yaml:
validateCompsDef校验通过
type: Grid
type: Card
type: Row
type: Col
type: Space
type: Divider
type: Tabs
(base) (base) PS F:\Code\nodejsProgram\layout-dsl-core>
(base) (base) PS F:\Code\nodejsProgram\layout-dsl-core> npm run bs

> layout-dsl-core@1.0.0 bs
> npm run build && npm run start


> layout-dsl-core@1.0.0 build
> npm run gen:types && tsc


> layout-dsl-core@1.0.0 gen:types
> node scripts/adc/gen-types.mjs && node scripts/ldc/gen-types.mjs

[OK] adc类型生成完成 -> src/adc/types/generated.ts
[OK] ldc类型生成完成 -> src/ldc/types/generated.ts

> layout-dsl-core@1.0.0 start
> node dist/ldc/index.js

校验 assets\ldc\components\builtin\composite.yaml:
validateCompsDef校验通过
type: FilterBar
type: Table
type: Modal
type: Descriptions
type: Steps
type: Tree
type: Button
type: Tag
type: Avatar
type: Badge
type: Alert
type: Progress
type: Image
type: Statistic
type: Typography
校验 assets\ldc\components\builtin\form.yaml:
validateCompsDef校验通过
type: Form
type: Input
type: InputNumber
type: TextArea
type: Select
type: Radio
type: Checkbox
type: DatePicker
type: Switch
type: Slider
type: Rate
type: Upload
校验 assets\ldc\components\builtin\layout.yaml:
validateCompsDef校验通过
type: Grid
type: Card
type: Row
type: Col
type: Space
type: Divider
type: Tabs
(base) (base) PS F:\Code\nodejsProgram\layout-dsl-core> npm run bs

> layout-dsl-core@1.0.0 bs
> npm run build && npm run start


> layout-dsl-core@1.0.0 build
> npm run gen:types && tsc


> layout-dsl-core@1.0.0 gen:types
> node scripts/adc/gen-types.mjs && node scripts/ldc/gen-types.mjs

[OK] adc类型生成完成 -> src/adc/types/generated.ts
[OK] ldc类型生成完成 -> src/ldc/types/generated.ts

> layout-dsl-core@1.0.0 start
> node dist/ldc/index.js

校验 assets\ldc\components\builtin\composite.yaml:
validateCompsDef校验通过
type: FilterBar
type: Table
type: Modal
type: Descriptions
type: Steps
type: Tree
type: Button
type: Tag
type: Avatar
type: Badge
type: Alert
type: Progress
type: Image
type: Statistic
type: Typography
校验 assets\ldc\components\builtin\form.yaml:
validateCompsDef校验通过
type: Form
type: Input
type: InputNumber
type: TextArea
type: Select
type: Radio
type: Checkbox
type: DatePicker
type: Switch
type: Slider
type: Rate
type: Upload
校验 assets\ldc\components\builtin\layout.yaml:
validateCompsDef校验通过
type: Grid
type: Card
type: Row
type: Col
type: Space
type: Divider
type: Tabs
  [X] must NOT have additional properties -> 多余属性: "props6"
  路径: /layout/children/0/props6
  行号: 第88行
  上下文:
  86:     - id: bar
  87:       type: FilterBar
> 88:       props6:
  89:         fields:
  90:           - { name: kw, label: 关键字, widget: input }

(base) (base) PS F:\Code\nodejsProgram\layout-dsl-core> npm run bs

> layout-dsl-core@1.0.0 bs
> npm run build && npm run start


> layout-dsl-core@1.0.0 build
> npm run gen:types && tsc


> layout-dsl-core@1.0.0 gen:types
> node scripts/adc/gen-types.mjs && node scripts/ldc/gen-types.mjs

[OK] adc类型生成完成 -> src/adc/types/generated.ts
[OK] ldc类型生成完成 -> src/ldc/types/generated.ts

> layout-dsl-core@1.0.0 start
> node dist/ldc/index.js

校验 assets\ldc\components\builtin\composite.yaml:
validateCompsDef校验通过
type: FilterBar
type: Table
type: Modal
type: Descriptions
type: Steps
type: Tree
type: Button
type: Tag
type: Avatar
type: Badge
type: Alert
type: Progress
type: Image
type: Statistic
type: Typography
校验 assets\ldc\components\builtin\form.yaml:
validateCompsDef校验通过
type: Form
type: Input
type: InputNumber
type: TextArea
type: Select
type: Radio
type: Checkbox
type: DatePicker
type: Switch
type: Slider
type: Rate
type: Upload
校验 assets\ldc\components\builtin\layout.yaml:
validateCompsDef校验通过
type: Grid
type: Card
type: Row
type: Col
type: Space
type: Divider
type: Tabs
validateLdc校验通过
  [X] component类型 FilterBar 不存在 → {"type":"FilterBar"}
  路径: /layout/children/0
  行号: 第86行
  上下文:
  84:     {}
  85:   children:
> 86:     - id: bar
  87:       type: FilterBar
  88:       props:


  [X] component类型 Table 不存在 → {"type":"Table"}
  路径: /layout/children/1
  行号: 第98行
  上下文:
  96:           - label: 查询
  97:             action: { type: call, api: api.user.search }
> 98:     - id: tb
  99:       type: Table
  100:       props:


  [X] component类型 Container 不存在 → {"type":"Container"}
  路径: /layout/children/2
  行号: 第117行
  上下文:
  115:       visible: true             # 可选 boolean
  116:     # slots 示例（ldcNode 可选字段）
> 117:     - id: extra
  118:       type: Container
  119:       slots:


  [X] component类型 Text 不存在 → {"type":"Text"}
  路径: /layout/children/2/slots/footer/0
  行号: 第121行
  上下文:
  119:       slots:
  120:         footer:
> 121:           - id: tip
  122:             type: Text
  123:             props: { content: '共 {{total}} 条' }


  [X] component类型 Modal 不存在 → {"type":"Modal"}
  路径: /overlays/0
  行号: 第129行
  上下文:
  127: # 可选；不挂文档流，按 id 引用。每项就是 ldcNode
  128: overlays:
> 129:   - id: userDetail              # openModal.to 指向此 id
  130:     type: Modal
  131:     props:


  [X] component类型 Descriptions 不存在 → {"type":"Descriptions"}
  路径: /overlays/0/children/0
  行号: 第137行
  上下文:
  135:       maskClosable: false
  136:     children:
> 137:       - id: d-main
  138:         type: Descriptions
  139:         props:


  [X] component类型 Modal 不存在 → {"type":"Modal"}
  路径: /overlays/1
  行号: 第146行
  上下文:
  144:             - { key: status, label: 状态, dict: orderStatus }
  145:
> 146:   - id: userForm
  147:     type: Modal
  148:     props: { title: 编辑用户, width: 520 }


  [X] component类型 Form 不存在 → {"type":"Form"}
  路径: /overlays/1/children/0
  行号: 第150行
  上下文:
  148:     props: { title: 编辑用户, width: 520 }
  149:     children:
> 150:       - id: f-main
  151:         type: Form
  152:         props:


  [X] component类型 Drawer 不存在 → {"type":"Drawer"}
  路径: /overlays/2
  行号: 第160行
  上下文:
  158:             - { name: gender, label: 性别, widget: radio, dict: gender }
  159:
> 160:   - id: filterDrawer
  161:     type: Drawer
  162:     props: { title: 高级筛选, width: 360, placement: right }


  [X] component类型 Form 不存在 → {"type":"Form"}
  路径: /overlays/2/children/0
  行号: 第164行
  上下文:
  162:     props: { title: 高级筛选, width: 360, placement: right }
  163:     children:
> 164:       - id: df
  165:         type: Form
  166:         props:

(base) (base) PS F:\Code\nodejsProgram\layout-dsl-core>
```
