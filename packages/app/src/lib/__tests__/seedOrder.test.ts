import { expect, it } from "vitest";
import { moveToSeed } from "../seedOrder";

it.each([
  ["c", 1, "cabd"], ["a", 3, "bcad"], ["a", 4, "bcda"], ["d", 2, "adbc"], ["b", 2, "abcd"],
])("moves %s to seed %i, shifting the teams between", (id, seed, order) => {
  expect(moveToSeed([..."abcd"], id, seed).join("")).toBe(order);
});
