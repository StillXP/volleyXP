import type { StageFormat } from "./eventFormat";
import { maxTeams, tournamentDays } from "./eventChoices";
import { teamSizeName } from "./eventSummary";
import { formatOf, type EditedFormat } from "./formatEdit";
import { usualTeams } from "./formatPlan";
import type { ScoringRules } from "./matchRules";

/** A format saved to use again: its stages and size, without teams, prizes or courts. */
export interface FormatTemplate {
  name: string;
  teamSize: number;
  entryCap: number;
  days: number;
  stages: StageFormat[];
}
export interface SavedTemplate extends FormatTemplate {
  id: string;
}

/** An event's format with the sizes a template sets. */
export interface SizedFormat extends EditedFormat {
  teamSize: number;
  entryCap: number | null;
  days: number;
}

export const maxTemplateName = 60;

/** The template that saving under this name would replace: names match in any case. */
export const templateNamed = <T extends { name: string }>(templates: T[], name: string) =>
  templates.find((t) => t.name.toLowerCase() === name.trim().toLowerCase());

const rekeyed = (stages: StageFormat[], keyFor: (i: number) => string) => {
  const keys = new Map(stages.map((s, i) => [s.key, keyFor(i)]));
  return stages.map((s) => ({ ...s, key: keys.get(s.key)!, next: s.next.map((l) => ({ ...l, to: keys.get(l.to)! })) }));
};

/** What to save for an event's format. Match formats are written out, as another event has rules of its own. */
export function templateOf(name: string, format: SizedFormat, rules: ScoringRules): FormatTemplate {
  return {
    name: name.trim(),
    teamSize: format.teamSize,
    entryCap: Math.min(maxTeams, Math.max(2, format.entryCap ?? usualTeams)),
    days: format.days,
    stages: rekeyed(format.stages, (i) => `stage-${i + 1}`).map((s) => ({ ...s, matchFormat: formatOf(s, rules) })),
  };
}

/** The most days an event can run in its tournament from the day it starts. */
export const daysLeft = (tournament: Parameters<typeof tournamentDays>[0], firstDay: number) =>
  Math.max(1, (tournamentDays(tournament) ?? 31) - firstDay + 1);

/**
 * Replaces an event's format with a template's, and says what else changed. Teams that have
 * signed up keep their places and their size, and the days are cut to fit the tournament.
 */
export function applyTemplate(
  template: FormatTemplate,
  now: SizedFormat,
  { signed, waiting, mostDays }: { signed: number; waiting: number; mostDays: number },
  newKey: () => string = () => crypto.randomUUID()
): { format: SizedFormat; said: string } {
  const days = Math.min(template.days, mostDays);
  const entryCap = Math.max(template.entryCap, signed);
  const teamSize = signed + waiting > 0 ? now.teamSize : template.teamSize;
  const movedUp = Math.min(waiting, entryCap - signed);
  const said = [
    `${template.name} applied.`,
    now.stages.length > 0 && "Undo brings back the old format.",
    teamSize !== template.teamSize && `The event stayed ${teamSizeName(teamSize).toLowerCase()}, since teams have signed up.`,
    entryCap > template.entryCap ? `The limit is ${entryCap} teams, since that many have signed up.`
      : signed + waiting > 0 ? entryCap !== now.entryCap && `The limit is now ${entryCap} teams.`
      : (entryCap !== now.entryCap || teamSize !== now.teamSize) && `The event is now ${teamSizeName(teamSize).toLowerCase()}, with up to ${entryCap} teams.`,
    movedUp > 0 && `${movedUp === 1 ? "1 team" : `${movedUp} teams`} moved up from the waitlist.`,
    days < template.days && `Its ${template.days} days became ${days}, to fit the tournament.`,
  ].filter(Boolean).join(" ");
  const stages = rekeyed(template.stages, newKey).map((s) => ({ ...s, day: Math.min(s.day, days) }));
  return { format: { stages, courts: [], teamSize, entryCap, days }, said };
}
