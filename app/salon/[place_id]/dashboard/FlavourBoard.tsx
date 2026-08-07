"use client";

import { createClient } from "@/src/lib/supabase/client";
import {
  closeDisplaySession,
  DEFAULT_VITRINE_SORT_MODE,
  moveFlavour,
  nextDisplayPosition,
  openDisplaySession,
  repositionUpdates,
  sortVitrineFlavours,
  VITRINE_SORT_MODES,
  type VitrineSortMode,
} from "@/src/lib/vitrine-order";
import { useEffect, useMemo, useState } from "react";
import { FlavourBuilderModal } from "./FlavourBuilderModal";
import { VitrineCase } from "./VitrineCase";

const DEFAULT_HEX = "#A8C5A0";

export type VitrineFlavour = {
  id: string;
  salon_place_id: string;
  name: string;
  colour: string;
  is_visible: boolean;
  display_started_at: string | null;
  total_display_seconds: number | null;
  is_exclusive: boolean;
  is_brand_new: boolean;
  is_vegan: boolean;
  is_signature?: boolean;
  signature_position?: number | null;
  created_at?: string;
  display_position?: number | null;
  // Token layer columns — present after going through the Flavour Builder
  base_token?: string | null;
  drizzle_token?: string | null;
  crumble_token?: string | null;
};

export type VitrineVisibilityLogRow = {
  id: string;
  salon_place_id: string;
  flavour_id: string;
  set_visible: boolean;
  changed_at: string;
};

export type Suggestion = {
  id: string;
  salon_id: string;
  name: string;
  status: string;
};

type Props = {
  placeId: string;
  initialFlavours: VitrineFlavour[];
  initialSuggestions: Suggestion[];
  initialSortMode?: VitrineSortMode;
  onVisibilityLogAppend?: (row: VitrineVisibilityLogRow) => void;
  onFlavoursSnapshot?: (rows: { id: string; name: string }[]) => void;
};

const SORT_LABELS: Record<VitrineSortMode, string> = {
  created: "Date added",
  name: "Name",
  custom: "Custom",
};

