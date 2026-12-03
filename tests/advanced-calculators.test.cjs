const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");

const window = {};
const source = fs.readFileSync(path.join(__dirname, "../js/advanced-calculators.js"), "utf8");
vm.runInNewContext(source, { window, Math, Number });

test("calculates single- and three-phase power and applies circuit reserve", () => {
  const single = window.AdvancedCalculators.calculatePower({
    panelCount: 10,
    maxWattsPerPanel: 100,
    averageWattsPerPanel: 60,
    voltage: 200,
    phase: "single",
    circuitAmps: 10,
    reservePercent: 20,
  });
  assert.equal(single.maxWatts, 1000);
  assert.equal(single.averageWatts, 600);
  assert.equal(single.maxCurrent, 5);
  assert.equal(single.circuitCount, 1);
  assert.equal(single.availableAmpsPerCircuit, 8);

  const three = window.AdvancedCalculators.calculatePower({
    panelCount: 10,
    maxWattsPerPanel: 100,
    averageWattsPerPanel: 60,
    voltage: 400,
    phase: "three",
    powerFactor: 0.8,
    circuitAmps: 2,
    reservePercent: 0,
  });
  assert.ok(Math.abs(three.maxCurrent - 1000 / (Math.sqrt(3) * 400 * 0.8)) < 1e-12);
  assert.equal(three.circuitCount, 1);
});

test("rejects missing or inconsistent power specifications", () => {
  const result = window.AdvancedCalculators.calculatePower({
    panelCount: 10,
    maxWattsPerPanel: 50,
    averageWattsPerPanel: 60,
    voltage: 200,
    phase: "single",
    circuitAmps: 10,
    reservePercent: 100,
  });
  assert.equal(result, null);
});

test("allocates non-overlapping tiles within per-port and total controller limits", () => {
  const model = {
    port_count: 6,
    port_max_pixels: 256 * 256 * 4,
    port_max_width: 128 * 4,
    port_max_height: 256 * 4,
    total_pixels: 256 * 256 * 20,
  };
  const allocation = window.AdvancedCalculators.calculatePortAllocation({
    columns: 7,
    rows: 5,
    panelPixelWidth: 128,
    panelPixelHeight: 128,
    model,
  });
  assert.equal(allocation.valid, true);
  assert.equal(allocation.usedPorts, 4);
  assert.equal(allocation.sparePorts, 2);
  const cells = new Set();
  allocation.tiles.forEach((tile) => {
    assert.ok(tile.pixels <= model.port_max_pixels);
    for (let row = tile.row; row < tile.row + tile.rows; row += 1) {
      for (let column = tile.column; column < tile.column + tile.columns; column += 1) {
        const key = `${column},${row}`;
        assert.equal(cells.has(key), false, `overlapping tile cell ${key}`);
        cells.add(key);
      }
    }
  });
  assert.equal(cells.size, 35);
});

test("assigns the first controller port from the configured signal start", () => {
  const allocation = window.AdvancedCalculators.calculatePortAllocation({
    columns: 7,
    rows: 5,
    panelPixelWidth: 128,
    panelPixelHeight: 128,
    startPosition: "bottom-right",
    routing: "zigzag",
    model: {
      port_count: 6,
      port_max_pixels: 128 * 128 * 16,
      port_max_width: 128 * 4,
      port_max_height: 128 * 4,
      total_pixels: 128 * 128 * 35,
    },
  });

  assert.equal(allocation.valid, true);
  assert.ok(allocation.tiles.some((tile) => tile.port === 1
    && tile.row + tile.rows === 5
    && tile.column + tile.columns === 7));
});

test("rejects malformed controller limits, insufficient ports, and total pixel overflow", () => {
  const input = {
    columns: 2,
    rows: 2,
    panelPixelWidth: 128,
    panelPixelHeight: 128,
    model: {
      port_count: 1,
      port_max_pixels: 128 * 128,
      port_max_width: 128,
      port_max_height: 128,
      total_pixels: 128 * 128 * 4,
    },
  };
  assert.equal(window.AdvancedCalculators.calculatePortAllocation(input).valid, false);
  assert.match(
    window.AdvancedCalculators.calculatePortAllocation({
      ...input,
      model: { ...input.model, port_count: 4, port_max_pixels: 128 * 128 * 4, total_pixels: 1 },
    }).reason,
    /총 픽셀/,
  );
  assert.equal(
    window.AdvancedCalculators.calculatePortAllocation({
      ...input,
      model: { ...input.model, port_max_pixels: 0 },
    }).valid,
    false,
  );
});

test("calculates wiring by direction and rounds spare cable counts upward", () => {
  const calc = window.AdvancedCalculators.calculateWiring;
  assert.deepEqual(JSON.parse(JSON.stringify(calc({
    columns: 4,
    rows: 3,
    method: "horizontal",
    sparePercent: 10,
  }))), { baseCount: 9, spareCount: 1, totalCount: 10 });
  assert.equal(calc({ columns: 4, rows: 3, method: "vertical" }).baseCount, 8);
  assert.equal(calc({ columns: 4, rows: 3, method: "zigzag" }).baseCount, 11);
  assert.equal(calc({ columns: 4, rows: 3, method: "custom", customCount: 5 }).baseCount, 5);
  assert.equal(calc({ columns: 0, rows: 3, method: "horizontal" }), null);
});
