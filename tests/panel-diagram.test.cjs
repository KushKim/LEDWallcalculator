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
  const horizontal = build({ columns: 4, rows: 3, method: "horizontal" });
  const vertical = build({ columns: 4, rows: 3, method: "vertical" });
  assert.equal(horizontal.edges.length, 9);
  assert.equal(vertical.edges.length, 8);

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
  [horizontal, vertical, zigzag].forEach((connections) => {
    const incoming = new Map();
    const outgoing = new Map();
    connections.edges.forEach(({ from, to }) => {
      assert.equal(Math.abs(from.column - to.column) + Math.abs(from.row - to.row), 1);
      const fromKey = `${from.column},${from.row}`;
      const toKey = `${to.column},${to.row}`;
      outgoing.set(fromKey, (outgoing.get(fromKey) || 0) + 1);
      incoming.set(toKey, (incoming.get(toKey) || 0) + 1);
    });
    [...incoming.values(), ...outgoing.values()].forEach((degree) => {
      assert.ok(degree <= 1);
    });
  });
});

test("does not invent paths for custom wiring or render oversized diagrams", () => {
  const build = window.PanelDiagram.buildConnections;
  assert.equal(build({ columns: 4, rows: 3, method: "custom" }).edges.length, 0);
  assert.equal(build({ columns: 20, rows: 19, method: "zigzag" }).tooLarge, true);
  assert.equal(build({ columns: 0, rows: 3, method: "horizontal" }), null);
});

test("splits independent routes into straight, non-branching power segments", () => {
  const { buildConnections, buildPowerRoutes } = window.PanelDiagram;
  const connections = buildConnections({
    columns: 4,
    rows: 3,
    method: "vertical",
  });
  const routes = buildPowerRoutes(connections.powerPaths, 4, 12);
  assert.equal(routes.valid, true);
  assert.equal(routes.feedStarts.length, 4);
  assert.equal(routes.edges.length, 8);
  routes.edges.forEach(({ from, to }) => {
    assert.equal(from.column, to.column);
    assert.equal(from.row, to.row + 1);
  });

  const incoming = new Map();
  const outgoing = new Map();
  routes.edges.forEach(({ from, to }) => {
    const fromKey = `${from.column},${from.row}`;
    const toKey = `${to.column},${to.row}`;
    outgoing.set(fromKey, (outgoing.get(fromKey) || 0) + 1);
    incoming.set(toKey, (incoming.get(toKey) || 0) + 1);
  });
  [...incoming.values(), ...outgoing.values()].forEach((degree) => {
    assert.ok(degree <= 1);
  });
  routes.feedStarts.forEach((start) => {
    assert.equal(incoming.get(`${start.column},${start.row}`) || 0, 0);
  });

  assert.equal(buildPowerRoutes(connections.powerPaths, 1, 12).valid, false);
  assert.equal(buildPowerRoutes(connections.powerPaths, 13, 12).valid, false);
  assert.equal(buildPowerRoutes(connections.powerPaths, 2.5, 12).valid, false);
});

test("renders directed vertical power paths without risers or branching", () => {
  const svg = new SvgElement();
  svg.id = "combined-connection-diagram";
  window.PanelDiagram.render(svg, {
    columns: 2,
    rows: 3,
    method: "vertical",
    feedCount: 2,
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
  assert.equal(countClass("diagram-edge-data"), 4);
  assert.equal(countClass("diagram-edge-power"), 4);
  assert.equal(countClass("diagram-arrow-data"), 4);
  assert.equal(countClass("diagram-arrow-power"), 4);
  assert.equal(countClass("diagram-feed-marker"), 2);
  assert.equal(countClass("diagram-power-riser"), 0);
  assert.equal(countClass("diagram-riser-arrow"), 0);

  const invalidSvg = new SvgElement();
  window.PanelDiagram.render(invalidSvg, {
    columns: 2,
    rows: 2,
    method: "horizontal",
    feedCount: 1,
  });
  const invalidElements = [];
  function collectInvalid(element) {
    invalidElements.push(element);
    element.children.forEach(collectInvalid);
  }
  collectInvalid(invalidSvg);
  assert.equal(invalidElements.filter((element) => element.attributes.class === "diagram-feed-marker").length, 0);
  assert.ok(invalidElements.some((element) => element.textContent.includes("독립 경로")));
});

test("can independently hide data or power paths in the connection diagram", () => {
  const svg = new SvgElement();
  window.PanelDiagram.render(svg, {
    columns: 3,
    rows: 1,
    method: "horizontal",
    feedCount: 1,
    showData: false,
    showPower: true,
  });
  const elements = [];
  function collect(element) {
    elements.push(element);
    element.children.forEach(collect);
  }
  collect(svg);
  const classes = elements.map((element) => element.attributes.class || "");
  assert.equal(classes.filter((value) => value.includes("diagram-edge-data")).length, 0);
  assert.ok(classes.some((value) => value.includes("diagram-edge-power")));

  window.PanelDiagram.render(svg, {
    columns: 3,
    rows: 1,
    method: "horizontal",
    feedCount: 1,
    showData: true,
    showPower: false,
  });
  elements.length = 0;
  collect(svg);
  const powerClasses = elements.map((element) => element.attributes.class || "");
  assert.equal(powerClasses.filter((value) => value.includes("diagram-edge-power")).length, 0);
  assert.equal(powerClasses.filter((value) => value.includes("diagram-feed-marker")).length, 0);
});
