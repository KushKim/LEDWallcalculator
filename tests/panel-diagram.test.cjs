const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");

const window = {};
const source = fs.readFileSync(path.join(__dirname, "../js/panel-diagram.js"), "utf8");

class SvgElement {
  constructor(name = "svg") {
    this.name = name;
    this.children = [];
    this.attributes = {};
    this.id = "";
    this.textContent = "";
  }

  setAttribute(name, value) {
    this.attributes[name] = value;
  }

  replaceChildren(...children) {
    this.children = children;
  }

  append(...children) {
    this.children.push(...children);
  }
}

const document = { createElementNS: (_namespace, name) => new SvgElement(name) };
vm.runInNewContext(source, { window, document });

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

test("places at most one power infeed on each panel and rejects excess feeds", () => {
  const { buildConnections, distributeFeedCount } = window.PanelDiagram;
  const order = buildConnections({
    columns: 4,
    rows: 3,
    method: "zigzag",
  }).order;

  const feeds = distributeFeedCount(order, order.length);
  assert.deepEqual(JSON.parse(JSON.stringify(feeds)), Array(12).fill(1));
  assert.equal(distributeFeedCount(order, order.length + 1), null);
  assert.equal(distributeFeedCount(order, 2.5), null);
});

test("renders data, power, and upward risers together with one feed per panel", () => {
  const svg = new SvgElement();
  svg.id = "combined-connection-diagram";
  window.PanelDiagram.render(svg, {
    columns: 2,
    rows: 2,
    method: "horizontal",
    feedCount: 4,
  });

  const elements = [];
  function collect(element) {
    elements.push(element);
    element.children.forEach(collect);
  }
  collect(svg);
  const countClass = (className) => elements
    .filter((element) => element.attributes.class?.split(" ").includes(className)).length;
  assert.equal(svg.attributes["aria-label"], "LED 패널 데이터·전원 통합 연결도");
  assert.equal(countClass("diagram-edge-data"), 2);
  assert.equal(countClass("diagram-edge-power"), 2);
  assert.equal(countClass("diagram-arrow-data"), 2);
  assert.equal(countClass("diagram-feed-marker"), 4);
  assert.equal(countClass("diagram-power-riser"), 2);
  assert.equal(countClass("diagram-riser-arrow"), 2);

  const invalidSvg = new SvgElement();
  window.PanelDiagram.render(invalidSvg, {
    columns: 2,
    rows: 1,
    method: "horizontal",
    feedCount: 3,
  });
  const invalidElements = [];
  function collectInvalid(element) {
    invalidElements.push(element);
    element.children.forEach(collectInvalid);
  }
  collectInvalid(invalidSvg);
  assert.equal(invalidElements.filter((element) => element.attributes.class === "diagram-feed-marker").length, 0);
  assert.ok(invalidElements.some((element) => element.textContent.includes("패널당 최대 1개")));
});
