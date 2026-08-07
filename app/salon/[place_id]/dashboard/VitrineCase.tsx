"use client";

import { Vitrine } from "@/src/components/Gelato/variants/Vitrine";
import { gelatoTokensFromNullableTokens } from "@/src/lib/gelato-tokens";
import { Plus } from "lucide-react";
import type { VitrineFlavour } from "./FlavourBoard";

type Props = {
  title: string;
  hint: string;
  flavours: VitrineFlavour[];
  seed: string;
  /** Tapping a tub opens the edit sheet — the tub is the only way in. */
  onEdit: (flavour: VitrineFlavour) => void;
  /** Omitted on the back-freezer case; adding always lands on display. */
  onAdd?: () => void;
  /** Only supplied in custom sort mode, which is what makes tubs draggable. */
  onReorder?: (fromId: string, toId: string) => void;
  emptyLabel: string;
  /** Dims the whole case so "not on display" reads at a glance. */
  muted?: boolean;
};

/**
 * One display case. The tubs themselves are the controls: tap to edit, drag to
 * reorder. There is deliberately no parallel list of the same flavours below —
 * two sets of controls for one thing is how the old board ended up with an eye
 * toggle, an edit button and a delete that all disagreed about where they lived.
 */
export function VitrineCase({
  title,
  hint,
  flavours,
  seed,
  onEdit,
  onAdd,
  onReorder,
  emptyLabel,
  muted = false,
}: Props) {
  const tubs = flavours.map((f) => ({
    id: f.id,
    displayName: f.name,
    tokens: gelatoTokensFromNullableTokens(f.base_token, f.drizzle_token, f.crumble_token),
    isExclusive: f.is_exclusive,
    isBrandNew: f.is_brand_new,
    isVegan: f.is_vegan,
  }));

  const addTile = onAdd ? (
    <button
      type="button"
      onClick={onAdd}
      aria-label="Add a flavour to the display"
      style={{ all: "unset", cursor: "pointer", display: "flex", minWidth: 0, flexDirection: "column" }}
      className="group"
    >
      <div
        className="flex items-center justify-center rounded-xl border-2 border-dashed border-zinc-300 text-zinc-400 transition group-hover:border-[color:var(--brand-primary)] group-hover:text-[color:var(--brand-primary)] dark:border-zinc-600 dark:text-zinc-500"
        style={{ aspectRatio: "365 / 690", width: "100%" }}
      >
        <Plus size={28} strokeWidth={2} aria-hidden />
      </div>
      <div className="mt-2 text-center text-[13px] font-semibold text-zinc-400 transition group-hover:text-[color:var(--brand-primary)] dark:text-zinc-500">
        Add flavour
      </div>
    </button>
  ) : null;

  return (
    <section className={`rounded-2xl bg-zinc-50 px-3 pb-3 pt-2.5 dark:bg-zinc-800/50 ${muted ? "opacity-75" : ""}`}>
      <div className="mb-2 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <h3 className="text-[11px] font-semibold uppercase tracking-wide text-zinc-500 dark:text-zinc-400">
          {title}
          <span className="ml-1.5 font-normal text-zinc-400 dark:text-zinc-500">
            {flavours.length}
          </span>
        </h3>
        <p className="text-[11px] text-zinc-400 dark:text-zinc-500">{hint}</p>
      </div>

      {flavours.length === 0 && !addTile ? (
        <p className="py-3 text-xs text-zinc-400 dark:text-zinc-500">{emptyLabel}</p>
      ) : (
        <Vitrine
          flavours={tubs}
          seed={seed}
          narrow
          onTabClick={(id) => {
            const flavour = flavours.find((f) => f.id === id);
            if (flavour) onEdit(flavour);
          }}
          onReorder={onReorder}
          trailingCell={addTile}
        />
      )}
    </section>
  );
}
