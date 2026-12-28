// A team's crest and name, as every VolleyXP page shows it (decision record
// 0125). The crest is Squilp's square Avatar, so a team without one shows its
// initials.

export const teamIdentitySizes = ['sm', 'md', 'lg'] as const;
export type TeamIdentitySize = (typeof teamIdentitySizes)[number];

/** The props TeamIdentity has on every platform. */
export interface TeamIdentityProps {
  /** The team's name, such as "Lopez/Reyes" or "Net Gains VC". */
  name: string;
  /** The crest's address. Without it, or when it fails to load, the crest shows the team's initials. */
  crest?: string;
  /** A line under the name, such as the seed, the club or the division. */
  detail?: string;
  /**
   * The size: the crest follows Avatar's sizes and the name the label text styles.
   * @default md
   */
  size?: TeamIdentitySize;
  /** Where the team's page is. With it, the crest and name are one link. */
  href?: string;
  /** Called when the team is pressed. Without href, the crest and name are one button. */
  onPress?: () => void;
}

/** The words a crest takes its initials from: "Novak Bell" for "Novak/Bell", and "Kim Lopez" for "Kim/Lopez +4". */
export const crestWords = (name: string) => name.replace(/ \+\d+$/, '').replace(/\//g, ' ').trim() || name;
