import type { ErrorObject } from 'ajv';
import type { Issue } from '../types/issue.js';
import type { LoadedYamlBundle } from '../types/loader.js';
import { getYamlPos, locateLine, messageOf, pointerOf } from './yaml-source-location.js';

function ajvErrorsToIssues(errors: ErrorObject[], bundle: LoadedYamlBundle, file: string): Issue[] {
  return errors.map((error) => {
    const pointer = pointerOf(error);
    const line = locateLine(
      bundle.doc,
      bundle.source,
      pointer,
      error.keyword === 'additionalProperties',
    );
    return {
      severity: 'error',
      code: `schema-${error.keyword}`,
      message: messageOf(error),
      pointer,
      source: {
        file,
        ...(typeof line === 'number' ? { line } : {}),
      },
    };
  });
}

function createIssue(
  code: string,
  message: string,
  pointer: string,
  source?: {
    file?: string | undefined;
    bundle?: LoadedYamlBundle | undefined;
  },
  severity: Issue['severity'] = 'error',
): Issue {
  const issueSource: Issue['source'] = source?.file ? { file: source.file } : undefined;
  if (issueSource && source?.bundle) {
    const line = locateLine(source.bundle.doc, source.bundle.source, pointer);
    if (typeof line === 'number') issueSource.line = line;
  }

  return {
    severity,
    code,
    message,
    pointer,
    ...(issueSource ? { source: issueSource } : {}),
  };
}

function yamlSyntaxIssues(bundle: LoadedYamlBundle, file: string): Issue[] {
  return bundle.doc.errors.map((error) => {
    const offset = error.pos?.[0] ?? 0;
    const position = getYamlPos(bundle.source, offset);
    return {
      severity: 'error',
      code: 'yaml-syntax',
      message: error.message,
      source: {
        file,
        line: position.line,
        column: position.column,
      },
    };
  });
}

export { ajvErrorsToIssues, createIssue, yamlSyntaxIssues };
