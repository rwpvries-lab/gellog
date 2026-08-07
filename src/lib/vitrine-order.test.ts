import { describe, expect, it } from "vitest";
import {
  DEFAULT_VITRINE_SORT_MODE,
  closeDisplaySession,
  isVitrineSortMode,
  moveFlavour,
  nextDisplayPosition,
  openDisplaySession,
  repositionUpdates,
  sortVitrineFlavours,
} from "./vitrine-order";

const f = (
  id: string,
  name: string,
  created_at: string | null = null,
  display_position: number | null = null,
) => ({ id, name, created_at, display_position });

describe("sortVitrineFlavours", () => {
  it("orders by created_at oldest first in 'created' mode", () => {
    const list = [
      f("b", "Banana", "2026-02-01T00:00:00Z"),
      f("a", "Anise", "2026-01-01T00:00:00Z"),
      f("c", "Cherry", "2026-03-01T00:00:00Z"),
    ];
    expect(sortVitrineFlavours(list, "created").map((x) => x.id)).toEqual(["a", "b", "c"]);
  });

  it("orders alphabetically and case-insensitively in 'name' mode", () => {
    const list = [f("1", "pistachio"), f("2", "Banana"), f("3", "amarena")];
    expect(sortVitrineFlavours(list, "name").map((x) => x.name)).toEqual([
      "amarena",
      "Banana",
      "pistachio",
    ]);
  });

  it("uses display_position in 'custom' mode", () => {
    const list = [
      f("a", "A", "2026-01-01T00:00:00Z", 3),
      f("b", "B", "2026-01-02T00:00:00Z", 1),
      f("c", "C", "2026-01-03T00:00:00Z", 2),
    ];
    expect(sortVitrineFlavours(list, "custom").map((x) => x.id)).toEqual(["b", "c", "a"]);
  });

  it("puts rows with no position after positioned ones rather than at the front", () => {
    const list = [
      f("none", "N", "2026-01-01T00:00:00Z", null),
      f("two", "T", "2026-01-02T00:00:00Z", 2),
    ];
    expect(sortVitrineFlavours(list, "custom").map((x) => x.id)).toEqual(["two", "none"]);
  });

  it("stays deterministic when created_at is missing or tied", () => {
    const list = [f("z", "Z"), f("a", "A"), f("m", "M")];
    expect(sortVitrineFlavours(list, "created").map((x) => x.id)).toEqual(["a", "m", "z"]);
  });

  it("does not mutate the input", () => {
    const list = [f("b", "B", "2026-02-01T00:00:00Z"), f("a", "A", "2026-01-01T00:00:00Z")];
    const before = list.map((x) => x.id);
    sortVitrineFlavours(list, "created");
    expect(list.map((x) => x.id)).toEqual(before);
  });
});

describe("moveFlavour", () => {
  const list = [f("a", "A"), f("b", "B"), f("c", "C"), f("d", "D")];

  it("moves an item forward into the target slot", () => {
    expect(moveFlavour(list, "a", "c").map((x) => x.id)).toEqual(["b", "c", "a", "d"]);
  });

  it("moves an item backward into the target slot", () => {
    expect(moveFlavour(list, "d", "b").map((x) => x.id)).toEqual(["a", "d", "b", "c"]);
  });

  it("is a no-op for an unknown id, so a stale drop can't scramble the case", () => {
    expect(moveFlavour(list, "ghost", "b")).toBe(list);
    expect(moveFlavour(list, "a", "ghost")).toBe(list);
  });

  it("is a no-op when dropped on itself", () => {
    expect(moveFlavour(list, "a", "a")).toBe(list);
  });
});

