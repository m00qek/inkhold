import { describe, it, expect } from "vitest";
import { clampRasterScale, fitScaleIn, MAX_RASTER_PIXELS } from "../../src/pages/pdf/pdfPageRenderer";

describe("the fit", () => {
  const box = { w: 800, h: 600 };

  it("takes the BINDING term — the page has to fit both ways", () => {
    expect(fitScaleIn(595, 842, box, false)).toBeCloseTo(600 / 842, 12);
    expect(fitScaleIn(842, 595, box, false)).toBeCloseTo(800 / 842, 12);
  });

  it("drops the height term for `Fit ⇔` (fit width), and runs off the bottom", () => {
    expect(fitScaleIn(595, 842, box, true)).toBeCloseTo(800 / 595, 12);
    expect(fitScaleIn(595, 842, box, true)).toBeGreaterThan(fitScaleIn(595, 842, box, false));
  });

  it("is ASCENDING on a portrait page, which is what the stepper's arrows promise", () => {
    // `Fit ⇕` -> `Fit ⇔` must be a step up.
    expect(fitScaleIn(595, 842, box, true)).toBeGreaterThanOrEqual(
      fitScaleIn(595, 842, box, false),
    );
  });

  it("COINCIDES where width was already binding — the page telling the truth", () => {
    expect(fitScaleIn(842, 595, box, true)).toBeCloseTo(fitScaleIn(842, 595, box, false), 12);
  });

  it("answers 1 for a page that will not measure, rather than a division by zero", () => {
    expect(fitScaleIn(0, 842, box, false)).toBe(1);
    expect(fitScaleIn(595, 0, box, false)).toBe(1);
    expect(fitScaleIn(-1, -1, box, true)).toBe(1);
  });

  it("scales with the box, which is why a panel toggle has to repaint", () => {
    const wide = fitScaleIn(595, 842, { w: 800, h: 600 }, true);
    const narrow = fitScaleIn(595, 842, { w: 480, h: 600 }, true);
    expect(narrow).toBeLessThan(wide);
  });
});

describe("the area clamp", () => {
  it("leaves a raster under the ceiling exactly alone", () => {
    expect(clampRasterScale(595, 842, 2)).toBe(2);
  });

  it("cuts one over it back to the ceiling, not to a fixed scale", () => {
    // A panel-sized page at 300% on a 2x screen: 1404 x 1872 at 6 is ~95 Mpx.
    const cut = clampRasterScale(1404, 1872, 6);
    expect(cut).toBeLessThan(6);
    expect(1404 * cut * (1872 * cut)).toBeCloseTo(MAX_RASTER_PIXELS, 3);
  });

  it("clamps by AREA, so a small page at the same zoom is NOT cut", () => {
    // A pixel ceiling, not a scale one: page sizes span 7x.
    expect(clampRasterScale(200, 200, 6)).toBe(6);
    expect(clampRasterScale(1404, 1872, 6)).toBeLessThan(6);
  });

  it("is monotonic — asking for more never gets you less", () => {
    const a = clampRasterScale(1404, 1872, 4);
    const b = clampRasterScale(1404, 1872, 6);
    expect(b).toBeGreaterThanOrEqual(a);
  });
});

describe("a book's page (1200 x 1600 units, not points)", () => {
  // Nothing here may assume a page is in points: a book's comes from the
  // reader's layout box (`INK_BOOK_WIDTH`/`HEIGHT` in pdf_shim.c).
  const W = 1200, H = 1600;

  it("fits the box as a letter page would, whatever its units", () => {
    const box = { w: 600, h: 800 };
    expect(W * fitScaleIn(W, H, box, false)).toBeCloseTo(600);
    expect(H * fitScaleIn(W, H, box, false)).toBeCloseTo(800);
    expect(fitScaleIn(W, H, box, true) * W).toBeCloseTo(600);
  });

  it("is capped by pixels, so 300% on a 2x screen stays within the decoder's budget", () => {
    const wanted = fitScaleIn(W, H, { w: 900, h: 1200 }, false) * 3 * 2;
    const got = clampRasterScale(W, H, wanted);
    expect(W * got * (H * got)).toBeLessThanOrEqual(MAX_RASTER_PIXELS + 1);
    // At 2x (the PNG export's scale) a book's page is under the cap: 7.7 M px.
    expect(clampRasterScale(W, H, 2)).toBe(2);
  });
});
