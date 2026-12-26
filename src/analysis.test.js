import { describe, expect, it } from "vitest";
import { classifyLabel, findDateCandidates } from "./analysis.js";

describe("findDateCandidates", () => {
  it("prefers an expiry label over a manufacturing date", () => {
    const dates = findDateCandidates("MFG 01/02/2025  EXP 12/11/2027");

    expect(dates[0].date).toBe("2027-11-12");
    expect(dates[0].score).toBeGreaterThan(dates[1].score);
  });

  it("recognizes ISO and month-name dates", () => {
    expect(findDateCandidates("Best before: 2028-04-30")[0].date).toBe("2028-04-30");
    expect(findDateCandidates("EXP: 5 NOV 2028")[0].date).toBe("2028-11-05");
  });

  it("uses the last day for month-only dates and rejects impossible dates", () => {
    expect(findDateCandidates("EXP 02/2028")[0]).toMatchObject({
      date: "2028-02-29",
      precision: "month",
    });
    expect(findDateCandidates("EXP 31/02/2028")).toEqual([]);
  });

  it("marks numeric dates as ambiguous when both components could be months", () => {
    expect(findDateCandidates("03/04/2028")[0].ambiguous).toBe(true);
  });

  it("recognizes apostrophe years and joined MfgDate/ExpDate labels", () => {
    const dates = findDateCandidates("MfgDate : 10 AUG.'23\nExp. Date : 08 AUG.'26");

    expect(dates).toHaveLength(2);
    expect(dates[0]).toMatchObject({ date: "2026-08-08", raw: "08 AUG.'26", score: 3 });
    expect(dates[1]).toMatchObject({ date: "2023-08-10", raw: "10 AUG.'23", score: -2 });
  });
});

describe("classifyLabel", () => {
  it.each([
    ["banana", "Fruits"],
    ["bell pepper", "Vegetables"],
    ["ice cream", "Dairy"],
    ["water bottle", "Beverages"],
    ["pretzel", "Snacks"],
    ["desk lamp", "Other / uncertain"],
  ])("maps %s into a grocery category", (label, category) => {
    expect(classifyLabel(label)).toBe(category);
  });
});
