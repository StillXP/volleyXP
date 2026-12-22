import assert from 'node:assert/strict';
import { test } from 'node:test';
import { applyFormat, formattedTextLevel } from './dist/index.js';

const at = (text, kind, from, to = from) => applyFormat(text, from, to, kind);
const chosen = ({ text, start, end }) => text.slice(start, end);

test('bold and italics wrap the selection, leaving the spaces outside', () => {
  const bold = at('Bring two balls', 'bold', 6, 10);
  assert.equal(bold.text, 'Bring **two** balls');
  assert.equal(chosen(bold), 'two');
  assert.equal(at('Bring two balls', 'italic', 6, 9).text, 'Bring _two_ balls');
});

test('with nothing selected, they insert words to type over', () => {
  const edit = at('Bring ', 'bold', 6);
  assert.equal(edit.text, 'Bring **bold text**');
  assert.equal(chosen(edit), 'bold text');
});

test('pressing again unwraps, from inside or around the markers', () => {
  const once = at('Bring two balls', 'bold', 6, 9);
  assert.deepEqual(applyFormat(once.text, once.start, once.end, 'bold'), { text: 'Bring two balls', start: 6, end: 9 });
  assert.equal(at('Bring **two** balls', 'bold', 6, 13).text, 'Bring two balls');
});

test('headings and lists start each chosen line, and stop when every line has one', () => {
  const text = 'Parking\nLot B\nStreet';
  const list = at(text, 'list', 9, 18);
  assert.equal(list.text, 'Parking\n- Lot B\n- Street');
  assert.equal(applyFormat(list.text, list.start, list.end, 'list').text, text);
  assert.equal(at(text, 'heading', 2).text, '# Parking\nLot B\nStreet');
  assert.equal(at('- Rules', 'heading', 3).text, '# Rules');
});

test('on an empty line, they insert words to type over', () => {
  const edit = at('Rules\n', 'list', 6);
  assert.equal(edit.text, 'Rules\n- List item');
  assert.equal(chosen(edit), 'List item');
});

test('a link selects what is left to write: the address, or the words', () => {
  const words = at('See the map', 'link', 8, 11);
  assert.equal(words.text, 'See the [map](https://)');
  assert.equal(chosen(words), 'https://');
  assert.equal(chosen(at('See ', 'link', 4)), 'link text');
});

test('headings start under the section, and stop at 6', () => {
  assert.equal(formattedTextLevel(1), 3);
  assert.equal(formattedTextLevel(2, 2), 3);
  assert.equal(formattedTextLevel(6), 6);
});
