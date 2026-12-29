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

test('validates the example LDC project from in-memory sources', async () => {
  const projectSource = await readFile(projectUrl, 'utf8');
  const result = validateLdcProjectSource(await getBundledInputs(projectSource));

  assert.deepEqual(result.issues, []);
  assert.ok(result.componentCount > 0);

  const nodeResult = await validateLdcProjectFile(fileURLToPath(projectUrl), { rootDir: tmpdir() });
  assert.deepEqual(
    result.issues.map(({ code, pointer }) => ({ code, pointer })),
    nodeResult.issues.map(({ code, pointer }) => ({ code, pointer })),
  );
});

test('reports schema failures and duplicate component definitions in memory', async () => {
  const projectSource = (await readFile(projectUrl, 'utf8')).replace(
    'ldc_version: "0.2.0"',
    'ldc_version: "invalid"',
  );
  const inputs = await getBundledInputs(projectSource);
  const invalidResult = validateLdcProjectSource(inputs);
  assert.ok(invalidResult.issues.some((issue) => issue.code === 'pattern-mismatch'));

  const duplicateResult = validateLdcProjectSource({
    ...inputs,
    componentCatalogs: [
      ...inputs.componentCatalogs,
      { fileName: 'duplicate.ccl.yaml', source: inputs.componentCatalogs[0].source },
    ],
  });
  assert.ok(duplicateResult.issues.some((issue) => issue.code === 'duplicate-component-type'));
});

test('reports YAML syntax errors in in-memory project sources', async () => {
  const result = validateLdcProjectSource(await getBundledInputs('layout: ['));

  assert.ok(result.issues.some((issue) => issue.code === 'yaml-syntax'));
});

test('validates renderer package compatibility and project selections', async () => {
  const inputs = await getBundledInputs(
    (await readFile(projectUrl, 'utf8')).replace('variant: outlined', 'variant: missing'),
  );
  const result = validateLdcProjectSource(inputs);

  assert.ok(result.issues.some((issue) => issue.code === 'render-package-variant-not-found'));
});

test('rejects unsafe or missing renderer assets', async () => {
  const inputs = await getBundledInputs(await readFile(projectUrl, 'utf8'));
  const unsafePackage = {
    ...inputs.renderPackages[0],
    source: inputs.renderPackages[0].source.replace('styles/outlined.css', 'styles/missing.css'),
    files: [
      {
        path: 'templates/outlined.html',
        content: '<div onclick="alert(1)" data-crp-prop="title"></div>',
      },
    ],
  };
  const result = validateLdcProjectSource({ ...inputs, renderPackages: [unsafePackage] });

  assert.ok(result.issues.some((issue) => issue.code === 'render-package-unsafe-template'));
  assert.ok(result.issues.some((issue) => issue.code === 'render-package-asset-not-found'));
});

test('rejects undeclared style and class property bindings in render templates', async () => {
  const inputs = await getBundledInputs(await readFile(projectUrl, 'utf8'));
  const cardPackageIndex = inputs.renderPackages.findIndex((item) =>
    item.fileName.startsWith('builtin/card/'),
  );
  const cardPackage = inputs.renderPackages[cardPackageIndex];
  const invalidPackage = {
    ...cardPackage,
    source: cardPackage.source.replace(
      'props: [title, bordered, shadow, hoverable, style]',
      'props: [title]',
    ),
  };
  const renderPackages = [...inputs.renderPackages];
  renderPackages[cardPackageIndex] = invalidPackage;
  const result = validateLdcProjectSource({ ...inputs, renderPackages });

  assert.ok(
    result.issues.some(
      (issue) =>
        issue.code === 'render-package-unsafe-template' &&
        issue.message.includes('undeclared prop "style"'),
    ),
  );
});

