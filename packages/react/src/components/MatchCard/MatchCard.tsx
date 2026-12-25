import textStyles from '@squilp/tokens/text-styles.module.css';
import { matchStatusText, matchWords, type MatchCardProps as SharedMatchCardProps, type MatchSide, type MatchStatus } from '@volleyxp/core';
import styles from './MatchCard.module.css';

export interface MatchCardProps extends SharedMatchCardProps {
  /** Called when the pointer moves onto a team, with its id. Web only: a pointer is what hovers. */
  onTeamHover?: (teamId: string) => void;
  /** Called when the pointer leaves a team. */
  onTeamLeave?: () => void;
}

const cx = (...names: (string | false | undefined)[]) => names.filter(Boolean).join(' ');

// A highlighted team's row: green where it won, red where it lost, gray before the result.
const highlight = (team: MatchSide, status: MatchStatus, highlightedTeamId: string | undefined) =>
  team.teamId !== undefined && team.teamId === highlightedTeamId ? (status === 'completed' ? (team.winner ? styles.won : styles.lost) : styles.pending) : undefined;

interface TeamRowProps extends Pick<MatchCardProps, 'highlightedTeamId' | 'onTeamHover' | 'onTeamLeave'> {
  team: MatchSide;
  opponent: MatchSide;
  status: MatchStatus;
}

function TeamRow({ team, opponent, status, highlightedTeamId, onTeamHover, onTeamLeave }: TeamRowProps) {
  const played = status !== 'upcoming';
  const { teamId } = team;
  return (
    <div
      className={cx(styles.team, highlight(team, status, highlightedTeamId))}
      onMouseEnter={teamId !== undefined && onTeamHover ? () => onTeamHover(teamId) : undefined}
      onMouseLeave={teamId !== undefined ? onTeamLeave : undefined}
    >
      {team.seed !== undefined && <span className={cx(textStyles.caption, styles.seed)}>{team.seed}</span>}
      {/* The winner is in bold and has a filled set count, never color alone. */}
      <span className={cx(team.winner ? textStyles['strong-md'] : textStyles['body-md'], styles.name, team.placeholder && styles.placeholder)}>
        {team.name}
        {team.winner && <span className={styles.hidden}>, {matchWords.won}</span>}
      </span>
      {played && team.setScores && team.setScores.length > 0 && (
        <span className={styles.sets}>
          {team.setScores.map((score, index) => (
            <span key={index} className={cx(score > (opponent.setScores?.[index] ?? Infinity) ? textStyles['strong-sm'] : textStyles.caption, styles.set)}>
              {score}
            </span>
          ))}
        </span>
      )}
      {played && team.totalSets !== undefined && <span className={cx(team.winner ? textStyles['strong-md'] : textStyles['body-md'], styles.total, team.winner && styles.totalWon)}>{team.totalSets}</span>}
    </div>
  );
}

// A match, drawn as VolleyXP draws it (0084, 0088): the short id on the card's
// edge, two team rows with seeds and set scores, and the status with the court
// and time under it, with an optional title above (0156). It has no target of its own: Bracket makes the whole match one.
export function MatchCard({ title, shortId, status, team1, team2, location, startTime, highlightedTeamId, scoreOnly = false, centered = false, onTeamHover, onTeamLeave }: MatchCardProps) {
  const rows = { status, highlightedTeamId, ...(onTeamHover && { onTeamHover }), ...(onTeamLeave && { onTeamLeave }) };
  const meta = [status !== 'completed' && location, status === 'upcoming' && startTime].filter((part): part is string => Boolean(part));
  return (
    <div className={cx(styles.match, scoreOnly && styles.scoreOnly, centered && !scoreOnly && styles.centered)}>
      {title && !scoreOnly && !centered && <span className={cx(textStyles['label-md'], styles.title)}>{title}</span>}
      <div className={styles.score}>
        {!scoreOnly && shortId && <span className={cx(textStyles['label-sm'], styles.id)}>{shortId}</span>}
        <TeamRow team={team1} opponent={team2} {...rows} />
        <TeamRow team={team2} opponent={team1} {...rows} />
      </div>
      {!scoreOnly && (
        <div className={styles.footer}>
          <span className={cx(textStyles.overline, styles.status, styles[status])}>{matchStatusText[status]}</span>
          {meta.length > 0 && (
            <span className={cx(textStyles.caption, styles.meta)}>
              {meta.map((part) => (
                <span key={part}>{part}</span>
              ))}
            </span>
          )}
        </div>
      )}
    </div>
  );
}
