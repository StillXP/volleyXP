import { describe, expect, it } from "vitest";
import { payoutsInput, readPayouts } from "../payouts";

const first = { place: 1, amount: 500, label: "1st Place" };
const second = { place: 2, amount: 250 };

describe("payoutsInput", () => {
  it("puts prizes in place order", () => {
    expect(payoutsInput.parse([second, first])).toEqual([first, second]);
  });

  it("takes cash or an item for each place", () => {
    const medals = { place: 3, item: "Medals", label: "3rd Place" };
    expect(payoutsInput.parse([medals, first])).toEqual([first, medals]);
  });

  it("accepts an empty list", () => {
    expect(payoutsInput.parse([])).toEqual([]);
  });

  it.each([
    ["place 0", [{ place: 0, amount: 100 }]],
    ["a fractional place", [{ place: 1.5, amount: 100 }]],
    ["an amount of 0", [{ place: 1, amount: 0 }]],
    ["a negative amount", [{ place: 1, amount: -50 }]],
    ["cents", [{ place: 1, amount: 99.5 }]],
    ["an amount as text", [{ place: 1, amount: "500" }]],
    ["cash and an item together", [{ place: 1, amount: 100, item: "Medals" }]],
    ["neither cash nor an item", [{ place: 1 }]],
    ["a blank item", [{ place: 1, item: "  " }]],
    ["a blank label", [{ place: 1, amount: 500, label: "  " }]],
    ["the same place twice", [first, { place: 1, amount: 250 }]],
    ["more than 64 prizes", Array.from({ length: 65 }, (_, i) => ({ place: i + 1, amount: 10 }))],
  ])("rejects %s", (_name, value) => {
    expect(payoutsInput.safeParse(value).success).toBe(false);
  });
});

describe("readPayouts", () => {
  it("returns saved prizes", () => {
    expect(readPayouts([first, second])).toEqual([first, second]);
  });

  it.each([["null", null], ["nothing", undefined], ["malformed data", [{ place: "first" }]]])("reads %s as no prizes", (_name, value) => {
    expect(readPayouts(value)).toEqual([]);
  });
});
