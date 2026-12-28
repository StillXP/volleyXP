import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";

interface Box {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

const least = 0.08;
const most = 2;
const clamp = (n: number, low: number, high: number) => Math.max(low, Math.min(high, n));

/**
 * Moves and zooms a world of things inside a window onto it: by dragging, the wheel or a
 * trackpad, two fingers, the arrow keys, and plus and minus. Positions in the world are in
 * sixteenths of a rem, so it grows with the reader's text size. The world's transform is
 * set directly, as drawing every card again for each step of a drag would be slow.
 */
export function usePanZoom(bounds: Box) {
  const frame = useRef<HTMLDivElement>(null);
  const world = useRef<HTMLDivElement>(null);
  const view = useRef({ x: 0, y: 0, zoom: 1 });
  /** Whether someone has moved it, after which a new size leaves it where it is. */
  const moved = useRef(false);
  const [percent, setPercent] = useState(100);
  const box = useRef(bounds);
  box.current = bounds;

  const unit = () => parseFloat(getComputedStyle(document.documentElement).fontSize) / 16 || 1;
  const place = useCallback((smooth = false) => {
    const { x, y, zoom } = view.current;
    if (!frame.current || !world.current) return;
    world.current.toggleAttribute("data-smooth", smooth);
    world.current.style.transform = `translate(${x}px, ${y}px) scale(${zoom})`;
    frame.current.style.backgroundPosition = `${x}px ${y}px`;
    setPercent(Math.round(zoom * 100));
  }, []);

  /** Shows everything, no larger than a little over full size. */
  const fit = useCallback(() => {
    const { clientWidth: width, clientHeight: height } = frame.current ?? { clientWidth: 0, clientHeight: 0 };
    if (width < 50) return;
    const u = unit();
    const { left, top, right, bottom } = box.current;
    const [w, h] = [Math.max(1, (right - left) * u), Math.max(1, (bottom - top) * u)];
    // The buttons along the bottom keep a strip to themselves.
    const zoom = clamp(Math.min(1.1, (width - 64) / w, (height - 170) / h), least, most);
    view.current = { zoom, x: (width - w * zoom) / 2 - left * u * zoom, y: (height - 60 - h * zoom) / 2 - top * u * zoom };
    moved.current = false;
    place(true);
  }, [place]);

  /** Zooms about a point in the window, or its middle. */
  const zoomTo = useCallback((next: number, px?: number, py?: number, smooth = false) => {
    if (!frame.current) return;
    const x = px ?? frame.current.clientWidth / 2;
    const y = py ?? frame.current.clientHeight / 2;
    const { x: vx, y: vy, zoom: old } = view.current;
    const zoom = clamp(next, least, most);
    view.current = { zoom, x: x - ((x - vx) / old) * zoom, y: y - ((y - vy) / old) * zoom };
    moved.current = true;
    place(smooth);
  }, [place]);
  const zoomBy = useCallback((times: number) => zoomTo(view.current.zoom * times, undefined, undefined, true), [zoomTo]);

  const moveBy = useCallback((dx: number, dy: number, smooth = false) => {
    view.current = { ...view.current, x: view.current.x + dx, y: view.current.y + dy };
    moved.current = true;
    place(smooth);
  }, [place]);

  /** Brings a card into the window, if any of it is outside. */
  const reveal = useCallback((card: { x: number; y: number; width: number; height: number }) => {
    if (!frame.current) return;
    const { clientWidth: width, clientHeight: height } = frame.current;
    const scale = unit() * view.current.zoom;
    const [left, top] = [card.x * scale + view.current.x, card.y * scale + view.current.y];
    const [right, bottom] = [left + card.width * scale, top + card.height * scale];
    const edge = 40;
    let dx = right > width - edge ? width - edge - right : 0;
    if (left + dx < edge) dx = edge - left;
    let dy = bottom > height - 80 ? height - 80 - bottom : 0;
    if (top + dy < edge) dy = edge - top;
    if (dx || dy) moveBy(dx, dy, true);
  }, [moveBy]);

  /** After the cards change: fits them all again, or once someone has moved it, only brings this one into view. */
  const settle = useCallback((card?: { x: number; y: number; width: number; height: number }) => {
    if (!moved.current) fit();
    else if (card) reveal(card);
  }, [fit, reveal]);

  /** Where a point on the screen is in the world. */
  const toWorld = useCallback((clientX: number, clientY: number) => {
    const { left, top } = frame.current!.getBoundingClientRect();
    const scale = unit() * view.current.zoom;
    return { x: (clientX - left - view.current.x) / scale, y: (clientY - top - view.current.y) / scale };
  }, []);

  /** Centers a card as large as it reads well, and no larger than fits. */
  const focusOn = useCallback((card: { x: number; y: number; width: number; height: number }) => {
    if (!frame.current) return;
    const { clientWidth: width, clientHeight: height } = frame.current;
    const u = unit();
    const zoom = Math.max(0.5, Math.min(1, (width - 80) / (card.width * u), (height - 120) / (card.height * u)));
    view.current = { zoom, x: (width - card.width * u * zoom) / 2 - card.x * u * zoom, y: Math.max(24, (height - 60 - card.height * u * zoom) / 2) - card.y * u * zoom };
    moved.current = true;
    place(true);
  }, [place]);

  /** Keeps a card where it is in the window while everything around it moves. */
  const holdStill = useCallback((before: { x: number; y: number }, after: { x: number; y: number }) => {
    const scale = unit() * view.current.zoom;
    moveBy((before.x - after.x) * scale, (before.y - after.y) * scale);
  }, [moveBy]);

  // Fits before the first paint, and again when the window changes size until it is moved.
  useLayoutEffect(() => {
    fit();
    const seen = new ResizeObserver(() => { if (!moved.current) fit(); });
    if (frame.current) seen.observe(frame.current);
    return () => seen.disconnect();
  }, [fit]);

  useEffect(() => {
    const node = frame.current;
    if (!node) return;
    const fingers = new Map<number, { x: number; y: number }>();
    let drag: { x: number; y: number; vx: number; vy: number; on: boolean } | null = null;
    let pinch: { apart: number; zoom: number } | null = null;
    let dragged = false;
    const apart = () => {
      const [a, b] = [...fingers.values()] as [{ x: number; y: number }, { x: number; y: number }];
      return { distance: Math.hypot(a.x - b.x, a.y - b.y), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    };
    const down = (e: PointerEvent) => {
      // Whatever is pressed now, the last drag is over.
      if (fingers.size === 0) dragged = false;
      if (e.button || (e.target as Element).closest("[data-canvas-tools], [popover]")) return;
      fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (fingers.size === 1) drag = { x: e.clientX, y: e.clientY, vx: view.current.x, vy: view.current.y, on: false };
      if (fingers.size === 2) {
        dragged = true;
        pinch = { apart: apart().distance, zoom: view.current.zoom };
        drag = null;
      }
    };
    const move = (e: PointerEvent) => {
      if (!fingers.has(e.pointerId)) return;
      fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pinch && fingers.size === 2) {
        const now = apart();
        const { left, top } = node.getBoundingClientRect();
        zoomTo((pinch.zoom * now.distance) / pinch.apart, now.x - left, now.y - top);
      } else if (drag) {
        // A small wobble is still a click. Past that it's a drag, even from a card.
        if (!drag.on) {
          if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) <= 4) return;
          drag.on = dragged = true;
          node.setPointerCapture(e.pointerId);
          node.setAttribute("data-dragging", "");
        }
        view.current = { ...view.current, x: drag.vx + e.clientX - drag.x, y: drag.vy + e.clientY - drag.y };
        moved.current = true;
        place();
      }
    };
    const up = (e: PointerEvent) => {
      fingers.delete(e.pointerId);
      if (fingers.size < 2) pinch = null;
      if (fingers.size === 0) {
        drag = null;
        node.removeAttribute("data-dragging");
      }
    };
    // The click at the end of a drag isn't meant for what's under it.
    const click = (e: MouseEvent) => {
      if (!dragged || !e.detail) return;
      dragged = false;
      e.stopPropagation();
      e.preventDefault();
    };
    const wheel = (e: WheelEvent) => {
      if ((e.target as Element).closest("[popover]")) return;
      e.preventDefault();
      const { left, top } = node.getBoundingClientRect();
      if (e.ctrlKey || e.metaKey) zoomTo(view.current.zoom * Math.exp(-clamp(e.deltaY, -60, 60) * 0.008), e.clientX - left, e.clientY - top);
      else moveBy(-(e.shiftKey ? e.deltaY : e.deltaX), e.shiftKey ? 0 : -e.deltaY);
    };
    const key = (e: KeyboardEvent) => {
      if (e.target !== node || e.ctrlKey || e.metaKey || e.altKey) return;
      const step = { ArrowLeft: [60, 0], ArrowRight: [-60, 0], ArrowUp: [0, 60], ArrowDown: [0, -60] }[e.key];
      if (step) {
        e.preventDefault();
        moveBy(step[0]!, step[1]!, true);
      } else if (e.key === "+" || e.key === "=") zoomBy(1.25);
      else if (e.key === "-") zoomBy(1 / 1.25);
    };
    node.addEventListener("pointerdown", down);
    node.addEventListener("pointermove", move);
    node.addEventListener("pointerup", up);
    node.addEventListener("pointercancel", up);
    node.addEventListener("click", click, true);
    node.addEventListener("wheel", wheel, { passive: false });
    node.addEventListener("keydown", key);
    return () => {
      node.removeEventListener("pointerdown", down);
      node.removeEventListener("pointermove", move);
      node.removeEventListener("pointerup", up);
      node.removeEventListener("pointercancel", up);
      node.removeEventListener("click", click, true);
      node.removeEventListener("wheel", wheel);
      node.removeEventListener("keydown", key);
    };
  }, [moveBy, place, zoomBy, zoomTo]);

  return { frame, world, percent, fit, zoomBy, reveal, focusOn, holdStill, settle, toWorld };
}
