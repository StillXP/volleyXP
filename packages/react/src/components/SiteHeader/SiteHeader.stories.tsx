import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, waitFor, within } from 'storybook/test';
import { SiteHeader } from './SiteHeader';

const meta = {
  title: 'VolleyXP/Site header',
  component: SiteHeader,
  parameters: { layout: 'fullscreen' },
  args: {
    places: [
      { key: 'tournaments', label: 'Tournaments', href: '/' },
      { key: 'leagues', label: 'Leagues', href: '/leagues' },
      { key: 'live', label: 'Live', href: '/live' },
    ],
    value: 'tournaments',
    signInHref: '/sign-in',
    onNavigate: fn(),
  },
} satisfies Meta<typeof SiteHeader>;

export default meta;
type Story = StoryObj<typeof meta>;

export const SignedOut: Story = {
  play: async ({ canvas, args, userEvent }) => {
    const places = within(canvas.getByRole('navigation', { name: 'Main' }));
    await expect(places.getByRole('link', { name: 'Tournaments' })).toHaveAttribute('aria-current', 'page');
    await expect(places.getByRole('link', { name: 'Live' })).not.toHaveAttribute('aria-current');
    await userEvent.click(canvas.getByRole('link', { name: 'Sign in' }));
    await expect(args.onNavigate).toHaveBeenCalledWith('/sign-in');
  },
};

export const SignedIn: Story = {
  args: {
    account: {
      name: 'Dana Whitfield',
      items: [
        { key: 'tournaments', label: 'Your tournaments', href: '/dashboard' },
        { key: 'mode', label: 'Use light mode', onPress: fn() },
        { key: 'sign-out', label: 'Sign out', onPress: fn() },
      ],
    },
  },
  play: async ({ canvas, args, userEvent }) => {
    await expect(canvas.queryByRole('link', { name: 'Sign in' })).toBeNull();
    const picture = canvas.getByRole('button', { name: 'Your account, Dana Whitfield' });
    await userEvent.click(picture);
    await expect(picture).toHaveAttribute('aria-expanded', 'true');
    await userEvent.click(await canvas.findByRole('menuitem', { name: 'Sign out' }));
    await expect(args.account!.items[2]!.onPress).toHaveBeenCalledOnce();
    await userEvent.click(picture);
    await userEvent.click(await canvas.findByRole('menuitem', { name: 'Your tournaments' }));
    await expect(args.onNavigate).toHaveBeenCalledWith('/dashboard');
  },
};

export const AccountLoading: Story = {
  args: { accountLoading: true },
  play: async ({ canvas }) => {
    await expect(canvas.queryByRole('link', { name: 'Sign in' })).toBeNull();
  },
};

/** Under 640 px the places are in a Sheet. */
export const Phone: Story = {
  globals: { viewport: { value: 'mobile1' } },
  play: async ({ canvas, args, userEvent }) => {
    await expect(canvas.queryByRole('navigation', { name: 'Main' })).toBeNull();
    await userEvent.click(canvas.getByRole('button', { name: 'Open menu' }));
    const sheet = within(await canvas.findByRole('dialog', { name: 'VolleyXP' }));
    await userEvent.click(sheet.getByRole('link', { name: 'Leagues' }));
    await expect(args.onNavigate).toHaveBeenCalledWith('/leagues');
    await waitFor(() => expect(canvas.queryByRole('dialog')).toBeNull());
  },
};
