// The bar across the top of VolleyXP: its name, the main places and the
// account (decision record 0158).

import type { MenuItem } from '@squilp/core';

export const siteHeaderWords = {
  name: 'VolleyXP',
  places: 'Main',
  menu: 'Open menu',
  signIn: 'Sign in',
  /** What a screen reader calls the picture that opens the account's menu. */
  account: (name: string) => `Your account, ${name}`,
} as const;

/** One of VolleyXP's main places. */
export interface SiteHeaderPlace {
  /** Tells places apart, and is what value names. It is not shown. */
  key: string;
  /** The place's name, such as "Tournaments". */
  label: string;
  /** The place's address. Link only to pages that exist. */
  href: string;
}

/** Who is signed in, and what their menu has. */
export interface SiteHeaderAccount {
  /** The person's name, which gives the initials. */
  name: string;
  /** Their picture's address. Without it, the initials show. */
  image?: string;
  /** What the picture's menu offers, such as their own pages and Sign out. An item with only an address goes through onNavigate. */
  items: MenuItem[];
}

/** Site header's props. It is only on the web: the app has its own navigation. */
export interface SiteHeaderProps {
  /** The main places, in order. */
  places: SiteHeaderPlace[];
  /** The key of the place people are in. */
  value?: string;
  /** Who is signed in. Without it, Sign in shows. */
  account?: SiteHeaderAccount;
  /**
   * Shows neither Sign in nor the account, until it is known which.
   * @default false
   */
  accountLoading?: boolean;
  /** Where Sign in goes. */
  signInHref: string;
  /** Called with an address in place of following it, for the app's own routing. A click with a modifier key still follows the link. */
  onNavigate?: (href: string) => void;
}
