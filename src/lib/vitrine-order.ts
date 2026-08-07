/**
 * Ordering rules for a salon's vitrine.
 *
 * There is exactly one order, and it is what visitors see — the sort mode is
 * stored on the salon rather than being a private dashboard view, so an owner
 * who sorts by name has rearranged the actual shop window. `display_position`
 * only means anything in `custom`.
 */

export const VITRINE_SORT_MODES = ["created", "name", "custom"] as const;
export type VitrineSortMode = (typeof VITRINE_SORT_MODES)[number];

/**
 * Alphabetical, because that is what the public salon page did before this
 * setting existed — it hard-coded .order("input_name"). Defaulting to anything
 * else silently rearranges every existing salon's shop window on deploy.
 * Mirrors the column default set in migration 042.
 */
export const DEFAULT_VITRINE_SORT_MODE: VitrineSortMode = "name";

export function isVitrineSortMode(value: unknown): value is VitrineSortMode {
  return (
    typeof value === "string" &&
    (VITRINE_SORT_MODES as readonly string[]).includes(value)
  );
}

/** The subset of a vitrine flavour this module needs to order a list. */
export type OrderableFlavour = {
  id: string;
  name: string;
  created_at?: string | null;
  display_position?: number | null;
};

/**
 * Order a list for display. Always returns a new array — callers render straight
 * from this, so mutating the input would fight React.
 *
 * Rows with no `display_position` sort after those that have one; a board only
 * ends up mixed if a flavour was inserted by something that skipped the column.
 */
export function sortVitrineFlavours<T extends OrderableFlavour>(
  flavours: T[],
  mode: VitrineSortMode,
): T[] {
  const copy = [...flavours];

  if (mode === "name") {
    return copy.sort((a, b) =>
      a.name.localeCompare(b.name, undefined, { sensitivity: "base" }),
    );
  }

  if (mode === "custom") {
    return copy.sort((a, b) => {
      const ap = a.display_position;
      const bp = b.display_position;
      if (ap == null && bp == null) return byCreatedAt(a, b);
      if (ap == null) return 1;
      if (bp == null) return -1;
      if (ap !== bp) return ap - bp;
      return byCreatedAt(a, b);
    });
  }

  return copy.sort(byCreatedAt);
}

function byCreatedAt(a: OrderableFlavour, b: OrderableFlavour): number {
  const at = a.created_at ? Date.parse(a.created_at) : Number.NaN;
  const bt = b.created_at ? Date.parse(b.created_at) : Number.NaN;
  const aValid = Number.isFinite(at);
  const bValid = Number.isFinite(bt);
  if (aValid && bValid && at !== bt) return at - bt;
  // Undated rows go last, then id keeps it deterministic across renders.
  if (aValid !== bValid) return aValid ? -1 : 1;
  return a.id.localeCompare(b.id);
}

/**
 * Move `fromId` to the slot currently held by `toId`, returning the new order.
 * Unknown ids are a no-op rather than an error — a drop can land on something
 * that was removed by another tab mid-drag.
 */
export function moveFlavour<T extends OrderableFlavour>(
  ordered: T[],
  fromId: string,
  toId: string,
): T[] {
  const from = ordered.findIndex((f) => f.id === fromId);
  const to = ordered.findIndex((f) => f.id === toId);
  if (from === -1 || to === -1 || from === to) return ordered;

  const next = [...ordered];
  const [moved] = next.splice(from, 1);
  next.splice(to, 0, moved);
  return next;
}

/**
 * Renumber a list to 1..n so positions stay dense after a move or a delete.
 * Returns only the rows whose position actually changed, so the caller writes
 * the minimum number of updates.
 */
export function repositionUpdates<T extends OrderableFlavour>(
  ordered: T[],
): { id: string; display_position: number }[] {
  const updates: { id: string; display_position: number }[] = [];
  ordered.forEach((flavour, index) => {
    const position = index + 1;
    if (flavour.display_position !== position) {
      updates.push({ id: flavour.id, display_position: position });
    }
  });
  return updates;
}

/** Position for a newly added flavour: the end of the case. */
export function nextDisplayPosition(flavours: OrderableFlavour[]): number {
  return (
    flavours.reduce(
      (max, f) => (f.display_position != null && f.display_position > max ? f.display_position : max),
      0,
    ) + 1
  );
}

/**
 * The bookkeeping behind putting a flavour on display or taking it off.
 *
 * `is_visible` is not a plain flag: `display_started_at` opens a session and
 * `total_display_seconds` accumulates closed ones, and the dashboard's analytics
 * read both. Anything that changes visibility — the old eye toggle, dragging
 * between cases, the edit sheet — has to go through here or the display-time
 * numbers quietly stop adding up.
 */
/** Opening a session doesn't touch the accumulated total, so it doesn't return one. */
export type OpenedSession = {
  is_visible: true;
  display_started_at: string;
};

export type ClosedSession = {
  is_visible: false;
  display_started_at: null;
  total_display_seconds: number;
};

/** `nowIso` is injectable for tests; callers in components should omit it. */
export function openDisplaySession(nowIso: string = new Date().toISOString()): OpenedSession {
  return { is_visible: true, display_started_at: nowIso };
}

/**
 * Accumulate the running session into the stored total and close it.
 * A row that was visible without a start time contributes nothing rather than
 * counting from the epoch.
 */
export function closeDisplaySession(
  flavour: { display_started_at: string | null; total_display_seconds: number | null },
  nowMs: number = Date.now(),
): ClosedSession {
  const started = flavour.display_started_at;
  const elapsed = started
    ? Math.max(0, Math.floor((nowMs - Date.parse(started)) / 1000))
    : 0;
  const base = Number(flavour.total_display_seconds ?? 0);
  return {
    is_visible: false,
    display_started_at: null,
    total_display_seconds: (Number.isFinite(base) ? base : 0) + elapsed,
  };
}
