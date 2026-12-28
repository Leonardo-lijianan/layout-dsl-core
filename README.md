# layout-dsl-core

`layout-dsl-core` validates layout DSL project files and their component catalogs. It builds on
`any-dsl-core` and keeps layout-specific schemas, built-in component definitions, and checks in
this package. The package also exposes the Component Catalog (CCL) and Component Render Package
(CRP) modules through their own subpath entries.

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

The package supplies its default ADC config, LDC spec, CCL spec, and built-in component catalogs.
`rootDir` controls how the project file and explicitly provided paths are resolved; it defaults
to the current working directory. The result includes validation `issues` and the number of
loaded component definitions.

## Module entries

- `layout-dsl-core` / `layout-dsl-core/browser`: LDC project validation.
- `layout-dsl-core/ccl` / `layout-dsl-core/ccl/browser`: Component Catalog spec id,
  component-catalog loading (Node), duplicate component checks, and component catalog source types.
- `layout-dsl-core/render-package` / `layout-dsl-core/render-package/browser`: render-package
  loading (Node), render-package relation validation, and render-package types.

The Component Catalog schema `ccl.adc.yaml` imports only the ADC core schema for its `TypeNode`
references. The render-package schema depends on Component Catalog, and the LDC schema combines
Component Catalog and render-package with layout-specific project rules.

For browser callers, use the `layout-dsl-core/browser` entry with YAML sources already loaded in
memory:

```js
import { validateLdcProjectSource } from 'layout-dsl-core/browser';

const result = validateLdcProjectSource({
  project: { fileName: 'layout.ldc.yaml', source: projectYaml },
  specs: bundledAdcLdcCclCrpSpecSources,
  componentCatalogs: bundledComponentCatalogSources,
});
```

This API performs no filesystem access. The caller supplies the ADC, LDC, CCL, and CRP spec
sources, component-catalog sources, and optionally render-package sources, for example by
bundling the package YAML assets with Vite. Internally it
uses `any-dsl-core/browser` for the shared ADC parsing and validation helpers; the browser entry
adds LDC-specific validation without duplicating the generic checker or importing Node.js loaders.

## Component render packages

A component render package (CRP) provides HTML-fragment templates and CSS variants for one version
of a Component Catalog (CCL) component. Each package directory contains `package.crp.yaml`,
`templates/`, `styles/`, and optional `assets/`. The manifest is validated against `crp.adc.yaml`;
component definitions remain in CCL catalogs.

Templates bind text with `data-crp-prop="title"`, the `style` object with
`data-crp-style="style"`, boolean/enum properties to CSS classes with `data-crp-class`, and boolean
HTML attributes with `data-crp-attr`. Every referenced property must be listed in `bindings.props`.
Child content uses `data-crp-children`; named content uses `data-crp-slot="footer"`. Bound styles
are applied through a CSS-property allowlist, and component values can only create safe class names.
Boolean class bindings add `is-<prop>` or `is-not-<prop>`; enum/string values add
`<prop>--<value>`.
Bound `style` values are applied inline after the variant stylesheet, so explicit component style
properties take precedence over package defaults.
The LDC project selects one package variant per component type:

```yaml
renderers:
  Card:
    package: "builtin:card"
    version: "1.0.0"
    variant: outlined
```

`validateLdcProjectFile` loads built-in render packages automatically. Pass `renderPackageDir` in
its options to load additional package directories. Browser callers pass package source objects
through the `renderPackages` option; this keeps the browser API filesystem-free. The Layout DSL
Studio README documents importing and previewing packages in the visual workbench. The built-in
examples include Card (default/outlined), Button (default/primary/danger), Alert
(info/success/warning/error), and
Tag (neutral/blue/green) packages.

LDC-specific structure and domain conventions are in
[project-and-code-conventions.md](./docs/project-and-code-conventions.md). The generic ADC spec
format is documented by the `any-dsl-core` dependency.

## Local commands

Run these commands from this package's folder:

```sh
npm run build
npm run validate:ldc -- test/projects/example.ldc.yaml
npx adc-init-lsp .
```

`npx adc-init-lsp .` writes YAML language-server schema mappings for ADC specs and config into this
workspace's `.vscode/settings.json` and `.zed/settings.json`. From a sibling package, use
`npx adc-init-lsp ../layout-dsl-core`; from the repository root, use
`npx adc-init-lsp layout-dsl-core`. `npm run init:lsp` remains an alias for the same command.

Until `any-dsl-core` is published, link the local core before installing:

```sh
npm install --no-save ../any-dsl-core
```

## CI

This package's workflow (`.github/workflows/ci.yml`) runs `npm run check` and `npm test` for this
package on pushes and pull requests.
