import assert from 'node:assert/strict';
import { tmpdir } from 'node:os';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { createAdcRuntime, loadedDocument, loadYamlFile } from 'any-dsl-core';
import { validateLdcProjectFile } from 'layout-dsl-core';

const exampleProjectPath = fileURLToPath(new URL('../projects/example.ldc.yaml', import.meta.url));

test('validates the example project and recursive component types', async () => {
  const result = await validateLdcProjectFile(exampleProjectPath, { rootDir: tmpdir() });

  assert.equal(result.issues.length, 0, JSON.stringify(result.issues, null, 2));
  assert.ok(result.componentCount > 0);
});

test('reports a required reference when its path is missing', async () => {
  const runtime = await createAdcRuntime({ configPath: 'assets/ldc/adc.config.yaml' });
  const loaded = await runtime.loadSpecs('assets/ldc/schemas/ldc.adc.yaml');
  const bundle = await loadYamlFile('projects/example.ldc.yaml');
  const filePath = 'projects/example.ldc.yaml';
  const document = loadedDocument('ldc:schema', bundle, filePath);
  const spec = loaded.specs.get('ldc:schema');
  assert.ok(spec);
  spec.refs = [{ path: '/missing', target: 'state', required: true }];

  const issues = runtime.validateDocuments([document], loaded, [document]);
  assert.ok(issues.some((issue) => issue.code === 'reference-required'));
});
