import { describe, expect, it } from "vitest";
import { convert, parseAmount } from "../src/money";

describe("money", () => {
  it("zaokragla half-up (float dalby 2.67)", () => {
    expect(convert("0.50", "5.35").toFixed(2)).toBe("2.68");
  });
  it("przelicza kupno 100 EUR po ask", () => {
    expect(convert("100", "4.4505").toFixed(2)).toBe("445.05");
  });
  it("obsluguje kursy 6-cyfrowe (JPY)", () => {
    expect(convert("1000", "0.025183").toFixed(2)).toBe("25.18");
  });
  it("odrzuca nieprawidlowe kwoty", () => {
    for (const bad of ["0", "-5", "1.234", "abc", "", null, undefined, 1e-7, "1e3"]) {
      expect(() => parseAmount(bad as any)).toThrow();
    }
    expect(parseAmount("10.5").toFixed(2)).toBe("10.50");
    expect(parseAmount(7).toFixed(2)).toBe("7.00");
  });
});
