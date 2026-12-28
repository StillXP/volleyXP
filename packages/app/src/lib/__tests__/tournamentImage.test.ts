import { describe, expect, it } from "vitest";
import { cropTo2by1 } from "../tournamentImage";

describe("cropTo2by1", () => {
  it("cuts the middle out of a picture that is too tall, and shrinks it", () => {
    expect(cropTo2by1(3000, 4000)).toEqual({ x: 0, y: 1250, w: 3000, h: 1500, width: 1280, height: 640 });
  });
  it("cuts the sides off one that is too wide", () => {
    expect(cropTo2by1(3000, 1000)).toEqual({ x: 500, y: 0, w: 2000, h: 1000, width: 1280, height: 640 });
  });
  it("never makes a small one larger", () => {
    expect(cropTo2by1(600, 600)).toEqual({ x: 0, y: 150, w: 600, h: 300, width: 600, height: 300 });
  });
});
