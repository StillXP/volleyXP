import assert from 'node:assert/strict';
import { test } from 'node:test';
import { crestWords } from './dist/index.js';

test('a crest takes its initials from every name in a team named after its players', () => {
  assert.equal(crestWords('Novak/Bell'), 'Novak Bell');
  assert.equal(crestWords('Kim/Lopez +4'), 'Kim Lopez');
  assert.equal(crestWords('Net Gains VC'), 'Net Gains VC');
  assert.equal(crestWords('/'), '/');
});
