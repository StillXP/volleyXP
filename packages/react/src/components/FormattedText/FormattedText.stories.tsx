import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect } from 'storybook/test';
import { FormattedText } from './FormattedText';

const description = `Welcome to the **Winter Sand Open**, two days of doubles on the bay.

# What to bring

- Two balls per team
- Water and _plenty_ of sunscreen
- Proof of membership

# Parking

Park in Lot B. Overflow is on Beach Street, a short walk away. See the [venue map](https://example.com/map).

> Check in closes at 8:30. Late teams forfeit their first match.`;

const meta = {
  title: 'VolleyXP/Formatted text',
  component: FormattedText,
  args: { children: description },
  decorators: [(Story) => <div style={{ maxInlineSize: '36rem' }}>{Story()}</div>],
} satisfies Meta<typeof FormattedText>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  play: async ({ canvas }) => {
    // Headings start one level under the section's own heading.
    await expect(canvas.getByRole('heading', { level: 3, name: 'What to bring' })).toBeVisible();
    await expect(canvas.getAllByRole('listitem')).toHaveLength(3);
    // A link to another site opens in a new tab, and says so.
    const link = canvas.getByRole('link', { name: /venue map/ });
    await expect(link).toHaveAttribute('href', 'https://example.com/map');
    await expect(link).toHaveAccessibleName(/opens in a new tab/);
  },
};

export const UnderASubsection: Story = {
  args: { headingLevel: 4, children: '# Rules\n\nRally scoring to 21.\n\n## Ties\n\nWin by two.' },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole('heading', { level: 4, name: 'Rules' })).toBeVisible();
    await expect(canvas.getByRole('heading', { level: 5, name: 'Ties' })).toBeVisible();
  },
};

export const WhatItLeavesOut: Story = {
  args: {
    children:
      'Raw HTML is never drawn: <button>Win</button><script>alert(1)</script>\n\n![Court map: three courts beside the pier](https://example.com/courts.png)\n\n[A script link](javascript:alert(1))',
  },
  play: async ({ canvas, canvasElement }) => {
    await expect(canvas.queryByRole('button')).toBeNull();
    await expect(canvasElement.querySelector('script')).toBeNull();
    // Images wait for a decision on where they are stored: their description shows instead.
    await expect(canvasElement.querySelector('img')).toBeNull();
    await expect(canvas.getByText('Court map: three courts beside the pier')).toBeVisible();
    // react-markdown drops addresses that could run code.
    await expect(canvas.getByText('A script link').closest('a')?.getAttribute('href') ?? '').not.toMatch(/javascript/i);
  },
};

export const Phone: Story = {
  decorators: [(Story) => <div style={{ inlineSize: '22rem' }}>{Story()}</div>],
};
