'use client';

import { ButtonGroup, IconButton, Tabs, Text, TextArea, Tooltip } from '@squilp/react';
import {
  applyFormat,
  formatKinds,
  formatShortcuts,
  formattedTextMaxLength,
  formattedTextWords,
  type FormatKind,
  type FormattedTextFieldProps as SharedFormattedTextFieldProps,
} from '@volleyxp/core';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { FormattedText } from '../FormattedText/FormattedText.js';
import styles from './FormattedTextField.module.css';

export type FormattedTextFieldProps = SharedFormattedTextFieldProps;

// The key of each format that has a shortcut, for its tooltip.
const shortcutKeys = Object.fromEntries(Object.entries(formatShortcuts).map(([key, kind]) => [kind, key.toUpperCase()])) as Partial<Record<FormatKind, string>>;

// Markdown in Squilp's Text area, with a toolbar and a preview (0150). The
// toolbar is icons with tooltips that name them and their shortcuts (0152,
// 0153). Each
// button, and Ctrl or ⌘ with B, I and K, formats the selection through Text
// area's ref (0149), then returns focus to the field with the new text
// selected. The change goes through the browser's own editing, so Undo takes
// it back.
export function FormattedTextField({
  label,
  value,
  defaultValue = '',
  onValueChange,
  onBlur,
  description,
  error,
  rows = 6,
  maxLength = formattedTextMaxLength,
  required = false,
  disabled = false,
  headingLevel = 3,
}: FormattedTextFieldProps) {
  const [own, setOwn] = useState(defaultValue);
  const text = value ?? own;
  const setText = (next: string) => {
    if (value === undefined) setOwn(next);
    onValueChange?.(next);
  };
  const field = useRef<HTMLTextAreaElement>(null);
  // The selection to restore once a change made through state has drawn.
  const select = useRef<{ start: number; end: number } | null>(null);

  useLayoutEffect(() => {
    const node = field.current;
    if (!select.current || !node) return;
    node.setSelectionRange(select.current.start, select.current.end);
    select.current = null;
  });

  const format = (kind: FormatKind) => {
    const node = field.current;
    if (!node || disabled) return;
    const edit = applyFormat(node.value, node.selectionStart, node.selectionEnd, kind);
    if (edit.text.length > maxLength) return;
    node.focus();
    // Replace only what changed, as if typed.
    const old = node.value;
    let from = 0;
    while (from < old.length && from < edit.text.length && old[from] === edit.text[from]) from += 1;
    let back = 0;
    while (back < old.length - from && back < edit.text.length - from && old[old.length - 1 - back] === edit.text[edit.text.length - 1 - back]) back += 1;
    node.setSelectionRange(from, old.length - back);
    const typed = edit.text.slice(from, edit.text.length - back);
    // execCommand is deprecated but is still the only way into the field's undo history.
    const done = typed ? document.execCommand('insertText', false, typed) : document.execCommand('delete');
    if (done && node.value === edit.text) {
      node.setSelectionRange(edit.start, edit.end);
      return;
    }
    // The browser would not edit, so the change goes through state, and the
    // selection waits for it to draw.
    setText(edit.text);
    select.current = { start: edit.start, end: edit.end };
  };

  // The shortcuts, on the field alone.
  const shortcut = useRef(format);
  shortcut.current = format;
  useEffect(() => {
    const node = field.current;
    if (!node) return;
    const press = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey) || event.altKey || event.shiftKey) return;
      const kind = formatShortcuts[event.key.toLowerCase()];
      if (!kind) return;
      event.preventDefault();
      shortcut.current(kind);
    };
    node.addEventListener('keydown', press);
    return () => node.removeEventListener('keydown', press);
  }, []);

  // Read once the page has loaded, so the server and the browser first draw the same.
  const [modifier, setModifier] = useState('Ctrl+');
  useEffect(() => {
    if (/Mac|iPhone|iPad/.test(navigator.platform)) setModifier('⌘');
  }, []);
  const tip = (kind: FormatKind) => {
    const key = shortcutKeys[kind];
    return key ? `${formattedTextWords.buttons[kind]} (${modifier}${key})` : formattedTextWords.buttons[kind];
  };

  const write = (
    <div className={styles.panel}>
      <ButtonGroup label={formattedTextWords.toolbar}>
        {formatKinds.map((kind) => (
          <Tooltip key={kind} content={tip(kind)}>
            <IconButton icon={kind} label={formattedTextWords.buttons[kind]} size="sm" disabled={disabled} onPress={() => format(kind)} />
          </Tooltip>
        ))}
      </ButtonGroup>
      <TextArea
        ref={field}
        label={label}
        value={text}
        onValueChange={setText}
        onBlur={onBlur}
        description={description}
        error={error}
        rows={rows}
        maxRows={Math.max(rows, 16)}
        maxLength={maxLength}
        required={required}
        disabled={disabled}
      />
    </div>
  );

  const preview = (
    <div className={styles.preview}>
      {text.trim() ? <FormattedText headingLevel={headingLevel}>{text}</FormattedText> : <Text color="muted">{formattedTextWords.previewEmpty}</Text>}
    </div>
  );

  return (
    <Tabs
      label={label}
      items={[
        { value: 'write', label: formattedTextWords.write, content: write },
        { value: 'preview', label: formattedTextWords.preview, content: preview },
      ]}
    />
  );
}
