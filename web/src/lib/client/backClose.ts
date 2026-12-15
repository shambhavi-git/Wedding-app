"use client";

import { useLayoutEffect, useRef } from "react";

/**
 * Android's Back button (and the iOS edge swipe) must close the sheet, camera
 * or photo that is open and leave the page behind it where it is.
 *
 * Opening an overlay pushes one history entry for it: same URL, marked with its
 * depth (`__ov`) and the depth of the page entry beneath it (`__ovb`). Back then
 * lands on the entry below and we close the overlay.
 *
 * Closing an overlay by tapping never touches the history (stepping back there
 * would race with a navigation that follows, e.g. a sheet that saves and then
 * opens another page). Its entry is simply left behind as a "dead" entry, and a
 * later Back skips over dead entries so one press still does what the person
 * expects:
 *   - Back while on a dead entry leaves the page (skips the dead entries and the
 *     page's own entry),
 *   - Back from another page onto a dead entry returns to the page (skips the
 *     dead entries only).
 *
 * Our own popstate events are swallowed (capture phase) so Next's router never
 * mistakes them for a page change; the final landing is left to Next.
 */
type Entry = { depth: number; base: number; close: () => void };

const stack: Entry[] = [];
let curDepth = 0; // overlay depth of the history entry we are on
let skipNext = false; // the next popstate is the landing of a hop of ours
let installed = false;

const depthOf = (s: unknown) => (s && typeof s === "object" && typeof (s as { __ov?: unknown }).__ov === "number" ? (s as { __ov: number }).__ov : 0);
const baseOf = (s: unknown) => (s && typeof s === "object" && typeof (s as { __ovb?: unknown }).__ovb === "number" ? (s as { __ovb: number }).__ovb : 0);
const alive = (d: number) => stack.some((x) => x.depth === d);

function onPop(e: PopStateEvent) {
  const left = curDepth;
  const d = depthOf(e.state);
  curDepth = d;
  if (skipNext) {
    skipNext = false;
    return; // the landing of a hop: Next handles it
  }
  // Back over overlays that are still open: close them, stay on the page.
  const closing = stack.filter((x) => x.depth > d);
  if (closing.length) {
    e.stopImmediatePropagation();
    for (const c of closing.reverse()) {
      stack.splice(stack.indexOf(c), 1);
      c.close();
    }
    return;
  }
  const b = baseOf(e.state);
  if (left > 0 && !alive(left) && d < left) {
    // Back from an entry whose overlay is already closed: leave the page.
    e.stopImmediatePropagation();
    skipNext = true;
    history.go(-(d - baseOf(e.state) + 1));
  } else if (d > 0 && !alive(d) && d > b) {
    // Arrived (from another page) on a dead entry: carry on to the page's own entry.
    e.stopImmediatePropagation();
    skipNext = true;
    history.go(-(d - b));
  }
}

function install() {
  if (installed || typeof window === "undefined") return;
  installed = true;
  curDepth = depthOf(history.state);
  window.addEventListener("popstate", onPop, { capture: true });
  // Keep track of the entry we are on when Next pushes or replaces its own.
  for (const k of ["pushState", "replaceState"] as const) {
    const orig = history[k].bind(history);
    history[k] = (...a: Parameters<History["pushState"]>) => {
      curDepth = depthOf(a[0]);
      orig(...a);
    };
  }
}
install();

function claim(close: () => void): Entry {
  install();
  const s = history.state ?? {};
  const entry: Entry = { depth: curDepth + 1, base: stack.length ? stack[0].base : typeof s.__ovb === "number" ? s.__ovb : curDepth, close };
  stack.push(entry);
  history.pushState({ ...s, __ov: entry.depth, __ovb: entry.base }, "");
  return entry;
}

function release(entry: Entry) {
  const i = stack.indexOf(entry);
  if (i >= 0) stack.splice(i, 1); // already closed by Back otherwise; the entry stays behind as a dead one
}

/** Call in anything that overlays the page: Back closes it instead of leaving the page. */
export function useBackClose(open: boolean, onClose: () => void) {
  const ref = useRef(onClose);
  useLayoutEffect(() => {
    ref.current = onClose;
  });
  useLayoutEffect(() => {
    if (!open) return;
    const entry = claim(() => ref.current());
    return () => release(entry);
  }, [open]);
}