describe("repositionUpdates", () => {
  it("returns only the rows whose position actually changed", () => {
    const ordered = [
      f("a", "A", null, 1),
      f("c", "C", null, 3),
      f("b", "B", null, 2),
    ];
    expect(repositionUpdates(ordered)).toEqual([
      { id: "c", display_position: 2 },
      { id: "b", display_position: 3 },
    ]);
  });

  it("renumbers densely from 1 when positions are sparse", () => {
    const ordered = [f("a", "A", null, 10), f("b", "B", null, 40)];
    expect(repositionUpdates(ordered)).toEqual([
      { id: "a", display_position: 1 },
      { id: "b", display_position: 2 },
    ]);
  });

  it("returns nothing when already dense and in order", () => {
    expect(repositionUpdates([f("a", "A", null, 1), f("b", "B", null, 2)])).toEqual([]);
  });
});

describe("nextDisplayPosition", () => {
  it("lands a new flavour at the end of the case", () => {
    expect(nextDisplayPosition([f("a", "A", null, 1), f("b", "B", null, 7)])).toBe(8);
  });

  it("starts at 1 for an empty board", () => {
    expect(nextDisplayPosition([])).toBe(1);
  });

  it("ignores rows with no position", () => {
    expect(nextDisplayPosition([f("a", "A", null, null)])).toBe(1);
  });
});

describe("display sessions", () => {
  it("opens a session without touching the accumulated total", () => {
    expect(openDisplaySession("2026-08-07T10:00:00.000Z")).toEqual({
      is_visible: true,
      display_started_at: "2026-08-07T10:00:00.000Z",
    });
  });

  it("accumulates the running session into the stored total on close", () => {
    const start = "2026-08-07T10:00:00.000Z";
    const now = Date.parse("2026-08-07T10:01:40.000Z"); // 100s later
    expect(
      closeDisplaySession({ display_started_at: start, total_display_seconds: 50 }, now),
    ).toEqual({ is_visible: false, display_started_at: null, total_display_seconds: 150 });
  });

  it("contributes nothing when the row was visible with no start time", () => {
    expect(
      closeDisplaySession({ display_started_at: null, total_display_seconds: 42 }, Date.now()),
    ).toEqual({ is_visible: false, display_started_at: null, total_display_seconds: 42 });
  });

  it("never subtracts when a start time is somehow in the future", () => {
    const start = "2026-08-07T12:00:00.000Z";
    const now = Date.parse("2026-08-07T10:00:00.000Z");
    expect(
      closeDisplaySession({ display_started_at: start, total_display_seconds: 10 }, now)
        .total_display_seconds,
    ).toBe(10);
  });

  it("treats a null stored total as zero", () => {
    expect(
      closeDisplaySession({ display_started_at: null, total_display_seconds: null }, Date.now())
        .total_display_seconds,
    ).toBe(0);
  });
});

describe("DEFAULT_VITRINE_SORT_MODE", () => {
  // Guards a deploy-time regression: the public salon page used to hard-code
  // .order("input_name"). Any other default silently rearranges the flavour
  // display on every existing salon's public page the moment this ships.
  it("is alphabetical, matching what the public page did before the setting existed", () => {
    expect(DEFAULT_VITRINE_SORT_MODE).toBe("name");
  });

  it("orders a board the same way the old hard-coded query did", () => {
    const board = [
      f("c", "Strawberry", "2026-01-01T00:00:00Z", 1),
      f("a", "Banana", "2026-02-01T00:00:00Z", 2),
      f("b", "Chocolate", "2026-03-01T00:00:00Z", 3),
    ];
    expect(sortVitrineFlavours(board, DEFAULT_VITRINE_SORT_MODE).map((x) => x.name)).toEqual([
      "Banana",
      "Chocolate",
      "Strawberry",
    ]);
  });
});

describe("isVitrineSortMode", () => {
  it("accepts the three real modes and rejects anything else", () => {
    expect(isVitrineSortMode("created")).toBe(true);
    expect(isVitrineSortMode("name")).toBe(true);
    expect(isVitrineSortMode("custom")).toBe(true);
    expect(isVitrineSortMode("alphabetical")).toBe(false);
    expect(isVitrineSortMode(null)).toBe(false);
  });
});
