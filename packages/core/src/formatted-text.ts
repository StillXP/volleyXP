// Text that people format with Markdown, such as a tournament's description
// (Squilp's decision record 0150): Formatted text shows it, and Formatted text
// field writes it, with a toolbar. A promotion candidate: nothing in it is
// volleyball's own.

export const formatKinds = ['bold', 'italic', 'heading', 'list', 'link'] as const;
export type FormatKind = (typeof formatKinds)[number];

/** The words Formatted text and its field say, in one place for translation. */
export const formattedTextWords = {
  toolbar: 'Formatting',
  write: 'Write',
  preview: 'Preview',
  previewEmpty: 'Nothing to preview yet.',
  help: 'Uses Markdown: **bold**, _italic_, # Heading, - List item, and [link text](https://…). Ctrl or ⌘ with B, I or K also formats.',
  buttons: { bold: 'Bold', italic: 'Italic', heading: 'Heading', list: 'List', link: 'Link' },
  placeholders: { bold: 'bold text', italic: 'italic text', heading: 'Heading', list: 'List item', link: 'link text' },
} as const satisfies { buttons: Record<FormatKind, string>; placeholders: Record<FormatKind, string> } & Record<string, unknown>;

/** The most characters a description takes. */
export const formattedTextMaxLength = 5000;

/** The address a new link starts with, selected so people type over it. */
export const formattedTextLinkAddress = 'https://';

export type FormattedTextHeadingLevel = 2 | 3 | 4 | 5 | 6;

/** The props Formatted text has on every platform. */
export interface FormattedTextProps {
  /** The text, in Markdown. Raw HTML is never drawn, and images show as their description. */
  children: string;
  /**
   * The level of its top headings: one under the heading of the section it sits in.
   * @default 3
   */
  headingLevel?: FormattedTextHeadingLevel;
}

/** The props Formatted text field has on every platform. */
export interface FormattedTextFieldProps {
  /** The visible label, which is also the field's name. */
  label: string;
  /** The text, in Markdown, when the parent controls it. */
  value?: string;
  /**
   * The first text, when the field keeps its own.
   * @default ""
   */
  defaultValue?: string;
  /** Called with the new text on each change, typed or from the toolbar. */
  onValueChange?: (value: string) => void;
  /** Called when the field loses focus. */
  onBlur?: () => void;
  /**
   * Help under the label.
   * @default formattedTextWords.help
   */
  description?: string;
  /** What is wrong and how to fix it. */
  error?: string;
  /**
   * The lines it shows when empty.
   * @default 6
   */
  rows?: number;
  /**
   * The most characters it takes.
   * @default 5000
   */
  maxLength?: number;
  /**
   * Whether the field must be filled.
   * @default false
   */
  required?: boolean;
  /**
   * Whether the field and its toolbar are turned off.
   * @default false
   */
  disabled?: boolean;
  /**
   * The level of the preview's top headings, as Formatted text's headingLevel.
   * @default 3
   */
  headingLevel?: FormattedTextHeadingLevel;
}

/** The text after a format, and what to select in it. */
export interface FormatEdit {
  text: string;
  start: number;
  end: number;
}

const markers = { bold: '**', italic: '_' } as const;
const prefixes = { heading: '# ', list: '- ' } as const;

/** The level a Markdown heading is drawn at: # is the top level, and nothing goes past 6. */
export function formattedTextLevel(depth: number, top: FormattedTextHeadingLevel = 3): 2 | 3 | 4 | 5 | 6 {
  return Math.min(6, top + depth - 1) as 2 | 3 | 4 | 5 | 6;
}

// Bold and italics wrap the selection, without the spaces a double-click
// takes with a word, or unwrap it when it is wrapped already.
function wrap(text: string, start: number, end: number, marker: string, placeholder: string): FormatEdit {
  const m = marker.length;
  if (start >= m && text.slice(start - m, start) === marker && text.slice(end, end + m) === marker) {
    return { text: text.slice(0, start - m) + text.slice(start, end) + text.slice(end + m), start: start - m, end: end - m };
  }
  const chosen = text.slice(start, end);
  if (chosen.length >= 2 * m && chosen.startsWith(marker) && chosen.endsWith(marker)) {
    const inner = chosen.slice(m, -m);
    return { text: text.slice(0, start) + inner + text.slice(end), start, end: start + inner.length };
  }
  const lead = chosen.length - chosen.trimStart().length;
  const trail = chosen.length - chosen.trimEnd().length;
  const inner = chosen.trim() || placeholder;
  const from = chosen.trim() ? start + lead : start;
  const to = chosen.trim() ? end - trail : end;
  const next = text.slice(0, from) + marker + inner + marker + text.slice(to);
  return { text: next, start: from + m, end: from + m + inner.length };
}

// Headings and lists start each chosen line, or stop when every line has one.
function prefix(text: string, start: number, end: number, mark: string, placeholder: string, other: RegExp): FormatEdit {
  const from = text.lastIndexOf('\n', start - 1) + 1;
  const last = end > start && text[end - 1] === '\n' ? end - 1 : end;
  const close = text.indexOf('\n', last);
  const to = close === -1 ? text.length : close;
  const lines = text.slice(from, to).split('\n');
  if (lines.length === 1 && lines[0].trim() === '') {
    const next = text.slice(0, from) + mark + placeholder + text.slice(to);
    return { text: next, start: from + mark.length, end: from + mark.length + placeholder.length };
  }
  const filled = lines.filter((line) => line.trim() !== '');
  const off = filled.every((line) => line.startsWith(mark));
  const block = lines.map((line) => (line.trim() === '' ? line : off ? line.slice(mark.length) : mark + line.replace(other, ''))).join('\n');
  return { text: text.slice(0, from) + block + text.slice(to), start: from, end: from + block.length };
}

/** What a toolbar button, or its shortcut, does to the text and its selection. */
export function applyFormat(text: string, start: number, end: number, kind: FormatKind): FormatEdit {
  const words = formattedTextWords.placeholders;
  switch (kind) {
    case 'bold':
    case 'italic':
      return wrap(text, start, end, markers[kind], words[kind]);
    case 'heading':
      return prefix(text, start, end, prefixes.heading, words.heading, /^(#{1,6} |- )/);
    case 'list':
      return prefix(text, start, end, prefixes.list, words.list, /^(#{1,6} |- )/);
    case 'link': {
      const chosen = text.slice(start, end).trim();
      const inner = chosen || words.link;
      const next = `${text.slice(0, start)}[${inner}](${formattedTextLinkAddress})${text.slice(end)}`;
      // With words chosen, the address is what is left to write; without, the words are.
      return chosen
        ? { text: next, start: start + inner.length + 3, end: start + inner.length + 3 + formattedTextLinkAddress.length }
        : { text: next, start: start + 1, end: start + 1 + inner.length };
    }
  }
}

/** The shortcut keys, with Ctrl or ⌘. */
export const formatShortcuts: Partial<Record<string, FormatKind>> = { b: 'bold', i: 'italic', k: 'link' };
