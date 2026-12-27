# any-dsl-core

`any-dsl-core` is the generic schema-driven validation core used by DSL packages. It loads
ADC specs, resolves their imports, and validates documents against the declared types and
constraints. It does not contain domain-specific rules.

## Install

```sh
npm install any-dsl-core
```

## Use

```js
import { createAdcRuntime } from 'any-dsl-core';

const runtime = await createAdcRuntime({ rootDir: process.cwd() });
const result = await runtime.loadSpecs('./specs/example.adc.yaml');

for (const issue of result.issues) {
  console.error(`${issue.code}: ${issue.message}`);
}
```

`rootDir` is the project directory used to discover `adc.config.yaml` and resolve project-owned
paths. ADC's bundled meta-schemas and core spec are resolved from the installed package.

See [ADC Spec format](./docs/adc-spec-format.md) for the `*.adc.yaml` contract.
The package structure and coding conventions are in
[project-and-code-conventions.md](./docs/project-and-code-conventions.md).

## Workspace commands

Run these commands from the repository root:

```sh
npm run build --workspace=any-dsl-core
npm run validate:adc -- assets/adc/schemas/core.adc.yaml
```
