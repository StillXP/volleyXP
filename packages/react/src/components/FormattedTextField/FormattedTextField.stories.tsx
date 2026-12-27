import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, waitFor } from 'storybook/test';
import { FormattedTextField } from './FormattedTextField';

const meta = {
  title: 'VolleyXP/Formatted text field',
  component: FormattedTextField,
  args: { label: 'Description', onValueChange: fn() },
  decorators: [(Story) => <div style={{ maxInlineSize: '36rem' }}>{Story()}</div>],
} satisfies Meta<typeof FormattedTextField>;

export default meta;
type Story = StoryObj<typeof meta>;

const field = (canvas: { getByRole: (role: string, options: object) => HTMLElement }) => canvas.getByRole('textbox', { name: 'Description' }) as HTMLTextAreaElement;
const chosen = (node: HTMLTextAreaElement) => node.value.slice(node.selectionStart, node.selectionEnd);

export const Default: Story = {
  args: { defaultValue: 'Bring two balls' },
  play: async ({ args, canvas, userEvent }) => {
    const text = field(canvas);
    // The buttons are a group named Formatting.
    await expect(canvas.getByRole('group', { name: 'Formatting' })).toBeVisible();
    text.setSelectionRange(6, 9);
    await userEvent.click(canvas.getByRole('button', { name: 'Bold' }));
    // The selection is wrapped, focus is back in the field, and the words stay selected.
    await expect(text).toHaveValue('Bring **two** balls');
    await expect(text).toHaveFocus();
    await expect(chosen(text)).toBe('two');
    await expect(args.onValueChange).toHaveBeenLastCalledWith('Bring **two** balls');
  },
};

export const Shortcuts: Story = {
  args: { defaultValue: 'See the map' },
  play: async ({ canvas, userEvent }) => {
    const text = field(canvas);
    await userEvent.click(text);
    text.setSelectionRange(8, 11);
    await userEvent.keyboard('{Control>}k{/Control}');
    await expect(text).toHaveValue('See the [map](https://)');
    // The address is selected, ready to type over.
    await expect(chosen(text)).toBe('https://');
    await userEvent.keyboard('example.com');
    await expect(text).toHaveValue('See the [map](example.com)');
  },
};

export const Tooltips: Story = {
  play: async ({ canvas, userEvent }) => {
    // The shortcut is in the tooltip, and not under the label.
    await userEvent.hover(canvas.getByRole('button', { name: 'Bold' }));
    await waitFor(() => expect(canvas.getByText(/^Bold \((Ctrl\+|⌘)B\)$/)).toBeVisible());
    await expect(canvas.queryByText(/Markdown/)).toBeNull();
  },
};

export const Undo: Story = {
  args: { defaultValue: 'Parking' },
  play: async ({ canvas, userEvent }) => {
    const text = field(canvas);
    text.setSelectionRange(0, 0);
    await userEvent.click(canvas.getByRole('button', { name: 'Heading' }));
    await expect(text).toHaveValue('# Parking');
    // The toolbar edits as typing does, so Undo takes it back. Headless Chromium
    // does not pass Ctrl+Z to the field, so this asks the browser to undo.
    document.execCommand('undo');
    await waitFor(() => expect(text).toHaveValue('Parking'));
  },
};

export const Preview: Story = {
  args: { defaultValue: '# What to bring\n\n- Two balls\n- Sunscreen' },
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole('tab', { name: 'Preview' }));
    await expect(canvas.getByRole('heading', { level: 3, name: 'What to bring' })).toBeVisible();
    await expect(canvas.getAllByRole('listitem')).toHaveLength(2);
    // Back to Write, the text is as it was.
    await userEvent.click(canvas.getByRole('tab', { name: 'Write' }));
    await expect(field(canvas)).toHaveValue('# What to bring\n\n- Two balls\n- Sunscreen');
  },
};

export const EmptyPreview: Story = {
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole('tab', { name: 'Preview' }));
    await expect(canvas.getByText('Nothing to preview yet.')).toBeVisible();
  },
};

export const WithError: Story = {
  args: { defaultValue: 'Rules', error: 'The description wasn’t saved. Check your connection and try again.' },
};

export const Disabled: Story = {
  args: { defaultValue: 'Rules', disabled: true },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole('button', { name: 'Bold' })).toBeDisabled();
    await expect(field(canvas)).toBeDisabled();
  },
};

export const Phone: Story = {
  args: { defaultValue: '# Parking\n\nLot B, or Beach Street.' },
  decorators: [(Story) => <div style={{ inlineSize: '22rem' }}>{Story()}</div>],
};
