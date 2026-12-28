import { Avatar, IconButton, Menu, Sheet, SideNavigation } from '@squilp/react';
import textStyles from '@squilp/tokens/text-styles.module.css';
import { siteHeaderWords, type SiteHeaderProps as SharedSiteHeaderProps } from '@volleyxp/core';
import { useState, type MouseEvent, type ReactNode } from 'react';
import styles from './SiteHeader.module.css';

export type SiteHeaderProps = SharedSiteHeaderProps;

const cx = (...names: (string | false | undefined)[]) => names.filter(Boolean).join(' ');

// The bar across the top of VolleyXP (0158): its name, the main places as links
// in a navigation landmark, and Sign in or the account. On a phone the places
// move into a Sheet from the side (0157), which a menu button opens. The page
// places the header; it does not stick. The account's picture opens a menu:
// Menu's trigger has to be a Squilp button, so one lies over the picture.
export function SiteHeader({ places, value, account, accountLoading = false, signInHref, onNavigate }: SiteHeaderProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const link = (href: string, className: string | undefined, children: ReactNode, rest: { 'aria-current'?: 'page' } = {}) => (
    <a
      {...rest}
      href={href}
      className={className}
      onClick={(event: MouseEvent) => {
        if (!onNavigate || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        onNavigate(href);
      }}
    >
      {children}
    </a>
  );
  return (
    <header className={styles.header}>
      <div className={styles.menu}>
        <IconButton icon="menu" label={siteHeaderWords.menu} onPress={() => setMenuOpen(true)} />
      </div>
      {link('/', cx(styles.name, textStyles['heading-lg']), siteHeaderWords.name)}
      <nav aria-label={siteHeaderWords.places} className={styles.nav}>
        <ul className={styles.places}>
          {places.map((place) => (
            <li key={place.key}>
              {link(place.href, cx(styles.place, textStyles['label-md']), place.label, { 'aria-current': place.key === value ? 'page' : undefined })}
            </li>
          ))}
        </ul>
      </nav>
      <div className={styles.account}>
        {accountLoading
          ? null
          : account
            ? (
              <div className={styles.person}>
                <Avatar name={account.name} src={account.image} shape="square" decorative />
                <Menu
                  label={siteHeaderWords.account(account.name)}
                  trigger={<IconButton icon="menu" label={siteHeaderWords.account(account.name)} />}
                  items={account.items.map((item) => (item.href && !item.onPress && onNavigate ? { ...item, onPress: () => onNavigate(item.href!) } : item))}
                />
              </div>
            )
            : link(signInHref, cx(styles.signIn, textStyles['label-md']), siteHeaderWords.signIn)}
      </div>
      <Sheet title={siteHeaderWords.name} side="start" open={menuOpen} onOpenChange={setMenuOpen}>
        <SideNavigation
          label={siteHeaderWords.places}
          value={value}
          items={places.map(({ key, label, href }) => ({
            key,
            label,
            href,
            ...(onNavigate && {
              onPress: () => {
                setMenuOpen(false);
                onNavigate(href);
              },
            }),
          }))}
        />
      </Sheet>
    </header>
  );
}
