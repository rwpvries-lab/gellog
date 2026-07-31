/**
 * Heuristic filter for Google Place Autocomplete predictions so only
 * ice-cream–related venues show up. Used by SalonInput and Search.
 */

const STRONG_ICE_TERMS = [
  "ice cream",
  "ice cream shop",
  "Ice cream shop",
  "ijssalon",
  "gelateria",
  "frozen yogurt",
  "frozen yoghurt",
  "softijs",
  "sorbetto",
  "gelato",
  "sorbet",
] as const;

/** Obvious non–ice-cream venue hints (Dutch / English / Spanish). */
const BLOCKLIST = [
  "parkeer",
  "parking",
  "garage",
  "parkeergarage",
] as const;

/** Whole word "ijs" only — avoids "rijskade", "rijswijk", etc. (no lookbehind for older engines). */
const WHOLE_WORD_IJS =
  /(^|[^a-zà-öø-ÿ\u00C0-\u024F])ijs($|[^a-zà-öø-ÿ\u00C0-\u024F])/i;

/** French "glace" as a word — avoid lookbehind for broader JS engine support. */
const WHOLE_WORD_GLACE =
  /(^|[^a-zà-öø-ÿ\u00C0-\u024F])glace($|[^a-zà-öø-ÿ\u00C0-\u024F])/i;

function hasStrongIceSignal(lower: string): boolean {
  return STRONG_ICE_TERMS.some((t) => lower.includes(t));
}

function hasWeakIceSignal(lower: string): boolean {
  return WHOLE_WORD_IJS.test(lower) || WHOLE_WORD_GLACE.test(lower);
}

function hasBlocklistHit(lower: string): boolean {
  return BLOCKLIST.some((b) => lower.includes(b));
}

export function looksLikeIceCreamSalon(text: string): boolean {
  try {
    const lower = text.toLowerCase().normalize("NFC");

    if (hasStrongIceSignal(lower)) {
      return true;
    }

    if (!hasWeakIceSignal(lower)) {
      return false;
    }

    if (hasBlocklistHit(lower)) {
      return false;
    }

    return true;
  } catch {
    return false;
  }
}

export type AutocompletePredictionLike = {
  description?: string;
  structured_formatting?: {
    main_text?: string;
    secondary_text?: string;
  };
};

/**
 * Description substring match for SalonInput autocomplete. Pair with “show all if no
 * match” fallback so brand-only names (e.g. Palazzo) still appear when Google returns them.
 */
export const ICE_CREAM_AUTOCOMPLETE_DESCRIPTION_TERMS = [
  "gelato",
  "ijs",
  "ijssalon",
  "ice cream",
  "gelateria",
  "sorbetto",
  "frozen yogurt",
  "softijs",
  "glace",
  "sorbet",
] as const;

export function predictionLooksLikeIceCream(
  p: AutocompletePredictionLike,
): boolean {
  try {
    const main = p.structured_formatting?.main_text ?? "";
    const secondary = p.structured_formatting?.secondary_text ?? "";
    const blob = [main, secondary, p.description ?? ""].join(" ").trim();
    if (!blob) return false;
    return looksLikeIceCreamSalon(blob);
  } catch {
    return false;
  }
}

/** Place result shape from Maps JS textSearch / nearbySearch. */
export type NearbyPlaceLike = {
  name?: string;
  vicinity?: string;
  formatted_address?: string;
  types?: string[];
};

/**
 * Map picker: long, unambiguous ice-cream words, safe to match as substrings.
 * "glace" also covers glaces / glacé / glacerie; "helad" covers helado(s) /
 * heladería.
 */
const MAP_ICE_CREAM_TERMS = [
  "gelato",
  "gelati",
  "gelateria",
  "ijssalon",
  "softijs",
  "ice cream",
  "icecream",
  "frozen yogurt",
  "frozen yoghurt",
  "sorbet",
  "sorbetto",
  "glace",
  "glacier",
  "crème glacée",
  "creme glacee",
  "eisdiele",
  "eiscafé",
  "eiscafe",
  "eissalon",
  "helad",
  "sorveteria",
  "sladoled",
  "zmrzlina",
] as const;

/**
 * Gelato chains whose names carry no ice-cream word. Google gives these the
 * exact same type set as an ordinary café, so nothing but the name can tell
 * them apart.
 */
const MAP_ICE_CREAM_BRANDS = [
  "amorino",
  "pozzetto",
  "venchi",
  "grom",
  "rivareno",
  "talamini",
  "australian homemade",
  "häagen-dazs",
  "haagen-dazs",
  "ben & jerry",
] as const;

