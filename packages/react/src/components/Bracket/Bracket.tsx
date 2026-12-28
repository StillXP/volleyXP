'use client';

import { IconButton, Text } from '@squilp/react';
import textStyles from '@squilp/tokens/text-styles.module.css';
import { bracketKeys, bracketMove, bracketView, matchWords, type BracketKey, type BracketMatch, type BracketProps as SharedBracketProps } from '@volleyxp/core';
import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { MatchCard } from '../MatchCard/MatchCard.js';
import { MatchView } from '../MatchView/MatchView.js';
import styles from './Bracket.module.css';

export interface BracketProps extends SharedBracketProps {
  /** Content for an open match's details, such as scoring controls, by match id. */
  renderMatchActions?: (matchId: string) => ReactNode;
}

const cx = (...names: (string | false | null | undefined)[]) => names.filter(Boolean).join(' ');

// An invisible card in a bye's slot, so every slot of a round is as tall as a
// match and the lines meet where the next match sits.
const byeSide = { name: matchWords.tbd, placeholder: true, winner: false };
const bye = (
  <div className={styles.bye} aria-hidden="true">
    <MatchCard status="upcoming" team1={byeSide} team2={byeSide} centered />
  </div>
);

const isBracketKey = (key: string): key is BracketKey => (bracketKeys as readonly string[]).includes(key);

interface MatchItemProps {
  match: BracketMatch;
  tabbable: boolean;
  register: (id: string, node: HTMLElement | null) => void;
  onFocus: () => void;
  onOpen: () => void;
  highlightedTeamId: string | undefined;
  onTeamHover: (teamId: string) => void;
  onTeamLeave: () => void;
}

// One match: a tree item that opens its details (0084, 0088).
function MatchItem({ match, tabbable, register, onFocus, onOpen, highlightedTeamId, onTeamHover, onTeamLeave }: MatchItemProps) {
  return (
    <div
      ref={(node) => register(match.matchId, node)}
      role="treeitem"
      aria-level={match.level}
      aria-posinset={match.position}
      aria-setsize={match.roundSize}
      aria-haspopup="dialog"
      tabIndex={tabbable ? 0 : -1}
      className={styles.item}
      onFocus={onFocus}
      onClick={onOpen}
      onKeyDown={(event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          onOpen();
        }
      }}
    >
      {/* Its name is this summary; the card draws the same and is hidden from screen readers. */}
      <span className={styles.hidden}>{match.description}</span>
      <div aria-hidden="true">
        <MatchCard
          shortId={match.shortId}
          status={match.status}
          team1={match.team1}
          team2={match.team2}
          {...(match.location && { location: match.location })}
          {...(match.startTime && { startTime: match.startTime })}
          {...(highlightedTeamId !== undefined && { highlightedTeamId })}
          onTeamHover={onTeamHover}
          onTeamLeave={onTeamLeave}
          centered
        />
      </div>
    </div>
  );
}

