import styles from "./event.module.css";

export type FormatChoice = "multi" | "bracket" | "pools" | "template";

type Bar = [x: number, y: number, width?: number, height?: number, radius?: number];
const pictures: Record<FormatChoice, { lines?: string; bars: Bar[] }> = {
  multi: {
    lines: "M34 31.5H46M39.5 12.5V51.5M39.5 12.5H47M39.5 51.5H47M73 12.5H87M73 51.5H87M80.5 12.5V31.5H87M113 12.5H120.5V51.5H113M113 31.5H126",
    bars: ([[8, 25], [47, 6], [47, 45], [87, 6], [87, 25], [87, 45], [126, 25]] as const).map(([x, y]) => [x, y, 26, 13, 3]),
  },
  bracket: {
    lines: "M60 8.5H65.5V24.5H60M65 16.5H70M60 40.5H65.5V56.5H60M65 48.5H70M90 16.5H95.5V48.5H90M95 32.5H100",
    bars: [[40, 6], [40, 22], [40, 38], [40, 54], [70, 14], [70, 46], [100, 30]],
  },
  pools: { bars: [54, 80].flatMap((x) => [6, 36].flatMap((y) => [0, 8, 16].map((down): Bar => [x, y + down]))) },
  template: { lines: "M71 25H74V45H71M74 35H77", bars: [[59, 23, 12], [59, 43, 12], [77, 33, 12]] },
};

/** A small drawing of a format, beside the words that say the same. */
export function FormatPicture({ of }: { of: FormatChoice }) {
  const { lines, bars } = pictures[of];
  return (
    <svg viewBox="0 0 160 64" aria-hidden="true" className={styles.picture}>
      {of === "template" ? <><rect x="62" y="6" width="44" height="44" rx="5" className={styles.sheet} /><rect x="52" y="14" width="44" height="44" rx="5" className={styles.sheet} /></> : null}
      {lines ? <path d={lines} className={styles.lines} /> : null}
      {bars.map(([x, y, width = 20, height = 4, radius = 0]) => <rect key={`${x} ${y}`} x={x} y={y} width={width} height={height} rx={radius} className={styles.bars} />)}
    </svg>
  );
}
