'use client';

import { Button, Icon } from '@squilp/react';
import textStyles from '@squilp/tokens/text-styles.module.css';
import { matchPaths, matchStatusText, matchWords, videoText, type MatchViewProps as SharedMatchViewProps, type PathTone } from '@volleyxp/core';
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { MatchCard } from '../MatchCard/MatchCard.js';
import styles from './MatchView.module.css';

export interface MatchViewProps extends SharedMatchViewProps {
  /** Content under the score, such as an organizer's scoring controls. Leave it out for a read-only view. */
  children?: ReactNode;
}

const cx = (...names: (string | false | undefined)[]) => names.filter(Boolean).join(' ');

function PathCard({ label, destination, tone, icon, onView }: { label: string; destination: string; tone: PathTone; icon: 'confirm' | 'close'; onView: (() => void) | undefined }) {
  return (
    <div role="group" aria-label={`${label} ${destination}`} className={cx(styles.path, styles[tone])}>
      <span className={styles.bubble}>
        <Icon name={icon} />
      </span>
      <span className={styles.pathText}>
        <span className={cx(textStyles.overline, styles.pathLabel)}>{label}</span>
        <span className={textStyles['label-md']}>{destination}</span>
      </span>
      {onView && (
        <Button variant="tertiary" size="sm" iconEnd="next" onPress={onView}>
          {matchWords.view}
        </Button>
      )}
    </div>
  );
}

// A match's details, as VolleyXP shows them (0088): its section, name and
// status, the score, when and where, where the winner and loser go, and video,
// share and close. A modal <dialog>: the browser keeps focus inside it, closes
// it on Escape and makes the page behind inert. Squilp's Dialog and Sheet, in
// wave 3, will take over its frame. Below 40rem its actions stack.
export function MatchView({ match, open, onClose, onNavigate, shareUrl, children }: MatchViewProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const node = dialog.current;
    if (!node) return;
    if (open && !node.open) {
      node.showModal();
      // Focus lands on the dialog, not a button: Space opens it on key down and
      // would press a focused button on key up.
      node.focus();
    }
    if (!open && node.open) node.close();
  }, [open]);

  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 2000);
    return () => clearTimeout(timer);
  }, [copied]);

  const share = async () => {
    const url = shareUrl ?? window.location.href;
    try {
      if (navigator.share) await navigator.share({ url, title: `${match.section} - ${match.title}` });
      else {
        await navigator.clipboard.writeText(url);
        setCopied(true);
      }
    } catch {
      // Cancelled, or sharing is not allowed here.
    }
  };

  const paths = matchPaths(match);
  const go = (id: string | undefined) => (id && onNavigate ? () => onNavigate(id) : undefined);
  return (
    <dialog
      ref={dialog}
      className={styles.dialog}
      aria-labelledby={titleId}
      tabIndex={-1}
      // Escape closes it through onClose, so the bracket decides where focus goes.
      onKeyDown={(event) => {
        if (event.key === 'Escape') {
          event.preventDefault();
          onClose();
        }
      }}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      // A press on the backdrop lands on the dialog itself, outside its content.
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      {open && (
        <div className={styles.content}>
          <div className={styles.header}>
            <div className={styles.heading}>
              <span className={cx(textStyles.overline, styles.section)}>{match.section}</span>
              <h2 id={titleId} className={cx(textStyles['heading-md'], styles.title)}>
                {match.title}
              </h2>
            </div>
            <span className={cx(textStyles.overline, styles.status, styles[match.status])}>{matchStatusText[match.status]}</span>
          </div>
          <div className={styles.score}>
            <MatchCard status={match.status} team1={match.team1} team2={match.team2} scoreOnly />
          </div>
          {children}
          {(match.startTime || match.location) && (
            <div className={styles.meta}>
              {match.startTime && (
                <span className={styles.metaRow}>
                  <Icon name="date" size="sm" color="muted" />
                  <span className={textStyles['body-sm']}>{match.startTime}</span>
                </span>
              )}
              {match.location && (
                <span className={styles.metaRow}>
                  <Icon name="location" size="sm" color="muted" />
                  <span className={textStyles['body-sm']}>{match.location}</span>
                </span>
              )}
            </div>
          )}
          <div className={styles.paths}>
            <h3 className={cx(textStyles.overline, styles.pathsHeading)}>{matchWords.bracketPaths}</h3>
            <PathCard label={paths.winner.label} destination={paths.winner.path.destination} tone={paths.winner.tone} icon="confirm" onView={go(paths.winner.path.matchId)} />
            <PathCard label={paths.loser.label} destination={paths.loser.path.destination} tone={paths.loser.tone} icon="close" onView={go(paths.loser.path.matchId)} />
          </div>
          <div className={styles.actions}>
            <Button variant={match.videoUrl ? 'primary' : 'secondary'} size="sm" disabled={!match.videoUrl} onPress={() => match.videoUrl && window.open(match.videoUrl, '_blank', 'noopener')}>
              {videoText(match.status, match.videoUrl)}
            </Button>
            <div className={styles.buttons}>
              <span className={styles.shareWrap}>
                <Button variant="secondary" size="sm" onPress={() => void share()}>
                  {matchWords.share}
                </Button>
                <span className={cx(textStyles['label-sm'], styles.copied, copied && styles.shown)} role="status">
                  {copied ? matchWords.linkCopied : ''}
                </span>
              </span>
              <Button variant="secondary" size="sm" onPress={onClose}>
                {matchWords.close}
              </Button>
            </div>
          </div>
        </div>
      )}
    </dialog>
  );
}
