import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ESLint } from 'eslint';

const eslint = new ESLint();
const component = 'packages/react/src/Sample/Sample.module.css';

async function problems(css, filePath = component) {
  const [{ messages }] = await eslint.lintText(css, { filePath });
  return messages.map(({ ruleId, message }) => `${ruleId}: ${message}`);
}

const declaration = (body) => `.sample {\n  ${body}\n}\n`;

const rejected = {
  'Raw colors': ['color: #fff;', 'color: red;', 'background: rgb(0 0 0 / 50%);', 'color: oklch(0.6 0.2 300);', 'border: 1px solid color-mix(in oklch, var(--squilp-color-border-default), white);'],
  'Raw sizes': ['padding: 4px;', 'margin: 0 1rem;', 'gap: 0.5em;', 'inset: calc(var(--squilp-space-4) + 2px);', 'width: var(--squilp-size-icon-md, 24px);'],
  'Raw durations': ['transition-duration: 200ms;', 'animation: spin 1s var(--squilp-motion-easing-standard);'],
  'Raw easing': ['transition: opacity var(--squilp-motion-duration-fast) ease-in;', 'transition-timing-function: cubic-bezier(0.2, 0, 0, 1);', 'animation-timing-function: linear;'],
  'Plain z-index': ['z-index: 10;'],
  'Plain opacity': ['opacity: 0.5;'],
  'Set text with a text style': ['font-size: var(--squilp-font-size-200);', 'font: inherit;', 'line-height: 1.5;', 'font-weight: 700;', 'letter-spacing: 0;'],
  'not the type scale': ['padding: var(--squilp-line-height-300);', '--_text: var(--squilp-font-size-200);'],
  'is not a Squilp variable': ['color: var(--squilp-color-text-defualt);', 'border-radius: var(--squilp-radius-md);'],
  'do not set Squilp variables': ['--squilp-space-4: var(--squilp-space-8);'],
};

for (const [message, samples] of Object.entries(rejected)) {
  for (const sample of samples) {
    test(`rejects ${sample}`, async () => {
      const found = await problems(declaration(sample));
      assert.ok(
        found.some((problem) => problem.startsWith('squilp/css-values') && problem.includes(message)),
        `reported: ${found.join(' | ') || 'nothing'}`,
      );
    });
  }
}

const customProperties = ['--_gap: 4px;', '--_color: #fff;', '--_fade: 150ms;', '--_curve: cubic-bezier(0, 0, 1, 1);'];
for (const sample of customProperties) {
  test(`rejects a raw value in a custom property: ${sample}`, async () => {
    assert.ok((await problems(declaration(sample))).some((problem) => problem.startsWith('squilp/css-values')));
  });
}

const allowed = [
  'color: var(--squilp-color-text-default);',
  'background: var(--squilp-color-background-accent);',
  'padding: var(--squilp-space-inset-md) var(--squilp-space-4);',
  'margin: 0;',
  'width: 100%;',
  'min-height: 100dvh;',
  'inset: calc(var(--squilp-space-4) * -1);',
  'border: var(--squilp-border-width-thin) solid var(--squilp-color-border-default);',
  'transition: opacity var(--squilp-motion-duration-fast) var(--squilp-motion-easing-standard);',
  'z-index: var(--squilp-layer-modal);',
  'opacity: 0;',
  'flex: 1;',
  'grid-template-columns: repeat(var(--squilp-layout-grid-columns-compact), 1fr);',
  'rotate: 45deg;',
  'color: currentColor;',
  'background: transparent;',
  "composes: heading-md from '@squilp/tokens/text-styles.module.css';",
  '--_gap: var(--squilp-space-2);',
];

for (const sample of allowed) {
  test(`allows ${sample}`, async () => {
    assert.deepEqual(await problems(declaration(sample)), []);
  });
}

test('queries take the value of a breakpoint or size class token', async () => {
  const query = (prelude) => `@media ${prelude} {\n  .sample {\n    flex: 1;\n  }\n}\n`;
  assert.deepEqual(await problems(query('(min-width: 48rem)')), []);
  assert.deepEqual(await problems(`@container (min-width: 40rem) {\n  .sample {\n    flex: 1;\n  }\n}\n`), []);
  assert.deepEqual(await problems(query('(prefers-reduced-motion: reduce)')), []);
  assert.match((await problems(query('(min-width: 900px)'))).join(), /breakpoint or size class/);
});

test('an exception needs a reason (0033)', async () => {
  const exception = (comment) => `.sample {\n  ${comment}\n  padding: 4px;\n}\n`;
  const withoutReason = await problems(exception('/* eslint-disable-next-line squilp/css-values */'));
  assert.ok(withoutReason.some((problem) => problem.startsWith('@eslint-community/eslint-comments/require-description')));
  assert.deepEqual(await problems(exception('/* eslint-disable-next-line squilp/css-values -- a sample */')), []);
});

test('the check covers component CSS Modules only', async () => {
  const found = await problems(declaration('padding: 4px;'), 'apps/docs/src/styles/sample.module.css');
  assert.deepEqual(found.filter((problem) => problem.startsWith('squilp/')), []);
});
