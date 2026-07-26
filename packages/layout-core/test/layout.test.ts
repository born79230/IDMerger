import assert from "node:assert/strict";
import test from "node:test";
import {
  calculateLayout,
  fitWithin,
  mmToPixels,
} from "../src/index.ts";

const closeTo = (actual: number, expected: number, tolerance = 0.001) => {
  assert.ok(
    Math.abs(actual - expected) <= tolerance,
    `expected ${actual} to be within ${tolerance} of ${expected}`,
  );
};

test("converts A4 at 300 DPI to standard pixel dimensions", () => {
  assert.equal(mmToPixels(210, 300), 2480);
  assert.equal(mmToPixels(297, 300), 3508);
});

test("fits an image without changing its aspect ratio", () => {
  const result = fitWithin({ width: 1200, height: 800 }, 600, 300);
  closeTo(result.width, 450);
  closeTo(result.height, 300);
  closeTo(result.width / result.height, 1.5);
});

test("centres two sides as one group and preserves the exact gap", () => {
  const layout = calculateLayout({
    paper: {
      widthMm: 210,
      heightMm: 297,
      dpi: 300,
      marginMm: 18,
      gapMm: 12,
    },
    front: { width: 856, height: 540 },
    back: { width: 856, height: 540 },
  });

  closeTo(layout.front.x + layout.front.width / 2, layout.page.width / 2);
  closeTo(layout.back.x + layout.back.width / 2, layout.page.width / 2);
  closeTo(layout.back.y - (layout.front.y + layout.front.height), layout.gap);
  closeTo(
    (layout.front.y + layout.back.y + layout.back.height) / 2,
    layout.page.height / 2,
  );
  closeTo(
    layout.front.y,
    layout.page.height - (layout.back.y + layout.back.height),
  );
});

test("keeps both images inside page margins", () => {
  const layout = calculateLayout({
    paper: {
      widthMm: 100,
      heightMm: 160,
      dpi: 200,
      marginMm: 10,
      gapMm: 8,
    },
    front: { width: 4000, height: 1000 },
    back: { width: 1000, height: 4000 },
  });

  for (const placement of [layout.front, layout.back]) {
    assert.ok(placement.x >= layout.margin - 0.001);
    assert.ok(placement.x + placement.width <= layout.page.width - layout.margin + 0.001);
    assert.ok(placement.y >= layout.margin - 0.001);
    assert.ok(placement.y + placement.height <= layout.page.height - layout.margin + 0.001);
  }
});

test("places a standard ID-1 card at its exact physical size", () => {
  const layout = calculateLayout({
    paper: {
      widthMm: 210,
      heightMm: 297,
      dpi: 300,
      marginMm: 18,
      gapMm: 12,
    },
    front: { width: 1600, height: 1009 },
    back: { width: 1600, height: 1009 },
    physicalCard: { widthMm: 85.6, heightMm: 54 },
  });

  assert.equal(layout.front.width, mmToPixels(85.6, 300));
  assert.equal(layout.front.height, mmToPixels(54, 300));
  assert.equal(layout.back.width, mmToPixels(85.6, 300));
  assert.equal(layout.back.height, mmToPixels(54, 300));
  closeTo(layout.front.x + layout.front.width / 2, layout.page.width / 2);
  closeTo(layout.back.x + layout.back.width / 2, layout.page.width / 2);
  closeTo(
    (layout.front.y + layout.back.y + layout.back.height) / 2,
    layout.page.height / 2,
  );
});

test("rejects a physical card size that cannot fit on the page", () => {
  assert.throws(
    () =>
      calculateLayout({
        paper: {
          widthMm: 100,
          heightMm: 100,
          dpi: 300,
          marginMm: 10,
          gapMm: 10,
        },
        front: { width: 1000, height: 1000 },
        back: { width: 1000, height: 1000 },
        physicalCard: { widthMm: 90, heightMm: 45 },
      }),
    /does not fit/,
  );
});
