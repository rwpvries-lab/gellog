import { describe, expect, it } from "vitest";
import {
  BASE_TOKENS,
  CRUMBLE_TOKENS,
  DRIZZLE_TOKENS,
  gelatoTokensFromNullableTokens,
} from "./gelato-tokens";

describe("gelato token catalog", () => {
  it("defines expected token counts", () => {
    expect(Object.keys(BASE_TOKENS)).toHaveLength(19);
    expect(Object.keys(DRIZZLE_TOKENS)).toHaveLength(8);
    expect(Object.keys(CRUMBLE_TOKENS)).toHaveLength(8);
  });

  it("uses hex colours for solid base tokens", () => {
    for (const token of Object.values(BASE_TOKENS)) {
      expect(token.hex).toMatch(/^#[0-9A-Fa-f]{6}$/);
    }
  });

  // This test's name always described the intended behaviour, but its assertion
  // encoded the opposite: unknown values were passed straight through, and the
  // first thing downstream does is BASE_TOKENS[base].hex — which throws and
  // takes the whole vitrine, and so the salon page, down. Assertion corrected to
  // match the name.
  it("defaults nullable unknown tokens to cream/none/none", () => {
    expect(
      gelatoTokensFromNullableTokens("unknown-base", "unknown-drizzle", "unknown-crumble"),
    ).toEqual({
      base: "cream",
      drizzle: "none",
      crumble: "none",
    });
  });

  it("keeps tokens that really exist in the catalogue", () => {
    expect(
      gelatoTokensFromNullableTokens("pistachio-green", "chocolate-swirl", "choc-shards"),
    ).toEqual({
      base: "pistachio-green",
      drizzle: "chocolate-swirl",
      crumble: "choc-shards",
    });
  });

  it("resolves every catalogue token to something renderable", () => {
    for (const base of Object.keys(BASE_TOKENS)) {
      const tokens = gelatoTokensFromNullableTokens(base, null, null);
      expect(BASE_TOKENS[tokens.base]).toBeDefined();
    }
  });
});