export function FlavourBoard({
  placeId,
  initialFlavours,
  initialSuggestions,
  initialSortMode = DEFAULT_VITRINE_SORT_MODE,
  onVisibilityLogAppend,
  onFlavoursSnapshot,
}: Props) {
  const [flavours, setFlavours] = useState<VitrineFlavour[]>(initialFlavours);
  const [suggestions, setSuggestions] = useState<Suggestion[]>(
    initialSuggestions.filter((s) => s.status === "pending"),
  );
  const [sortMode, setSortMode] = useState<VitrineSortMode>(initialSortMode);

  const [builderOpen, setBuilderOpen] = useState(false);
  const [builderFlavour, setBuilderFlavour] = useState<VitrineFlavour | null>(null);
  const [error, setError] = useState<string | null>(null);

  const supabase = createClient();

  useEffect(() => {
    onFlavoursSnapshot?.(flavours.map((f) => ({ id: f.id, name: f.name })));
  }, [flavours, onFlavoursSnapshot]);

  const onDisplay = useMemo(
    () => sortVitrineFlavours(flavours.filter((f) => f.is_visible), sortMode),
    [flavours, sortMode],
  );
  const inTheBack = useMemo(
    () => sortVitrineFlavours(flavours.filter((f) => !f.is_visible), sortMode),
    [flavours, sortMode],
  );

  async function appendLog(flavourId: string, setVisible: boolean) {
    const { data, error: logError } = await supabase
      .from("vitrine_visibility_log")
      .insert({ salon_place_id: placeId, flavour_id: flavourId, set_visible: setVisible })
      .select()
      .maybeSingle<VitrineVisibilityLogRow>();
    if (!logError && data) {
      onVisibilityLogAppend?.(data);
    }
  }

  async function handleBuilderSave(saved: VitrineFlavour) {
    setBuilderOpen(false);
    if (builderFlavour) {
      setFlavours((prev) => prev.map((f) => (f.id === saved.id ? { ...f, ...saved } : f)));
    } else {
      // The builder inserts the row; give it a slot at the end of the case so
      // custom order has somewhere to put it.
      const position = nextDisplayPosition(flavours);
      setFlavours((prev) => [...prev, { ...saved, display_position: position }]);
      await supabase
        .from("vitrine_flavours")
        .update({ display_position: position })
        .eq("id", saved.id);
      await appendLog(saved.id, true);
    }
    setBuilderFlavour(null);
  }

  /**
   * Moving a flavour between cases is the visibility toggle now. It has to run
   * the same session accounting the old eye button did, or the display-time
   * analytics stop adding up — see openDisplaySession/closeDisplaySession.
   */
  async function toggleDisplay(row: VitrineFlavour) {
    setBuilderOpen(false);
    setBuilderFlavour(null);
    const snapshot = { ...row };
    const patch = row.is_visible ? closeDisplaySession(row) : openDisplaySession();

    setFlavours((list) => list.map((f) => (f.id === row.id ? { ...f, ...patch } : f)));

    const { error: updateError } = await supabase
      .from("vitrine_flavours")
      .update(patch)
      .eq("id", row.id);

    if (updateError) {
      setFlavours((list) => list.map((f) => (f.id === row.id ? snapshot : f)));
      setError("Could not move that flavour. Please try again.");
      return;
    }
    await appendLog(row.id, !row.is_visible);
  }

  async function deleteFlavour(row: VitrineFlavour) {
    setBuilderOpen(false);
    setBuilderFlavour(null);
    const snapshot = flavours;
    setFlavours((prev) => prev.filter((f) => f.id !== row.id));
    const { error: deleteError } = await supabase
      .from("vitrine_flavours")
      .delete()
      .eq("id", row.id);
    if (deleteError) {
      setFlavours(snapshot);
      setError("Could not delete that flavour. Please try again.");
    }
  }

  /**
   * Dragging in a derived order would be meaningless, so a drag *is* the switch
   * to custom: the arrangement the owner just made becomes the stored one.
   */
  async function handleReorder(fromId: string, toId: string, within: VitrineFlavour[]) {
    const reordered = moveFlavour(within, fromId, toId);
    if (reordered === within) return;

    const updates = repositionUpdates(reordered);
    const positionById = new Map(updates.map((u) => [u.id, u.display_position]));
    const snapshot = flavours;

    setFlavours((prev) =>
      prev.map((f) =>
        positionById.has(f.id) ? { ...f, display_position: positionById.get(f.id)! } : f,
      ),
    );

    const results = await Promise.all(
      updates.map((u) =>
        supabase
          .from("vitrine_flavours")
          .update({ display_position: u.display_position })
          .eq("id", u.id),
      ),
    );

    if (results.some((r) => r.error)) {
      setFlavours(snapshot);
      setError("Could not save the new order. Please try again.");
    }
  }

  async function changeSortMode(mode: VitrineSortMode) {
    const previous = sortMode;
    setSortMode(mode);

    // Switching to custom freezes whatever is currently on screen, so the case
    // doesn't jump the instant drag becomes available.
    if (mode === "custom") {
      const frozen = [...onDisplay, ...inTheBack];
      const updates = repositionUpdates(frozen);
      if (updates.length) {
        const positionById = new Map(updates.map((u) => [u.id, u.display_position]));
        setFlavours((prev) =>
          prev.map((f) =>
            positionById.has(f.id) ? { ...f, display_position: positionById.get(f.id)! } : f,
          ),
        );
        await Promise.all(
          updates.map((u) =>
            supabase
              .from("vitrine_flavours")
              .update({ display_position: u.display_position })
              .eq("id", u.id),
          ),
        );
      }
    }

    const { error: modeError } = await supabase
      .from("salon_profiles")
      .update({ vitrine_sort_mode: mode })
      .eq("place_id", placeId);

    if (modeError) {
      setSortMode(previous);
      setError("Could not save that order. Please try again.");
    }
  }

  async function approveSuggestion(suggestion: Suggestion) {
    const position = nextDisplayPosition(flavours);
    const [{ data: newFlavour }] = await Promise.all([
      supabase
        .from("vitrine_flavours")
        .insert({
          salon_place_id: placeId,
          name: suggestion.name,
          colour: DEFAULT_HEX,
          display_position: position,
          // An approved suggestion goes straight on display, which starts its
          // timing session like any other appearance in the case.
          ...openDisplaySession(),
        })
        .select()
        .maybeSingle<VitrineFlavour>(),
      supabase.from("flavour_suggestions").update({ status: "approved" }).eq("id", suggestion.id),
    ]);
    if (newFlavour) {
      setFlavours((prev) => [...prev, newFlavour]);
      await appendLog(newFlavour.id, true);
    }
    setSuggestions((prev) => prev.filter((s) => s.id !== suggestion.id));
  }

  async function dismissSuggestion(id: string) {
    await supabase.from("flavour_suggestions").update({ status: "rejected" }).eq("id", id);
    setSuggestions((prev) => prev.filter((s) => s.id !== id));
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <h2 className="font-serif text-sm font-semibold text-zinc-900 dark:text-zinc-50">
            Flavour Board
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">
            Tap any tub to edit it. What&apos;s on display is exactly what visitors see on your
            public page — the rest stays here, ready to bring back.
          </p>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <span className="text-[11px] font-medium text-zinc-400 dark:text-zinc-500">Order</span>
          <div
            className="flex items-center gap-0.5 rounded-full bg-zinc-100 p-0.5 dark:bg-zinc-800"
            role="group"
            aria-label="Vitrine order"
          >
            {VITRINE_SORT_MODES.map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => void changeSortMode(mode)}
                aria-pressed={sortMode === mode}
                className={`rounded-full px-2.5 py-1 text-[11px] font-semibold transition ${
                  sortMode === mode
                    ? "bg-[color:var(--brand-primary)] text-[color:var(--text-inverse)]"
                    : "text-zinc-500 hover:text-zinc-700 dark:text-zinc-400 dark:hover:text-zinc-200"
                }`}
              >
                {SORT_LABELS[mode]}
              </button>
            ))}
          </div>
        </div>
      </div>

      {sortMode === "custom" && (
        <p className="text-[11px] text-zinc-400 dark:text-zinc-500">
          Drag tubs to arrange the case. This is the order visitors see.
        </p>
      )}

      <VitrineCase
        title="On display"
        hint="Visible to visitors"
        flavours={onDisplay}
        seed={placeId}
        onEdit={(f) => {
          setBuilderFlavour(f);
          setBuilderOpen(true);
        }}
        onAdd={() => {
          setBuilderFlavour(null);
          setBuilderOpen(true);
        }}
        onReorder={
          sortMode === "custom"
            ? (fromId, toId) => void handleReorder(fromId, toId, onDisplay)
            : undefined
        }
        emptyLabel="Nothing on display yet."
      />

      <VitrineCase
        title="In the back"
        hint="Hidden from visitors"
        flavours={inTheBack}
        seed={`${placeId}-back`}
        muted
        onEdit={(f) => {
          setBuilderFlavour(f);
          setBuilderOpen(true);
        }}
        onReorder={
          sortMode === "custom"
            ? (fromId, toId) => void handleReorder(fromId, toId, inTheBack)
            : undefined
        }
        emptyLabel="Nothing put away — everything you have is on display."
      />

      {error && <p className="text-xs text-red-600 dark:text-red-400">{error}</p>}

      {builderOpen && (
        <FlavourBuilderModal
          placeId={placeId}
          existingFlavour={builderFlavour}
          onSave={(saved) => void handleBuilderSave(saved)}
          onClose={() => {
            setBuilderOpen(false);
            setBuilderFlavour(null);
          }}
          onDelete={(f) => void deleteFlavour(f)}
          onToggleDisplay={(f) => void toggleDisplay(f)}
        />
      )}

      {suggestions.length > 0 && (
        <div className="mt-1">
          <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-zinc-500 dark:text-zinc-400">
            Suggested by visitors
          </p>
          <div className="flex flex-col gap-2">
            {suggestions.map((s) => (
              <div
                key={s.id}
                className="flex items-center gap-3 rounded-2xl bg-zinc-50 px-3 py-2.5 dark:bg-zinc-800/50"
              >
                <span className="flex-1 text-sm text-zinc-700 dark:text-zinc-300">{s.name}</span>
                <button
                  type="button"
                  onClick={() => void approveSuggestion(s)}
                  className="rounded-full bg-[color:var(--brand-primary-surface)] px-2.5 py-1 text-xs font-medium text-[color:var(--brand-primary)] ring-1 ring-[color:var(--brand-primary-muted)] transition hover:opacity-80"
                >
                  Add ✓
                </button>
                <button
                  type="button"
                  onClick={() => void dismissSuggestion(s.id)}
                  className="rounded-full bg-zinc-100 px-2.5 py-1 text-xs font-medium text-zinc-500 ring-1 ring-zinc-200 transition hover:bg-zinc-200 dark:bg-zinc-800 dark:text-zinc-400 dark:ring-zinc-700"
                >
                  Dismiss ✕
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
