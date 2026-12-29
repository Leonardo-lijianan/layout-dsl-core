// biome-ignore-all lint/suspicious/noTemplateCurlyInString: the tests contain literal CRP template syntax.

import assert from 'node:assert/strict';
import test from 'node:test';
import { parseYamlSource } from 'any-dsl-core/browser';
import {
  evaluateConditionExpression,
  isSafeRuntimeUrl,
  isTruthy,
  parseConditionTemplate,
  parseLoopExpression,
  parseTemplateParts,
  validateRenderPackageRelations,
} from 'layout-dsl-core/render-package/browser';

const demoComponent = {
  type: 'Demo',
  version: 1,
  capabilities: {
    container: true,
    slots: ['footer'],
  },
  propsType: {
    type: 'object',
    fields: {
      title: { type: 'string' },
      show: { type: 'boolean' },
      size: { type: 'enum', enum: ['small', 'large'] },
      style: { type: 'object' },
      count: { type: 'number' },
      items: {
        type: 'array',
        of: {
          type: 'object',
          fields: {
            label: { type: 'string' },
            key: { type: 'string' },
          },
        },
      },
      rows: { type: 'array', of: { type: 'dynamic' } },
      columns: {
        type: 'array',
        of: {
          type: 'object',
          fields: {
            key: { type: 'string', required: true },
          },
        },
      },
    },
  },
};

const demoProps = ['title', 'show', 'size', 'style', 'count', 'items', 'rows', 'columns'];

function validateDemo(template, options = {}) {
  const component = options.component ?? demoComponent;
  const manifest = [
    'crp_version: "0.2.0"',
    'id: "test:demo"',
    'version: "1.0.0"',
    'component: { type: Demo, version: 1 }',
    'bindings:',
    `  props: [${demoProps.join(', ')}]`,
    '  slots: [footer]',
    'defaultVariant: default',
    'variants:',
    '  default:',
    '    label: Default',
    '    template: templates/default.html',
    '    styles: [styles/default.css]',
    '',
  ].join('\n');
  const source = {
    fileName: 'test-demo/package.crp.yaml',
    source: manifest,
    files: [
      { path: 'templates/default.html', content: template },
      { path: 'styles/default.css', content: '.demo { color: inherit; }' },
    ],
  };
  return validateRenderPackageRelations(
    {},
    'project.ldc.yaml',
    [component],
    [{ source, bundle: parseYamlSource(manifest) }],
    {},
  );
}

function messages(issues) {
  return issues.map((issue) => issue.message).join('\n');
}

test('parses interpolation and $$ escaping but rejects operators inside ${}', () => {
  const parts = parseTemplateParts('Hello ${crp.title}, $$5');
  assert.equal(parts.ok, true);
  if (parts.ok) {
    assert.deepEqual(parts.value, [
      { kind: 'text', value: 'Hello ' },
      {
        kind: 'path',
        path: {
          root: 'crp',
          steps: [{ kind: 'property', name: 'title' }],
        },
      },
      { kind: 'text', value: ', $5' },
    ]);
  }
  assert.equal(parseTemplateParts('${crp.count > 3}').ok, false);
  assert.equal(parseTemplateParts('$5').ok, false);
});

test('parses loop aliases and rejects reserved aliases', () => {
  const direct = parseLoopExpression('${crp.items}');
  assert.equal(direct.ok, true);
  if (direct.ok) {
    assert.equal(direct.value.path.root, 'crp');
    assert.equal(direct.value.alias, undefined);
  }

  const aliased = parseLoopExpression('${crp.items} as row');
  assert.equal(aliased.ok, true);
  if (aliased.ok) assert.equal(aliased.value.alias, 'row');

  assert.equal(parseLoopExpression('${crp.items} as crp').ok, false);
  assert.equal(parseLoopExpression('${crp.items} as index').ok, false);
});

