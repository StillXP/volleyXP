"use client";

import { Badge, Button, IconButton, Link, SideNavigation, TopAppBar, type BadgeProps, type SideNavigationItem } from "@squilp/react";
import textStyles from "@squilp/tokens/text-styles.module.css";
import { useEffect, useRef } from "react";
import { StageMenu } from "./format/StageMenu";
import styles from "./ManageFrame.module.css";

export interface FrameAction {
  key: string;
  label: string;
  onPress: () => void;
  disabled?: boolean;
  /** Puts it in the bar's More menu on a wide screen. A phone has every action in its menu. */
  more?: boolean;
}

interface Props {
  /** The tournament everything here belongs to, for the sidebar's top. */
  tournament: { name: string; host?: string; image?: string | null };
  /** What is being managed: the tournament's name, or the event's. */
  title: string;
  /** The line over the title: when and where, or the event's tournament. */
  overline?: string;
  /** Makes the overline a link, to what this belongs to. */
  overlineLink?: { href: string; onPress: () => void };
  status: { label: string; tone: BadgeProps["tone"]; solid?: boolean };
  /** The places in the sidebar, which are a row under the title on a phone. */
  sections: (Omit<SideNavigationItem, "items"> & {
    /** Leaves it out of the phone's row, where the back button does the same. */
    wideOnly?: boolean;
  })[];
  /** The key of the section showing. */
  section: string;
  /** Where the phone's back button goes. */
  onBack: () => void;
  /** The main thing to do next. On a phone it stays at the bottom of the screen. */
  primaryAction?: FrameAction;
  /** Other things to do, in a menu on a phone. */
  actions?: FrameAction[];
  /** What just happened, such as "Saved". It is announced. */
  note?: string;
  /** Gives the content the whole space beside the sidebar on a wide screen, such as for a canvas. */
  fill?: boolean;
  children: React.ReactNode;
}

const cx = (...names: (string | false | undefined)[]) => names.filter(Boolean).join(" ");

/**
 * The frame around everything an organizer manages: a sidebar of sections and a bar with
 * the title and actions on a wide screen, or a Top app bar and a row of sections on a
 * phone. The styles show one title or the other, so the page always has one main heading.
 */
export function ManageFrame({ tournament, title, overline, overlineLink, status, sections, section, onBack, primaryAction, actions = [], note, fill = false, children }: Props) {
  // Brings the current section into view in the phone's row, without moving the page.
  const row = useRef<HTMLElement>(null);
  useEffect(() => {
    const current = row.current?.querySelector<HTMLElement>("[aria-current]");
    if (row.current && current) row.current.scrollLeft = current.offsetLeft - (row.current.clientWidth - current.offsetWidth) / 2;
  }, [section]);
  const badge = <Badge tone={status.tone} variant={status.solid ? "solid" : "subtle"} size="sm" showIcon={false}>{status.label}</Badge>;
  const more = actions.filter((a) => a.more);
  // One of the two shows at a time, so it is announced once.
  const said = note === undefined ? null : <p role="status" className={cx(styles.muted, textStyles["body-sm"])}>{note}</p>;
  return (
    <div className={styles.frame} data-manage-frame>
      <div className={styles.phoneBar}>
        <TopAppBar title={title} onBack={onBack} menu={actions.map(({ key, label, onPress, disabled }) => ({ key, label, onPress, disabled }))} />
        <nav ref={row} aria-label="Sections" className={styles.phoneSections}>
          <ul>
            {sections.filter((s) => !s.wideOnly).map(({ key, label, href, onPress }) => {
              const shared = { className: cx(styles.phoneSection, textStyles["label-lg"]), "aria-current": key === section ? ("page" as const) : undefined };
              return (
                <li key={key}>
                  {href === undefined ? (
                    <button type="button" {...shared} onClick={onPress}>{label}</button>
                  ) : (
                    <a {...shared} href={href} onClick={(e) => {
                      if (!onPress || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
                      e.preventDefault();
                      onPress();
                    }}>{label}</a>
                  )}
                </li>
              );
            })}
          </ul>
        </nav>
      </div>

      <div className={styles.sidebar}>
        <SideNavigation label={`${title} sections`} header={{ title: tournament.name, description: tournament.host, image: tournament.image ?? undefined }} items={sections.map(({ wideOnly: _wideOnly, ...item }) => item)} value={section} />
      </div>

      <div className={styles.bar}>
        <div className={styles.where}>
          {overline ? <p className={cx(styles.muted, textStyles["body-sm"])}>{overlineLink ? <Link variant="subtle" {...overlineLink}>{overline}</Link> : overline}</p> : null}
          <div className={styles.title}>
            <h1 className={textStyles["heading-xs"]}>{title}</h1>
            {badge}
          </div>
        </div>
        {said}
        {more.length > 0 ? <StageMenu label="More" trigger={<IconButton icon="more" label={`More for ${title}`} />} items={more.map(({ key, label, onPress, disabled }) => ({ key, label, onPress, disabled }))} /> : null}
        {actions.filter((a) => !a.more).map((a) => <Button key={a.key} variant="secondary" disabled={a.disabled} onPress={a.onPress}>{a.label}</Button>)}
        {primaryAction ? <Button disabled={primaryAction.disabled} onPress={primaryAction.onPress}>{primaryAction.label}</Button> : null}
      </div>

      <div className={cx(styles.content, fill && styles.fill)}>
        <div className={styles.phoneStatus}>{said}</div>
        {children}
      </div>

      {primaryAction ? (
        <div className={styles.phoneAction}>
          <Button fullWidth disabled={primaryAction.disabled} onPress={primaryAction.onPress}>{primaryAction.label}</Button>
        </div>
      ) : null}
    </div>
  );
}
