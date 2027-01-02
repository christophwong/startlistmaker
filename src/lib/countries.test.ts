import { describe, expect, it } from "vitest";
import { countryCode, formatCountry } from "./countries";

describe("countryCode", () => {
  it("maps names, spellings and codes to IOC codes", () => {
    // Every value in the real ECAC exports.
    expect(["USA", "Usa", "United States", "ALASKA", "Canada", "China", "Germany", "Australia"].map(countryCode)).toEqual([
      "USA", "USA", "USA", "USA", "CAN", "CHN", "GER", "AUS",
    ]);
    expect(countryCode("the Netherlands")).toBe("NED");
    expect(countryCode("  côte d’ivoire ")).toBe("CIV");
    expect(countryCode("U.S.A.")).toBe("USA");
    expect(countryCode("Trinidad & Tobago")).toBe("TTO");
    expect(countryCode("uk")).toBe("GBR");
  });

  it("takes IOC codes as they are and the ISO codes that differ", () => {
    expect(countryCode("sui")).toBe("SUI");
    expect(countryCode("CHE")).toBe("SUI");
    expect(countryCode("DEU")).toBe("GER");
    expect(countryCode("PHL")).toBe("PHI");
  });

  it("knows German names, and shows them in English", () => {
    expect(["Deutschland", "deutsch", "Österreich", "Oesterreich", "Schweiz", "Weißrussland", "Südkorea", "Großbritannien"].map(countryCode)).toEqual([
      "GER", "GER", "AUT", "AUT", "SUI", "BLR", "KOR", "GBR",
    ]);
    expect(formatCountry("Österreich", "NAME")).toBe("Austria");
  });

  it("knows Chinese names, alone or with English, and shows them in English", () => {
    expect(["香港", "中國香港", "台灣", "中華台北", "中國", "日本", "韩国", "香港 (HK)", "中國香港 Hong Kong, China"].map(countryCode)).toEqual([
      "HKG", "HKG", "TPE", "TPE", "CHN", "JPN", "KOR", "HKG", "HKG",
    ]);
    expect(formatCountry("香港", "NAME")).toBe("Hong Kong");
    expect(countryCode("火星")).toBeNull();
  });

  it("returns null for what it doesn't know", () => {
    expect(countryCode("Tahiti")).toBeNull();
    expect(countryCode("")).toBeNull();
  });
});

describe("formatCountry", () => {
  it("shows one code or one full name, whichever spelling the form used", () => {
    // A form can mix codes and names.
    const typed = ["CAN", "Canada", "canadian", "UK", "Great Britain", "DEU"];
    expect(typed.map((c) => formatCountry(c, "CODE"))).toEqual(["CAN", "CAN", "CAN", "GBR", "GBR", "GER"]);
    expect(typed.map((c) => formatCountry(c, "NAME"))).toEqual(["Canada", "Canada", "Canada", "Great Britain", "Great Britain", "Germany"]);
  });

  it("shows an unknown value as typed in both formats", () => {
    expect(formatCountry(" Tahiti ", "CODE")).toBe("Tahiti");
    expect(formatCountry(" Tahiti ", "NAME")).toBe("Tahiti");
    expect(formatCountry("", "NAME")).toBe("");
  });
});