// A tournament bracket, single or double elimination, drawn as VolleyXP draws
// it (0084, 0088): rounds in columns joined by dashed lines, the grand final at
// the end of the winners' row and the losers bracket under it. The pointer on a
// team highlights its rows and lights the lines of the matches it won. It is a
// tree that arrow keys move through as drawn, and each match opens its details
// in MatchView. Below the medium size class of its own width it shows one round
// at a time, with buttons to move between rounds.
export function Bracket({ teams, matches, format = 'single', label = matchWords.bracket, roundNote, renderMatchActions }: BracketProps) {
  const view = useMemo(() => bracketView(teams, matches, format), [teams, matches, format]);
  const first = view.rounds[0]?.slots.find((slot): slot is string => slot !== null);
  const [active, setActive] = useState(first);
  const [shown, setShown] = useState(0);
  const [open, setOpen] = useState<string>();
  const [hovered, setHovered] = useState<string>();
  const items = useRef(new Map<string, HTMLElement>());
  const pending = useRef<string>(undefined);

  const current = active && view.matches[active] ? active : first;
  const roundIndex = (id: string) => view.rounds.findIndex((round) => round.key === view.matches[id]?.roundKey);
  const register = useCallback((id: string, node: HTMLElement | null) => {
    if (node) items.current.set(id, node);
    else items.current.delete(id);
  }, []);
  const clearHovered = useCallback(() => setHovered(undefined), []);

  // Focus moves after the render that shows the match's round.
  useEffect(() => {
    if (!pending.current) return;
    items.current.get(pending.current)?.focus();
    pending.current = undefined;
  });

  // The matches the team under the pointer won, whose lines light up.
  const won = useMemo(() => new Set(hovered ? (view.wins[hovered] ?? []) : []), [hovered, view]);
  const fedByWin = (id: string) => view.matches[id]?.feeders.some((feeder) => won.has(feeder) && view.matches[feeder]?.winnerPath.matchId === id) ?? false;

  const focusMatch = (id: string) => {
    setActive(id);
    setShown(roundIndex(id));
    pending.current = id;
  };

  // View in the details moves them to that match and brings it into sight.
  const navigate = (id: string) => {
    setOpen(id);
    setActive(id);
    setShown(roundIndex(id));
    items.current.get(id)?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  };

  // Closing hands focus back to the match the details were showing.
  const close = () => {
    const id = open;
    setOpen(undefined);
    if (id) focusMatch(id);
  };

  const showRound = (index: number) => {
    setShown(index);
    const firstInRound = view.rounds[index]?.slots.find((slot): slot is string => slot !== null);
    if (firstInRound) setActive(firstInRound);
  };

  const onKeyDown = (event: KeyboardEvent) => {
    if ((event.target as HTMLElement).getAttribute('role') !== 'treeitem' || !isBracketKey(event.key) || !current) return;
    event.preventDefault();
    const to = bracketMove(view, current, event.key);
    if (to) focusMatch(to);
  };

  const shownRound = view.rounds[shown] ?? view.rounds[0];
  const noteFor = (round: typeof shownRound) => {
    const id = round?.slots.find((slot): slot is string => slot !== null);
    return id === undefined ? undefined : roundNote?.(id);
  };
  const shownNote = noteFor(shownRound);
  // The dialog stays mounted once opened, so it closes before focus moves back.
  const [last, setLast] = useState<string>();
  if (open && open !== last) setLast(open);
  const shownMatch = last ? view.matches[last] : undefined;
  return (
    <div className={styles.container}>
      <div className={styles.pager}>
        <IconButton icon="previous" label={matchWords.previousRound} disabled={shown <= 0} onPress={() => showRound(shown - 1)} />
        <span className={styles.pagerName} aria-live="polite">
          <Text variant="label-lg" as="span">
            {shownRound?.name}
          </Text>
          {shownNote && (
            <span className={styles.pagerNote}>
              <Text variant="body-sm" color="muted" as="span">
                {shownNote}
              </Text>
            </span>
          )}
        </span>
        <IconButton icon="next" label={matchWords.nextRound} disabled={shown >= view.rounds.length - 1} onPress={() => showRound(shown + 1)} />
      </div>
      <div className={styles.scroll}>
        <div role="tree" aria-label={label} className={styles.tree} onKeyDown={onKeyDown}>
          {view.sections.map(({ section, rounds }) => (
            <div key={section} className={cx(styles.section, rounds.includes(shownRound!) && styles.current)}>
              {rounds.map((round, index) => (
                <div key={round.key} className={cx(styles.round, round === shownRound && styles.shown)}>
                  <div className={cx(textStyles['label-md'], styles.roundName)} aria-hidden="true">
                    {round.name}
                    {roundNote && <div className={cx(textStyles['body-sm'], styles.roundNote)}>{noteFor(round)}</div>}
                  </div>
                  <div className={cx(styles.slots, styles[round.joins], index > 0 && styles.fed)}>
                    {round.slots.map((id, slot) => (
                      <div
                        key={id ?? `bye-${slot}`}
                        className={cx(styles.slot, slot % 2 === 0 ? styles.even : styles.odd, !id && styles.empty, id && won.has(id) && styles.wonOut, id && fedByWin(id) && styles.wonIn)}
                      >
                        {!id && bye}
                        {id && view.matches[id] && (
                          <MatchItem
                            match={view.matches[id]}
                            tabbable={id === current}
                            register={register}
                            onFocus={() => setActive(id)}
                            onOpen={() => setOpen(id)}
                            highlightedTeamId={hovered}
                            onTeamHover={setHovered}
                            onTeamLeave={clearHovered}
                          />
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          ))}
        </div>
      </div>
      {shownMatch && (
        <MatchView match={shownMatch} open={open !== undefined} onClose={close} onNavigate={navigate}>
          {renderMatchActions?.(shownMatch.matchId)}
        </MatchView>
      )}
    </div>
  );
}
