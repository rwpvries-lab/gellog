import { describe, expect, it } from "vitest";
import { sanitizeUsername, validateUsername } from "./username";

describe("sanitizeUsername", () => {
  it("lowercases and replaces disallowed characters", () => {
    expect(sanitizeUsername("Ruben de Vries")).toBe("ruben_de_vries");
  });

  it("collapses runs of underscores so names stay readable", () => {
    expect(sanitizeUsername("a...b")).toBe("a_b");
  });

  it("truncates to the maximum length", () => {
    expect(sanitizeUsername("x".repeat(50))).toHaveLength(30);
  });
});

describe("validateUsername", () => {
  it("accepts a well-formed handle", () => {
    expect(validateUsername("gelato_fan99")).toBeNull();
  });

  it.each([
    ["ab", "too short"],
    ["_leading", "leading underscore"],
    ["trailing_", "trailing underscore"],
    ["Has Caps", "uppercase and space"],
  ])("rejects %s (%s)", (value) => {
    expect(validateUsername(value)).not.toBeNull();
  });
});