test('rejects encoded, unquoted, and resource-URL render-package attacks', async () => {
  const inputs = await getBundledInputs(await readFile(projectUrl, 'utf8'));
  const cardPackageIndex = inputs.renderPackages.findIndex((item) =>
    item.fileName.startsWith('builtin/card/'),
  );
  const cardPackage = inputs.renderPackages[cardPackageIndex];
  const template = [
    '<article data-crp-style="style" data-crp-class="bordered shadow hoverable">',
    '<img/src="x.png" onerror="alert(1)">',
    '<div/style="background:url(https://evil.test/x.png)"></div>',
    '<a href="java&#x73;cript:alert(2)">x</a>',
    '<iframe/srcdoc="<script>alert(3)</script>"></iframe>',
    '<img srcset="x.png 1x, https://evil.test/x.png 2x">',
    '</article>',
  ].join('\n');
  const stylesheet =
    '@\\69mport "https://evil.test/x.css";\n.x { background: url("https:\\2f\\2fevil.test\\2fx.png"); }';
  const maliciousPackage = {
    ...cardPackage,
    files: cardPackage.files.map((file) => {
      if (file.path.endsWith('.html')) return { ...file, content: template };
      if (file.path.endsWith('.css')) return { ...file, content: stylesheet };
      return file;
    }),
  };
  const renderPackages = [...inputs.renderPackages];
  renderPackages[cardPackageIndex] = maliciousPackage;
  const result = validateLdcProjectSource({ ...inputs, renderPackages });

  assert.ok(
    result.issues.some(
      (issue) =>
        issue.code === 'render-package-unsafe-template' &&
        issue.message.includes('forbidden executable'),
    ),
  );
  assert.ok(
    result.issues.some(
      (issue) =>
        issue.code === 'render-package-unsafe-template' &&
        issue.message.includes('inline event handlers'),
    ),
  );
  assert.ok(
    result.issues.some(
      (issue) =>
        issue.code === 'render-package-unsafe-template' &&
        issue.message.includes('javascript:alert(2)'),
    ),
  );
  assert.ok(
    result.issues.some(
      (issue) =>
        issue.code === 'render-package-unsafe-template' &&
        issue.message.includes('https://evil.test/x.png'),
    ),
  );
  assert.ok(
    result.issues.some(
      (issue) =>
        issue.code === 'render-package-unsafe-stylesheet' &&
        issue.message.includes('forbidden import'),
    ),
  );
});

test('validates project state, dict, action, and overlay references', async () => {
  const projectSource = (await readFile(projectUrl, 'utf8')).replace(
    'bind: advForm',
    'bind: missingAdvForm',
  );
  const result = validateLdcProjectSource(await getBundledInputs(projectSource));

  assert.ok(
    result.issues.some(
      (issue) => issue.code === 'reference-not-found' && issue.message.includes('missingAdvForm'),
    ),
  );
});

test('reports matching Node and browser locations for a missing reference', async () => {
  const projectSource = (await readFile(projectUrl, 'utf8')).replace(
    'bind: advForm',
    'bind: advForm666',
  );
  const browserResult = validateLdcProjectSource(await getBundledInputs(projectSource));
  const browserIssue = browserResult.issues.find(
    (issue) => issue.code === 'reference-not-found' && issue.message.includes('advForm666'),
  );
  assert.ok(browserIssue);
  assert.equal(browserIssue.source?.line, 197);
  assert.equal(browserIssue.source?.column, 17);

  const temporaryDirectory = await mkdtemp(join(tmpdir(), 'ldc-location-'));
  try {
    const projectPath = join(temporaryDirectory, 'example.ldc.yaml');
    await writeFile(projectPath, projectSource, 'utf8');
    const nodeResult = await validateLdcProjectFile(projectPath, {
      rootDir: temporaryDirectory,
    });
    const nodeIssue = nodeResult.issues.find(
      (issue) => issue.code === 'reference-not-found' && issue.message.includes('advForm666'),
    );
    assert.ok(nodeIssue);
    assert.equal(nodeIssue.source?.line, browserIssue.source?.line);
    assert.equal(nodeIssue.source?.column, browserIssue.source?.column);
  } finally {
    await rm(temporaryDirectory, { recursive: true, force: true });
  }
});

test('rejects legacy data-crp bindings in render templates', async () => {
  const inputs = await getBundledInputs(await readFile(projectUrl, 'utf8'));
  const cardPackageIndex = inputs.renderPackages.findIndex((item) =>
    item.fileName.startsWith('builtin/card/'),
  );
  const cardPackage = inputs.renderPackages[cardPackageIndex];
  const legacyPackage = {
    ...cardPackage,
    files: cardPackage.files.map((file) =>
      file.path.endsWith('.html')
        ? { ...file, content: '<article data-crp-prop="title"></article>' }
        : file,
    ),
  };
  const renderPackages = [...inputs.renderPackages];
  renderPackages[cardPackageIndex] = legacyPackage;
  const result = validateLdcProjectSource({ ...inputs, renderPackages });

  assert.ok(
    result.issues.some(
      (issue) =>
        issue.code === 'render-package-unsafe-template' &&
        issue.message.includes('unsupported legacy binding'),
    ),
  );
});
