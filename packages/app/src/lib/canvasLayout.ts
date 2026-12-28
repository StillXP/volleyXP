/** A stage's card, before it has a place. */
export interface CanvasNode {
  id: string;
  /** Cards with the same number share a column, and lower numbers go further left. */
  column: number;
  width: number;
  height: number;
}

export interface CanvasLink {
  from: string;
  to: string;
  label: string;
}

export interface PlacedNode extends CanvasNode {
  x: number;
  y: number;
}

export interface PlacedLink extends CanvasLink {
  path: string;
  /** The middle of its label. */
  x: number;
  y: number;
}

export interface CanvasLayout {
  nodes: PlacedNode[];
  links: PlacedLink[];
  /** The corners of everything placed. */
  bounds: { left: number; top: number; right: number; bottom: number };
}

const BETWEEN_COLUMNS = 120;
const SLOT = 36; // room for a line that passes through a column

interface Item extends PlacedNode {
  /** The column's right edge, where lines leave the cards above and below a wide one. */
  right: number;
  /** Set for the empty slot of a link passing through. */
  link?: CanvasLink;
}

/**
 * Places cards in columns, each centered and ordered to follow the cards that feed it, so
 * lines cross as little as they can. A link that skips a column gets an empty slot in it,
 * so it runs between the cards and not behind them.
 */
export function layoutCanvas(cards: CanvasNode[], links: CanvasLink[]): CanvasLayout {
  const columns = [...new Set(cards.map((c) => c.column))].sort((a, b) => a - b);
  const items: Item[] = cards.map((c) => ({ ...c, x: 0, y: 0, right: 0 }));
  const cardOf = (id: string) => items.find((i) => !i.link && i.id === id);
  for (const link of links) {
    const [from, to] = [cardOf(link.from), cardOf(link.to)];
    if (!from || !to) continue;
    for (let c = columns.indexOf(from.column) + 1; c < columns.indexOf(to.column); c++) {
      items.push({ id: `${link.from}>${link.to}`, column: columns[c]!, width: 0, height: SLOT, x: 0, y: 0, right: 0, link });
    }
  }
  const slots = (link: CanvasLink) => items.filter((i) => i.link === link).sort((a, b) => a.column - b.column);
  const middle = (i: Item) => i.y + i.height / 2;

  let x = 0;
  for (const column of columns) {
    const inColumn = items.filter((i) => i.column === column);
    const order = new Map(
      inColumn.map((item) => {
        const arriving = item.link ? [item.link] : links.filter((l) => l.to === item.id);
        const from = arriving.flatMap((l) => {
          const last = slots(l).filter((s) => s.column < column).at(-1) ?? cardOf(l.from);
          // Links from one card keep their own order: 1st and 2nd over 3rd and 4th.
          return last ? [middle(last) + links.filter((o) => o.from === l.from).indexOf(l) * 4] : [];
        });
        return [item, from.length > 0 ? from.reduce((a, b) => a + b) / from.length : 0];
      })
    );
    inColumn.sort((a, b) => order.get(a)! - order.get(b)!);
    const gap = inColumn.length > 5 ? 28 : 70;
    const width = Math.max(...inColumn.map((i) => i.width));
    let y = -(inColumn.reduce((sum, i) => sum + i.height, 0) + gap * (inColumn.length - 1)) / 2;
    for (const item of inColumn) {
      Object.assign(item, { x, y, right: x + width });
      y += item.height + gap;
    }
    x += width + BETWEEN_COLUMNS;
  }

  // Lines into one card arrive side by side, in the order of the cards they come from.
  const arrival = new Map<CanvasLink, number>();
  for (const card of items.filter((i) => !i.link)) {
    const into = links.filter((l) => l.to === card.id && cardOf(l.from));
    into.sort((a, b) => middle(slots(a).at(-1) ?? cardOf(a.from)!) - middle(slots(b).at(-1) ?? cardOf(b.from)!));
    into.forEach((l, i) => arrival.set(l, (i - (into.length - 1) / 2) * Math.min(18, (card.height - 24) / into.length)));
  }

  const placed = links.flatMap((link): PlacedLink[] => {
    const [from, to] = [cardOf(link.from), cardOf(link.to)];
    if (!from || !to) return [];
    const y1 = middle(from);
    const stops = [...slots(link).map((s) => ({ x: s.x, y: middle(s), leave: s.right })), { x: to.x - 2, y: middle(to) + arrival.get(link)!, leave: 0 }];
    let path = `M${from.x + from.width} ${y1}`;
    let [atX, atY] = [from.right, y1];
    for (const stop of stops) {
      const bend = Math.max(50, (stop.x - atX) / 2);
      path += `H${atX}C${atX + bend} ${atY} ${stop.x - bend} ${stop.y} ${stop.x} ${stop.y}`;
      [atX, atY] = [stop.leave, stop.y];
    }
    // The label sits on the first curve: half way, or nearer its start when that is long.
    const first = stops[0]!;
    const bend = Math.max(50, (first.x - from.right) / 2);
    const t = first.x - from.right > 300 ? 0.18 : 0.5;
    const u = 1 - t;
    return [{
      ...link,
      path,
      x: u ** 3 * from.right + 3 * u * u * t * (from.right + bend) + 3 * u * t * t * (first.x - bend) + t ** 3 * first.x + 4,
      y: (u ** 3 + 3 * u * u * t) * y1 + (3 * u * t * t + t ** 3) * first.y,
    }];
  });

  const nodes = items.filter((i) => !i.link).map(({ right: _right, link: _link, ...node }) => node);
  return {
    nodes,
    links: placed,
    bounds: {
      left: Math.min(0, ...nodes.map((n) => n.x)),
      top: Math.min(0, ...nodes.map((n) => n.y)),
      right: Math.max(0, ...nodes.map((n) => n.x + n.width)),
      bottom: Math.max(0, ...nodes.map((n) => n.y + n.height)),
    },
  };
}
