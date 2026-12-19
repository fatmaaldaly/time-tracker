import { describe, expect, it } from "vitest";
import { resolveTheme } from "./theme.ts";

describe("resolveTheme", () => {
  it("follows the computer when the choice is system", () => {
    expect(resolveTheme("system", true)).toBe("dark");
    expect(resolveTheme("system", false)).toBe("light");
  });

  it("keeps an explicit choice whatever the computer says", () => {
    expect(resolveTheme("light", true)).toBe("light");
    expect(resolveTheme("dark", false)).toBe("dark");
  });
});
