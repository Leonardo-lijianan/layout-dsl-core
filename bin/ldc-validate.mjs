#!/usr/bin/env node
import { validateLdcProjectFile } from 'layout-dsl-core';

const projectPath = process.argv[2];

if (!projectPath) {
  console.error('Usage: ldc-validate <project.ldc.yaml>');
  process.exitCode = 1;
} else {
  await validate(projectPath);
}

async function validate(projectPath) {
  try {
    const result = await validateLdcProjectFile(projectPath);
    for (const issue of result.issues) {
      const location = issue.source
        ? `${issue.source.file}:${issue.source.line ?? '?'}:${issue.source.column ?? '?'}`
        : '';
      console.error(
        `[${issue.severity}] ${issue.code} ${location} ${issue.pointer ?? '/'}: ${issue.message}`,
      );
    }
    if (result.issues.some((issue) => issue.severity === 'error')) process.exitCode = 1;
    else console.log(`LDC project is valid (${result.componentCount} components loaded).`);
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  }
}
