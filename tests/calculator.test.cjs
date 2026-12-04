const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");

const window = {};
const source = fs.readFileSync(path.join(__dirname, "../js/calculator.js"), "utf8");
vm.runInNewContext(source, { window, Number, Math });

test("calculates standard 500x1000mm panels and ten-panel boxes", () => {
  const result = window.LedCalculator.calculateWall({
    wallWidth: 4,
    wallHeight: 3,
    panelType: "standard",
  });
  assert.equal(result.columns, 8);
  assert.equal(result.rows, 3);
  assert.equal(result.panelCount, 24);
  assert.equal(result.boxCount, 3);
  assert.equal(result.panelPixelWidth, 128);
  assert.equal(result.panelPixelHeight, 256);
  assert.equal(result.jumperCount, 21);
});

test("calculates 500x500mm square panels and rounds exact dimensions consistently", () => {
  const result = window.LedCalculator.calculateWall({
    wallWidth: 4,
    wallHeight: 3,
    panelType: "square",
  });
  assert.equal(result.columns, 8);
  assert.equal(result.rows, 6);
  assert.equal(result.panelCount, 48);
  assert.equal(result.boxCount, 5);
  assert.equal(result.panelPixelHeight, 128);
  assert.equal(result.jumperCount, 42);
  assert.equal(
    window.LedCalculator.calculateWall({
      wallWidth: 1.5,
      wallHeight: 1,
      panelType: "standard",
    }).columns,
    3,
  );
});

test("fills a decimal wall height with standard panels and a square residual band", () => {
  const bottom = window.LedCalculator.calculateWall({
    wallWidth: 9.5,
    wallHeight: 7.5,
    panelType: "mixed",
    squarePosition: "bottom",
  });
  assert.equal(bottom.columns, 19);
  assert.equal(bottom.rows, 8);
  assert.equal(bottom.standardRows, 7);
  assert.equal(bottom.squareRows, 1);
  assert.equal(bottom.standardPanelCount, 133);
  assert.equal(bottom.squarePanelCount, 19);
  assert.equal(bottom.panelCount, 152);
  assert.equal(bottom.standardBoxCount, 14);
  assert.equal(bottom.squareBoxCount, 2);
  assert.equal(bottom.boxCount, 16);
  assert.equal(bottom.installedWidth, 9.5);
  assert.equal(bottom.installedHeight, 7.5);
  assert.equal(bottom.resolutionWidth, 2432);
  assert.equal(bottom.resolutionHeight, 1920);
  assert.equal(bottom.squarePosition, "bottom");

  const top = window.LedCalculator.calculateWall({
    wallWidth: 9.5,
    wallHeight: 7.5,
    panelType: "mixed",
    squarePosition: "top",
  });
  assert.equal(top.squarePosition, "top");
  assert.equal(top.panelCount, 152);
});

test("rejects invalid wall dimensions and panel types", () => {
  assert.equal(window.LedCalculator.calculateWall({ wallWidth: 0, wallHeight: 1, panelType: "standard" }), null);
  assert.equal(window.LedCalculator.calculateWall({ wallWidth: 1, wallHeight: 101, panelType: "square" }), null);
  assert.equal(window.LedCalculator.calculateWall({ wallWidth: 1, wallHeight: 1, panelType: "unknown" }), null);
  assert.equal(window.LedCalculator.calculateWall({ wallWidth: 9.5, wallHeight: 7.5, panelType: "mixed", squarePosition: "middle" }), null);
});
