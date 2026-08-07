"use client";

import { useMemo, useState } from "react";
import { VitrineCase } from "@/app/salon/[place_id]/dashboard/VitrineCase";
import type { VitrineFlavour } from "@/app/salon/[place_id]/dashboard/FlavourBoard";
import {
  moveFlavour,
  repositionUpdates,
  sortVitrineFlavours,
  VITRINE_SORT_MODES,
  type VitrineSortMode,
} from "@/src/lib/vitrine-order";

const SORT_LABELS: Record<VitrineSortMode, string> = {
  created: "Date added",
  name: "Name",
  custom: "Custom",
};

/** Enough tubs, tokens and tags to judge a real board rather than a single tub. */
const SEED: VitrineFlavour[] = [
  ["Strawberry", "strawberry-pink", null, null, true, false, true],
  ["Chocolate", "chocolate-brown", null, null, false, false, false],
  ["Mango", "mango-yellow", null, null, false, true, false],
  ["Pistachio", "pistachio-green", null, "pistachio-pieces", false, true, true],
  ["Blueberry", "blueberry-purple", null, null, true, false, false],
  ["Stracciatella", "cream", "chocolate-swirl", "choc-shards", false, false, false],
  ["Banana", "banana-yellow", null, null, false, false, false],
  ["Vanilla", "cream", null, null, false, false, false],
  ["Mint", "mint-green", "chocolate-swirl", null, false, false, true],
  ["Cookie Dough", "cookies-cream", "caramel-swirl", "cookie-crumb", false, false, false],
  ["Amarena", "cream", "raspberry-ripple", "fruit-chunks-red", true, true, false],
].map((row, i) => {
  const [name, base, drizzle, crumble, isExclusive, isBrandNew, isVegan] = row as [
    string, string, string | null, string | null, boolean, boolean, boolean,
  ];
  return {
    id: `dev-${i}`,
    salon_place_id: "dev",
    name,
    colour: "#A8C5A0",
    // Two start life in the back so both cases have something in them.
    is_visible: i !== 5 && i !== 10,
    display_started_at: null,
    total_display_seconds: 0,
    is_exclusive: isExclusive,
    is_brand_new: isBrandNew,
    is_vegan: isVegan,
    created_at: new Date(Date.UTC(2026, 0, 1 + i)).toISOString(),
    display_position: i + 1,
    base_token: base,
    drizzle_token: drizzle,
    crumble_token: crumble,
  } satisfies VitrineFlavour;
});

/**
 * Dev-only harness for the two-case vitrine. The real board needs an owner
 * session and real rows, so there was no way to exercise sort switching, the
 * add tile or drag reordering without polluting a live salon.
 */
export function DevVitrineHarness() {
  const [flavours, setFlavours] = useState<VitrineFlavour[]>(SEED);
  const [sortMode, setSortMode] = useState<VitrineSortMode>("created");
  const [lastAction, setLastAction] = useState<string>("—");

  const onDisplay = useMemo(
    () => sortVitrineFlavours(flavours.filter((f) => f.is_visible), sortMode),
    [flavours, sortMode],
  );
  const inTheBack = useMemo(
    () => sortVitrineFlavours(flavours.filter((f) => !f.is_visible), sortMode),
    [flavours, sortMode],
  );

  function reorder(fromId: string, toId: string, within: VitrineFlavour[]) {
    const next = moveFlavour(within, fromId, toId);
    if (next === within) return;
    const positionById = new Map(
      repositionUpdates(next).map((u) => [u.id, u.display_position]),
    );
    setFlavours((prev) =>
      prev.map((f) =>
        positionById.has(f.id) ? { ...f, display_position: positionById.get(f.id)! } : f,
      ),
    );
    setLastAction(`reordered ${fromId} onto ${toId}`);
  }

  /** Mirrors FlavourBoard: switching to custom freezes whatever is on screen. */
  function changeSortMode(mode: VitrineSortMode) {
    if (mode === "custom") {
      const positionById = new Map(
        repositionUpdates([...onDisplay, ...inTheBack]).map((u) => [u.id, u.display_position]),
      );
      setFlavours((prev) =>
        prev.map((f) =>
          positionById.has(f.id) ? { ...f, display_position: positionById.get(f.id)! } : f,
        ),
      );
    }
    setSortMode(mode);
  }

  function toggle(f: VitrineFlavour) {
    setFlavours((prev) =>
      prev.map((x) => (x.id === f.id ? { ...x, is_visible: !x.is_visible } : x)),
    );
    setLastAction(`${f.is_visible ? "took off" : "put on"} display: ${f.name}`);
  }

  return (
    <main className="mx-auto max-w-3xl px-4 py-8">
      <h1 className="font-serif text-xl font-semibold text-zinc-900 dark:text-zinc-50">
        Vitrine cases — dev harness
      </h1>
      <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
        Tapping a tub logs an action instead of opening the builder. Switch to Custom to drag.
      </p>

      <div className="mt-4 flex items-center gap-2">
        <span className="text-xs font-medium text-zinc-400">Order</span>
        <div className="flex items-center gap-0.5 rounded-full bg-zinc-100 p-0.5 dark:bg-zinc-800">
          {VITRINE_SORT_MODES.map((mode) => (
            <button
              key={mode}
              type="button"
              onClick={() => changeSortMode(mode)}
              aria-pressed={sortMode === mode}
              className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
                sortMode === mode
                  ? "bg-[color:var(--brand-primary)] text-[color:var(--text-inverse)]"
                  : "text-zinc-500 hover:text-zinc-700 dark:text-zinc-400"
              }`}
            >
              {SORT_LABELS[mode]}
            </button>
          ))}
        </div>
      </div>

      <p className="mt-2 text-xs text-zinc-400">
        Last action: <span className="font-mono">{lastAction}</span>
      </p>

      <div className="mt-4 flex flex-col gap-3">
        <VitrineCase
          title="On display"
          hint="Visible to visitors"
          flavours={onDisplay}
          seed="dev-vitrine"
          onEdit={(f) => toggle(f)}
          onAdd={() => setLastAction("add tile tapped")}
          onReorder={
            sortMode === "custom" ? (from, to) => reorder(from, to, onDisplay) : undefined
          }
          emptyLabel="Nothing on display yet."
        />
        <VitrineCase
          title="In the back"
          hint="Hidden from visitors"
          flavours={inTheBack}
          seed="dev-vitrine-back"
          muted
          onEdit={(f) => toggle(f)}
          onReorder={
            sortMode === "custom" ? (from, to) => reorder(from, to, inTheBack) : undefined
          }
          emptyLabel="Nothing put away — everything you have is on display."
        />
      </div>
    </main>
  );
}