/**
 * Short ice-cream words that need word boundaries: "ijs" as a substring also
 * matches "Rijswijk", and "eis" matches "Weiss" / "Preis".
 */
const MAP_ICE_CREAM_WORD_PATTERNS = ["ijs", "eis", "lody"].map(
  (word) =>
    new RegExp(
      `(^|[^a-zà-öø-ÿ\\u00C0-\\u024F])${word}($|[^a-zà-öø-ÿ\\u00C0-\\u024F])`,
      "i",
    ),
);

const MAP_EXCLUDED_TYPES = [
  "car_repair",
  "car_dealer",
  "dentist",
  "doctor",
  "hospital",
  "pharmacy",
  "supermarket",
  "grocery_or_supermarket",
  "electronics_store",
  "clothing_store",
  "department_store",
  "furniture_store",
  "hardware_store",
  "home_goods_store",
  "jewelry_store",
  "shoe_store",
  "shopping_mall",
  "real_estate_agency",
  "lawyer",
  "accounting",
  "bank",
  "atm",
  "gas_station",
  "parking",
  "subway_station",
  "train_station",
  "transit_station",
  "university",
  "school",
  "church",
  "mosque",
  "gym",
  "hair_care",
  "spa",
  "laundry",
  "lodging",
  "museum",
  "city_hall",
  "local_government_office",
  "restaurant",
  "sushi_restaurant",
] as const;

/**
 * Food-service categories that stand in for a name match, so brand-only salons
 * (Amorino, Pozzetto, Talamini) still get a pin.
 *
 * `establishment`, `food` and `point_of_interest` are deliberately absent:
 * every place on Google carries them, so accepting on those alone let anything
 * that wasn't explicitly blocklisted onto the map.
 */
const MAP_FOOD_SERVICE_TYPES = [
  "cafe",
  "bakery",
  "meal_takeaway",
  "meal_delivery",
] as const;

const mapExcludedSet = new Set<string>(MAP_EXCLUDED_TYPES);
const mapFoodServiceSet = new Set<string>(MAP_FOOD_SERVICE_TYPES);

function hasIceCreamName(lowerName: string): boolean {
  return (
    MAP_ICE_CREAM_TERMS.some((term) => lowerName.includes(term)) ||
    MAP_ICE_CREAM_BRANDS.some((brand) => lowerName.includes(brand)) ||
    MAP_ICE_CREAM_WORD_PATTERNS.some((re) => re.test(lowerName))
  );
}

/**
 * Map picker: accept on an ice-cream name first, then fall back to type checks.
 *
 * The name check runs *before* the excluded types on purpose. Google tags a
 * large share of real gelaterias `restaurant` — every Amorino, Gelato Bambino,
 * most French glaciers — and the old excluded-types-first order dropped them
 * from the map entirely (12 of 20 results in central Paris). Checking the name
 * first keeps them while ordinary restaurants and cafés, which carry a
 * byte-identical type set, still get filtered out.
 */
export function shouldShowIceCreamMapMarker(place: NearbyPlaceLike): boolean {
  const name = (place.name ?? "").toLowerCase().normalize("NFC");
  const types = place.types ?? [];

  if (hasIceCreamName(name)) {
    return true;
  }

  if (types.some((t) => mapExcludedSet.has(t))) {
    return false;
  }

  if (types.some((t) => mapFoodServiceSet.has(t))) {
    return true;
  }

  // Every gelateria Google returns is tagged as food retail. A bare `store`
  // without `food` is a boutique that drifted into the results.
  return types.includes("store") && types.includes("food");
}

export function shouldShowIceCreamMapPin(place: NearbyPlaceLike): boolean {
  return shouldShowIceCreamMapMarker(place);
}

/** Google Autocomplete prediction including optional `types` from the Places API. */
export type AutocompletePredictionWithTypes = AutocompletePredictionLike & {
  types?: string[];
};

/**
 * Salons search: prefer map-marker rules when `types` are present; otherwise fall back to
 * description-based ice-cream heuristics so brand-only names can still match.
 */
export function autocompletePassesSalonFilter(
  p: AutocompletePredictionWithTypes,
): boolean {
  try {
    const main = p.structured_formatting?.main_text?.trim() ?? "";
    if (
      shouldShowIceCreamMapMarker({
        name: main,
        types: p.types ?? [],
      })
    ) {
      return true;
    }
    return predictionLooksLikeIceCream(p);
  } catch {
    return false;
  }
}
