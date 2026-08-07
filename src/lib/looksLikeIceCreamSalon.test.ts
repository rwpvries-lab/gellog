import { describe, expect, it } from "vitest";
import {
  autocompletePassesSalonFilter,
  looksLikeIceCreamSalon,
  predictionLooksLikeIceCream,
  shouldShowIceCreamMapMarker,
} from "./looksLikeIceCreamSalon";

describe("looksLikeIceCreamSalon", () => {
  it.each([
    "Palazzo Gelato",
    "De Ijssalon",
    "Best Ice Cream Shop",
    "Gelateria Roma",
    "Softijs Express",
    "Maison Glace Paris",
  ])("accepts ice-cream venues: %s", (name) => {
    expect(looksLikeIceCreamSalon(name)).toBe(true);
  });

  it.each([
    "Rijskade Parking",
    "Central Parkeergarage",
    "Hair Studio Amsterdam",
    "Random Bookstore",
  ])("rejects non-ice-cream or blocklisted venues: %s", (name) => {
    expect(looksLikeIceCreamSalon(name)).toBe(false);
  });

  it("does not match whole-word ijs inside unrelated words", () => {
    expect(looksLikeIceCreamSalon("Rijswijk City Hall")).toBe(false);
  });
});

describe("predictionLooksLikeIceCream", () => {
  it("checks main text, secondary text, and description together", () => {
    expect(
      predictionLooksLikeIceCream({
        description: "Palazzo, Utrecht, Netherlands",
        structured_formatting: {
          main_text: "Palazzo",
          secondary_text: "Ice cream shop",
        },
      }),
    ).toBe(true);
  });
});

describe("shouldShowIceCreamMapMarker", () => {
  it("rejects excluded Google place types", () => {
    expect(
      shouldShowIceCreamMapMarker({
        name: "Albert Heijn",
        types: ["supermarket", "grocery_or_supermarket", "store", "food"],
      }),
    ).toBe(false);
  });

  it("accepts ice-cream name terms even without food types", () => {
    expect(
      shouldShowIceCreamMapMarker({
        name: "Palazzo Gelato",
        types: ["point_of_interest"],
      }),
    ).toBe(true);
  });

  it("accepts food-related types when the name is generic", () => {
    expect(
      shouldShowIceCreamMapMarker({
        name: "Palazzo",
        types: ["cafe", "food"],
      }),
    ).toBe(true);
  });

  // Real Google payloads: a large share of genuine gelaterias are tagged
  // `restaurant`, which the old excluded-types check dropped outright.
  it.each([
    ["Gelato Bambino", ["establishment", "food", "meal_takeaway", "point_of_interest", "restaurant", "store"]],
    ["Amorino", ["cafe", "establishment", "food", "point_of_interest", "restaurant", "store"]],
    ["Glaces Moustache-Artisan Glacier", ["cafe", "establishment", "food", "point_of_interest", "restaurant", "store"]],
    ["Pozzetto", ["bar", "cafe", "establishment", "food", "grocery_or_supermarket", "point_of_interest", "restaurant", "store"]],
    ["Glacier du panier", ["establishment", "food", "point_of_interest", "store"]],
    ["La bonne glace", ["establishment", "food", "point_of_interest", "store"]],
    ["Gelateria Dolce Vita", ["cafe", "establishment", "food", "point_of_interest", "store"]],
  ])("keeps real salons tagged by Google: %s", (name, types) => {
    expect(shouldShowIceCreamMapMarker({ name, types })).toBe(true);
  });

  it("rejects a plain restaurant with no food-retail signal", () => {
    expect(
      shouldShowIceCreamMapMarker({
        name: "Omakase Amsterdam",
        types: ["establishment", "food", "point_of_interest", "restaurant"],
      }),
    ).toBe(false);
  });

  it("rejects a generic place carrying only universal types", () => {
    expect(
      shouldShowIceCreamMapMarker({
        name: "Random Venue",
        types: ["establishment", "food", "point_of_interest"],
      }),
    ).toBe(false);
  });

  it("rejects non-food retail that only carries `store`", () => {
    expect(
      shouldShowIceCreamMapMarker({
        name: "Random Bookstore",
        types: ["book_store", "store", "establishment", "point_of_interest"],
      }),
    ).toBe(false);
  });

  it("does not match short ice-cream words inside unrelated names", () => {
    expect(
      shouldShowIceCreamMapMarker({
        name: "Rijswijk Boutique",
        types: ["store", "point_of_interest"],
      }),
    ).toBe(false);
    expect(
      shouldShowIceCreamMapMarker({
        name: "Weiss Immobilien",
        types: ["real_estate_agency"],
      }),
    ).toBe(false);
  });

  it("matches ice-cream names in other languages", () => {
    for (const name of [
      "Eisdiele Bruno",
      "Heladería La Perla",
      "Pisa IJs",
      "Sorveteria Rio",
      "Glacerie La Cigale",
    ]) {
      expect(
        shouldShowIceCreamMapMarker({ name, types: ["point_of_interest"] }),
      ).toBe(true);
    }
  });
});

describe("autocompletePassesSalonFilter", () => {
  it("prefers map-marker rules when types are present", () => {
    expect(
      autocompletePassesSalonFilter({
        structured_formatting: { main_text: "Palazzo Gelato" },
        types: ["point_of_interest"],
      }),
    ).toBe(true);
  });

  it("falls back to description heuristics for brand-only names", () => {
    expect(
      autocompletePassesSalonFilter({
        description: "Palazzo, Utrecht, Netherlands",
        structured_formatting: { main_text: "Palazzo", secondary_text: "Gelato shop" },
      }),
    ).toBe(true);
  });
});
