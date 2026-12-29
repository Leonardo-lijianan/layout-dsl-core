import assert from 'node:assert/strict';
import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { validateLdcProjectSource } from '../dist/browser.js';
import { validateLdcProjectFile } from '../dist/index.js';

const assetRoot = new URL('../assets/', import.meta.url);
const projectUrl = new URL('./projects/example.ldc.yaml', import.meta.url);

async function readSource(fileName) {
  return {
    fileName,
    source: await readFile(new URL(fileName, assetRoot), 'utf8'),
  };
}

async function readRenderPackage(packageName) {
  const packageRoot = fileURLToPath(new URL(`render-packages/builtin/${packageName}/`, assetRoot));
  async function readAssets(directory) {
    const entries = await readdir(directory, { withFileTypes: true });
    const nested = await Promise.all(
      entries.map(async (entry) => {
        const path = join(directory, entry.name);
        if (entry.isDirectory()) return readAssets(path);
        if (!entry.isFile() || entry.name === 'package.crp.yaml') return [];
        return [
          {
            path: relative(packageRoot, path).replaceAll('\\', '/'),
            content: await readFile(path, 'utf8'),
          },
        ];
      }),
    );
    return nested.flat();
  }
  return {
    fileName: `builtin/${packageName}/package.crp.yaml`,
    source: await readFile(join(packageRoot, 'package.crp.yaml'), 'utf8'),
    files: await readAssets(packageRoot),
  };
}

async function getBundledInputs(projectSource) {
  return {
    project: {
      fileName: 'example.ldc.yaml',
      source: projectSource,
    },
    specs: await Promise.all([
      readFile(
        new URL(import.meta.resolve('any-dsl-core/assets/schemas/core.adc.yaml')),
        'utf8',
      ).then((source) => ({ fileName: 'core.adc.yaml', source })),
      readSource('schemas/ccl.adc.yaml'),
      readSource('schemas/crp.adc.yaml'),
      readSource('schemas/ldc.adc.yaml'),
    ]),
    componentCatalogs: await Promise.all([
      readSource('components/builtin/composite.ccl.yaml'),
      readSource('components/builtin/form.ccl.yaml'),
      readSource('components/builtin/layout.ccl.yaml'),
    ]),
    renderPackages: await Promise.all(['card', 'button', 'alert', 'tag'].map(readRenderPackage)),
  };
}

function hasIssue(result, code, pointer) {
  return result.issues.some((issue) => issue.code === code && issue.pointer === pointer);
}

test('overlay-marked components are restricted to overlay root entries', async () => {
  const projectSource = await readFile(projectUrl, 'utf8');

  const layoutModalSource = projectSource.replace(
    /(layout:\r?\n {2}id: page\r?\n {2}type: )Row/,
    '$1Modal',
  );
  const layoutResult = validateLdcProjectSource(await getBundledInputs(layoutModalSource));
  assert.ok(hasIssue(layoutResult, 'overlay-component-placement', '/layout/type'));

  const overlayRowSource = projectSource.replace(
    /(overlays:\r?\n {2}- id: [^\r\n]+\r?\n {4}type: )Modal/,
    '$1Row',
  );
  const overlayResult = validateLdcProjectSource(await getBundledInputs(overlayRowSource));
  assert.ok(hasIssue(overlayResult, 'overlay-component-required', '/overlays/0/type'));

  const nestedOverlaySource = projectSource.replace(
    /(\r?\n {4}children:\r?\n)( {6}- id: d-main)/,
    '$1      - id: nested-overlay\n        type: Modal\n        props: {}\n$2',
  );
  const nestedResult = validateLdcProjectSource(await getBundledInputs(nestedOverlaySource));
  assert.ok(hasIssue(nestedResult, 'overlay-component-placement', '/overlays/0/children/0/type'));

  const temporaryDirectory = await mkdtemp(join(tmpdir(), 'ldc-overlay-placement-'));
  try {
    const projectPath = join(temporaryDirectory, 'example.ldc.yaml');
    await writeFile(projectPath, layoutModalSource, 'utf8');
    const nodeResult = await validateLdcProjectFile(projectPath, { rootDir: temporaryDirectory });
    assert.ok(hasIssue(nodeResult, 'overlay-component-placement', '/layout/type'));
  } finally {
    await rm(temporaryDirectory, { recursive: true, force: true });
  }
});
