# layout-dsl-core

`layout-dsl-core` validates layout DSL project files and their component catalogs. It builds on
`any-dsl-core` and keeps layout-specific schemas, built-in component definitions, and checks in
this package.

## Install

```sh
npm install layout-dsl-core
```

## Use

```js
import { validateLdcProjectFile } from 'layout-dsl-core';

const result = await validateLdcProjectFile('./layout.ldc.yaml', {
  rootDir: process.cwd(),
});

for (const issue of result.issues) {
  console.error(`${issue.code}: ${issue.message}`);
}
```

The package supplies its default ADC config, LDC spec, and built-in component catalogs.
`rootDir` controls how the project file and explicitly provided paths are resolved; it defaults
to the current working directory. The result includes validation `issues` and the number of
loaded component definitions.

LDC-specific structure and domain conventions are in
[project-and-code-conventions.md](./docs/project-and-code-conventions.md). The generic ADC spec
format is documented by the `any-dsl-core` dependency.

## Workspace commands

Run these commands from the repository root:

```sh
npm run build --workspace=layout-dsl-core
npm run validate:ldc -- projects/example.ldc.yaml
```

## Commit messages and CI

Use [Conventional Commits](https://www.conventionalcommits.org/), for example:
`refactor(workspace): split ADC and LDC into npm workspaces`.

Run `npm run hooks:install` once to enable the local commitlint check. GitHub Actions also validates
commit subjects and runs `npm run check` and `npm test` for pushes and pull requests.
