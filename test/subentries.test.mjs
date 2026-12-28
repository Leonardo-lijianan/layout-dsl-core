import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { parseYamlSource } from 'any-dsl-core/browser';
import { CCL_SPEC_ID, loadComponentCatalog, loadComponentCatalogFiles } from 'layout-dsl-core/ccl';
import { findDuplicateComponents } from 'layout-dsl-core/ccl/browser';
import { loadRenderPackageDirectory, RENDER_PACKAGE_SPEC_ID } from 'layout-dsl-core/render-package';
import { validateRenderPackageRelations } from 'layout-dsl-core/render-package/browser';

const catalogSpecUrl = new URL('../assets/schemas/ccl.adc.yaml', import.meta.url);
const builtinRenderPackagesUrl = new URL('../assets/render-packages/builtin', import.meta.url);

test('CCL spec imports only the ADC core schema', async () => {
  const bundle = parseYamlSource(await readFile(catalogSpecUrl, 'utf8'));
  assert.equal(bundle.value?.id, CCL_SPEC_ID);
  assert.deepEqual(bundle.value?.imports, ['adc:core']);
  assert.ok(bundle.value.types?.Style);
  assert.ok(bundle.value.types?.ActionRef);
});

test('exposes the CCL and render-package subpath entries', () => {
  assert.equal(typeof loadComponentCatalogFiles, 'function');
  assert.equal(typeof loadComponentCatalog, 'function');
  assert.equal(typeof findDuplicateComponents, 'function');
  assert.equal(typeof loadRenderPackageDirectory, 'function');
  assert.equal(typeof validateRenderPackageRelations, 'function');
  assert.equal(RENDER_PACKAGE_SPEC_ID, 'crp:render-package');
});

test('loads only .ccl.yaml component catalogs', async (context) => {
  const directory = await mkdtemp(join(tmpdir(), 'layout-dsl-core-ccl-'));
  context.after(() => rm(directory, { recursive: true, force: true }));
  await writeFile(
    join(directory, 'one.ccl.yaml'),
    [
      'componentDefs:',
      '  - type: Demo',
      '    version: 1',
      '    label: Demo',
      '    category: Demo',
      '    capabilities: { container: false, layout: false, atomic: false, style: false, bindable: false, slots: [], events: [] }',
      '    propsType: { type: dynamic }',
      '',
    ].join('\n'),
  );
  await writeFile(join(directory, 'ignored.cds.yaml'), 'componentDefs: []\n');
  await writeFile(join(directory, 'ignored.yaml'), 'componentDefs: []\n');

  const paths = await loadComponentCatalogFiles(directory);
  assert.deepEqual(
    paths.map((path) => path.slice(directory.length + 1)),
    ['one.ccl.yaml'],
  );
  const bundle = await loadComponentCatalog(paths[0]);
  assert.equal(bundle.value.componentDefs[0].type, 'Demo');
});

test('loads built-in render packages through the render-package entry', async () => {
  const packages = await loadRenderPackageDirectory(fileURLToPath(builtinRenderPackagesUrl));
  assert.deepEqual(
    packages.map((source) => source.fileName),
    [
      'alert/package.crp.yaml',
      'avatar/package.crp.yaml',
      'badge/package.crp.yaml',
      'button/package.crp.yaml',
      'card/package.crp.yaml',
      'checkbox/package.crp.yaml',
      'col/package.crp.yaml',
      'date-picker/package.crp.yaml',
      'descriptions/package.crp.yaml',
      'divider/package.crp.yaml',
      'drawer/package.crp.yaml',
      'filter-bar/package.crp.yaml',
      'form/package.crp.yaml',
      'grid/package.crp.yaml',
      'image/package.crp.yaml',
      'input/package.crp.yaml',
      'input-number/package.crp.yaml',
      'modal/package.crp.yaml',
      'progress/package.crp.yaml',
      'radio/package.crp.yaml',
      'rate/package.crp.yaml',
      'row/package.crp.yaml',
      'select/package.crp.yaml',
      'slider/package.crp.yaml',
      'space/package.crp.yaml',
      'statistic/package.crp.yaml',
      'steps/package.crp.yaml',
      'switch/package.crp.yaml',
      'table/package.crp.yaml',
      'tabs/package.crp.yaml',
      'tag/package.crp.yaml',
      'textarea/package.crp.yaml',
      'tree/package.crp.yaml',
      'typography/package.crp.yaml',
      'upload/package.crp.yaml',
    ],
  );
});
