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

test("rejects invalid wall dimensions and panel types", () => {
  assert.equal(window.LedCalculator.calculateWall({ wallWidth: 0, wallHeight: 1, panelType: "standard" }), null);
  assert.equal(window.LedCalculator.calculateWall({ wallWidth: 1, wallHeight: 101, panelType: "square" }), null);
  assert.equal(window.LedCalculator.calculateWall({ wallWidth: 1, wallHeight: 1, panelType: "unknown" }), null);
});
