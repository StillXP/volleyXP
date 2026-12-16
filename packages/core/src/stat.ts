// One figure with its label, such as a team's matches won (decision record
// 0126). A promotion candidate: nothing in it is volleyball's own.

export const statChangeTones = ['positive', 'negative', 'neutral'] as const;
export type StatChangeTone = (typeof statChangeTones)[number];

/** How the figure has moved, written out so it never relies on color. */
export interface StatChange {
  /** What is shown, with its sign, such as "+3 since last week". */
  text: string;
  /** What a screen reader says, when the text reads badly, such as "up 3 since last week". */
  label?: string;
  /**
   * positive in color.text.success, negative in color.text.danger, neutral muted. A rise is not always good: a lower rank number is better.
   * @default neutral
   */
  tone?: StatChangeTone;
}

/** The props StatTile has on every platform. */
export interface StatTileProps {
  /** What the figure counts, such as "Matches won". */
  label: string;
  /** The figure, formatted, such as "9" or "2.50". Use the formatting helpers for records and ratios. */
  value: string | number;
  /** What a screen reader says for the figure, when it reads badly, such as "7 wins, 2 losses" for "7–2". */
  valueLabel?: string;
  /** A line under the figure, such as "of 12 played". */
  detail?: string;
  /** How the figure has moved. */
  change?: StatChange;
  /** Makes the tile one link, as Card does. */
  href?: string;
  /** Called when the tile is pressed. Without href, the tile is one button. */
  onPress?: () => void;
}

/** What a screen reader says for a tile, the label and figure read together: "Matches won: 9, of 12 played, up 3 since last week". */
export function describeStat({ label, value, valueLabel, detail, change }: Pick<StatTileProps, 'label' | 'value' | 'valueLabel' | 'detail' | 'change'>): string {
  return [`${label}: ${valueLabel ?? value}`, detail, change && (change.label ?? change.text)].filter(Boolean).join(', ');
}
