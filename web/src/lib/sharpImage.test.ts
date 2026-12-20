import { describe, expect, it } from "vitest";
import { SOFT_ABOVE, upscale } from "./sharpImage";

describe("upscale", () => {
  it("a 720px thumb in a 300px box on a 2x screen is sharp enough", () => {
    expect(upscale({ width: 300, height: 225 }, { width: 720, height: 540 }, 2, "cover")).toBeLessThanOrEqual(SOFT_ABOVE);
  });
  it("a portrait thumb cropped into a wide box is soft (cover takes the larger factor)", () => {
    // 540x720 portrait in a 400x300 box at 2x: width needs 800px of 540.
    expect(upscale({ width: 400, height: 300 }, { width: 540, height: 720 }, 2, "cover")).toBeGreaterThan(SOFT_ABOVE);
  });
  it("contain fits inside the box (the smaller factor)", () => {
    expect(upscale({ width: 800, height: 600 }, { width: 720, height: 960 }, 1, "contain")).toBeCloseTo(0.625);
  });
  it("a gallery photo on a large 2x screen needs the full copy", () => {
    expect(upscale({ width: 700, height: 525 }, { width: 720, height: 540 }, 2, "contain")).toBeGreaterThan(SOFT_ABOVE);
  });
  it("an unmeasured box or unloaded image needs nothing", () => {
    expect(upscale({ width: 0, height: 0 }, { width: 720, height: 540 }, 2, "cover")).toBe(0);
    expect(upscale({ width: 300, height: 200 }, { width: 0, height: 0 }, 2, "cover")).toBe(0);
  });
});
