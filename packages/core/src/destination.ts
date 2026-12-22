// Where a team goes once its results are settled, such as the bracket it plays
// in next, shown beside its name as a Squilp Tag (decision record 0148). A
// destination with an address is a link there; one without, such as
// "Eliminated", is a plain tag. The tone is the app's, never the only cue.
import type { BadgeTone } from '@squilp/core';

/** Where one team goes next. */
export interface TeamDestination {
  /** The words, such as "Gold bracket" or "Eliminated". */
  label: string;
  /**
   * Tag's tone: such as success for the top bracket, info for the next, and neutral for a team that is out.
   * @default neutral
   */
  tone?: BadgeTone;
  /** Where the tag links, such as the bracket's page. Without it, the tag is plain words. */
  href?: string;
}

export const destinationWords = {
  /** What a screen reader calls a destination link, which sits beside the team's name: "Net Gains advances to Gold bracket". */
  advances: (team: string, destination: string) => `${team} advances to ${destination}`,
} as const;
