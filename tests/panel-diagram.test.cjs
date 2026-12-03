const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");

const window = {};
const source = fs.readFileSync(path.join(__dirname, "../js/panel-diagram.js"), "utf8");
vm.runInNewContext(source, { window, document: {} });

test("builds panel-to-panel edge counts for horizontal, vertical, and zigzag wiring", () => {
  const build = window.PanelDiagram.buildConnections;
  assert.equal(build({ columns: 4, rows: 3, method: "horizontal" }).edges.length, 9);
  assert.equal(build({ columns: 4, rows: 3, method: "vertical" }).edges.length, 8);

  const zigzag = build({
    columns: 4,
    rows: 3,
    method: "zigzag",
    startPosition: "bottom-right",
    routing: "linear",
  });
  assert.equal(zigzag.edges.length, 11);
  assert.deepEqual(
    JSON.parse(JSON.stringify(zigzag.order[0])),
    { column: 3, row: 2 },
  );
  zigzag.edges.forEach(({ from, to }) => {
    assert.equal(Math.abs(from.column - to.column) + Math.abs(from.row - to.row), 1);
  });
});

test("does not invent paths for custom wiring or render oversized diagrams", () => {
  const build = window.PanelDiagram.buildConnections;
  assert.equal(build({ columns: 4, rows: 3, method: "custom" }).edges.length, 0);
  assert.equal(build({ columns: 20, rows: 19, method: "zigzag" }).tooLarge, true);
  assert.equal(build({ columns: 0, rows: 3, method: "horizontal" }), null);
});