test('parses and evaluates the condition expression subset', () => {
  const parsed = parseConditionTemplate('${crp.count} > 3 && ${crp.show}');
  assert.equal(parsed.ok, true);
  const values = { count: 5, show: true };
  if (parsed.ok) {
    assert.equal(
      evaluateConditionExpression(parsed.value, (root) => (root === 'crp' ? values : undefined)),
      true,
    );
  }

  const literal = parseConditionTemplate('"ready" != "done" || false');
  assert.equal(literal.ok, true);
  if (literal.ok) {
    assert.equal(
      evaluateConditionExpression(literal.value, () => undefined),
      true,
    );
  }

  assert.equal(parseConditionTemplate('${crp.count > 3}').ok, false);
  assert.equal(parseConditionTemplate('${crp.count').ok, false);

  assert.equal(isTruthy(''), false);
  assert.equal(isTruthy([]), false);
  assert.equal(isTruthy(0), false);
  assert.equal(isTruthy({}), true);
  assert.equal(isTruthy('x'), true);
});

test('checks runtime URL schemes', () => {
  assert.equal(isSafeRuntimeUrl('https://example.test/a.png'), true);
  assert.equal(isSafeRuntimeUrl('assets/a.png'), true);
  assert.equal(isSafeRuntimeUrl('#top'), true);
  assert.equal(isSafeRuntimeUrl('javascript:alert(1)'), false);
  assert.equal(isSafeRuntimeUrl('data:text/html,x'), false);
  assert.equal(isSafeRuntimeUrl('//evil.test/x.png'), false);
});

test('validates the full new template syntax', () => {
  const issues = validateDemo(`
    <article class="demo \${crp.show} \${crp.size}" style="\${crp.style}" data-label="$$ \${crp.title}">
      <header>\${crp.title}</header>
      <template crp-each="\${crp.items}">
        <span>\${item.label} \${index}</span>
      </template>
      <template crp-each="\${crp.rows}">
        <div>
          <template crp-each="\${crp.columns} as column">
            <span>\${item[column.key]}</span>
          </template>
        </div>
      </template>
      <div crp-if="\${crp.show} && \${crp.count} > 3">ready</div>
      <div crp-else-if="\${crp.count} > 0">waiting</div>
      <div crp-else>empty</div>
      <slot></slot>
      <slot name="footer"></slot>
    </article>
  `);

  assert.deepEqual(issues, []);
});

test('rejects undeclared props, loop errors, and bad condition chains', () => {
  assert.match(
    messages(validateDemo('<span>${crp.missing}</span>')),
    /Template binds undeclared prop "missing"/,
  );
  assert.match(
    messages(validateDemo('<template crp-each="${crp.title}"><span>${item}</span></template>')),
    /must be an array/,
  );
  assert.match(
    messages(
      validateDemo('<template crp-each="${crp.items}"><span>${item.missing}</span></template>'),
    ),
    /unknown field "missing"/,
  );
  assert.match(
    messages(validateDemo('<div crp-else>empty</div>')),
    /must follow a crp-if or crp-else-if/,
  );
  assert.match(
    messages(validateDemo('<div crp-if="3 < ${crp.show}">x</div>')),
    /ordering operator on incompatible types/,
  );
  assert.match(
    messages(validateDemo('<div crp-if="${crp.count > 3}">x</div>')),
    /Template condition .* is invalid/,
  );
});

test('rejects bad style bindings and invalid slots', () => {
  assert.match(
    messages(validateDemo('<div style="color: ${crp.title}"></div>')),
    /Template style must be the single interpolation/,
  );
  assert.match(
    messages(validateDemo('<slot name="missing"></slot>')),
    /Template binds undeclared slot "missing"/,
  );
  assert.match(
    messages(
      validateDemo('<slot></slot>', {
        component: {
          ...demoComponent,
          capabilities: { ...demoComponent.capabilities, container: false },
        },
      }),
    ),
    /is not a container/,
  );
});
