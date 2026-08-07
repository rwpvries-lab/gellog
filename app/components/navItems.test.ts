import { describe, expect, it } from "vitest";
import {
  isNavHiddenPath,
  isNavItemActive,
  LEFT_ITEMS,
  salonNavLabel,
  salonNavTarget,
} from "./navItems";

describe("salonNavTarget", () => {
  it("returns null when the user owns no salons, so the button never renders", () => {
    expect(salonNavTarget([])).toBeNull();
  });

  it("goes straight to the dashboard for a single salon", () => {
    expect(salonNavTarget([{ place_id: "abc123", salon_name: "Zuliani's" }])).toBe(
      "/salon/abc123/dashboard",
    );
  });

  it("encodes place ids that aren't URL-safe", () => {
    expect(
      salonNavTarget([{ place_id: "a b/c?d", salon_name: null }]),
    ).toBe("/salon/a%20b%2Fc%3Fd/dashboard");
  });

  it("routes to the chooser once there's more than one", () => {
    expect(
      salonNavTarget([
        { place_id: "one", salon_name: "A" },
        { place_id: "two", salon_name: "B" },
      ]),
    ).toBe("/my-salons");
  });
});

describe("salonNavLabel", () => {
  it("names the salon when there's exactly one", () => {
    expect(salonNavLabel([{ place_id: "x", salon_name: "Gelato Bambino" }])).toBe(
      "Gelato Bambino",
    );
  });

  it("falls back when that one salon has no usable name", () => {
    expect(salonNavLabel([{ place_id: "x", salon_name: "   " }])).toBe("My salon");
    expect(salonNavLabel([{ place_id: "x", salon_name: null }])).toBe("My salon");
  });

  it("pluralises for several", () => {
    expect(
      salonNavLabel([
        { place_id: "x", salon_name: "A" },
        { place_id: "y", salon_name: "B" },
      ]),
    ).toBe("My salons");
  });
});

describe("shared nav predicates", () => {
  it("hides both bars on the log creation flow only", () => {
    expect(isNavHiddenPath("/icecream/logs/new")).toBe(true);
    expect(isNavHiddenPath("/icecream/logs/new/step-2")).toBe(true);
    expect(isNavHiddenPath("/icecream/feed")).toBe(false);
    expect(isNavHiddenPath("/icecream/logs/edit/123")).toBe(false);
  });

  it("matches the active item on any of its prefixes", () => {
    const home = LEFT_ITEMS[0];
    expect(isNavItemActive(home, "/icecream/feed")).toBe(true);
    expect(isNavItemActive(home, "/feed")).toBe(true);
    expect(isNavItemActive(home, "/map")).toBe(false);
  });
});
