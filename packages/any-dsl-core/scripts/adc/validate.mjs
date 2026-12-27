import { resolve } from 'node:path';
import { createAdcRuntime } from 'any-dsl-core';

const entryPath = process.argv[2];
if (!entryPath) {
  console.error('Usage: npm run validate:adc -- <spec-file>');
  process.exit(2);
}

try {
  const runtime = await createAdcRuntime();
  const result = await runtime.loadSpecs(resolve(entryPath));
  for (const issue of result.issues) {
    const location = issue.source
      ? `${issue.source.file}:${issue.source.line ?? '?'}:${issue.source.column ?? '?'}`
      : '';
    console.error(
      `[${issue.severity}] ${issue.code} ${location} ${issue.pointer ?? '/'}: ${issue.message}`,
    );
  }
  if (result.issues.some((issue) => issue.severity === 'error')) process.exitCode = 1;
  else console.log(`Loaded ADC specs: ${[...result.specs.keys()].join(', ')}`);
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
}
