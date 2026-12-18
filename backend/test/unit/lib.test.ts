import { describe, expect, it } from "vitest";
import { csvCell } from "../../src/lib/csv.ts";
import { fromDbError } from "../../src/lib/db-errors.ts";
import { detectImageType } from "../../src/lib/storage.ts";

describe("fromDbError", () => {
  it("passes the messages of our own TT codes through", () => {
    const error = fromDbError({ code: "TT409", message: "You are already clocked in" });
    expect(error).toMatchObject({ statusCode: 409, message: "You are already clocked in" });
  });

  it("hides database details behind generic or route-specific messages", () => {
    expect(fromDbError({ code: "23505", message: "duplicate key value violates…" })).toMatchObject({
      statusCode: 409,
      message: "This conflicts with existing data",
    });
    expect(
      fromDbError({ code: "23P01", message: "conflicting key value…" }, "x", { "23P01": "This shift overlaps another" }),
    ).toMatchObject({ statusCode: 409, message: "This shift overlaps another" });
  });

  it("turns unknown errors into a 500", () => {
    expect(fromDbError({ code: "XX000", message: "internal" }, "Could not load")).toMatchObject({
      statusCode: 500,
      message: "Could not load",
    });
  });
});

describe("csvCell", () => {
  it("quotes separators and neutralises formulas", () => {
    expect(csvCell('Mona "M" Adel, Maadi')).toBe('"Mona ""M"" Adel, Maadi"');
    expect(csvCell("=HYPERLINK()")).toBe("'=HYPERLINK()");
    expect(csvCell(null)).toBe("");
    expect(csvCell(-1.5)).toBe("-1.5");
  });
});

describe("detectImageType", () => {
  it("reads the file signature, not the name", () => {
    expect(detectImageType(Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0]))).toBe("jpg");
    expect(detectImageType(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))).toBe("png");
    expect(detectImageType(Buffer.from("RIFF\0\0\0\0WEBPVP8 ", "ascii"))).toBe("webp");
    expect(detectImageType(Buffer.from("<svg></svg>"))).toBeNull();
  });
});
