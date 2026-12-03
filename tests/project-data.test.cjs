const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");

const window = {};
const source = fs.readFileSync(path.join(__dirname, "../js/project-data.js"), "utf8");
vm.runInNewContext(source, { window, URLSearchParams });

test("builds server-side project search, filters, order, and bounded pagination", () => {
  const query = new URL(`https://example.test${window.ProjectData.buildProjectQuery({
    search: 'Hall "A"',
    date: "2026-12-03",
    contact: "홍길동",
    offset: 30,
    limit: 30,
  })}`);
  assert.equal(query.searchParams.get("limit"), "30");
  assert.equal(query.searchParams.get("offset"), "30");
  assert.equal(query.searchParams.get("order"), "updated_at.desc,id.asc");
  assert.equal(query.searchParams.get("event_date"), "eq.2026-12-03");
  assert.equal(query.searchParams.get("contact_name"), 'ilike."홍길동"');
  assert.match(query.searchParams.get("or"), /name\.ilike/);
  assert.match(query.searchParams.get("or"), /venue\.ilike/);
  assert.match(query.searchParams.get("or"), /contact_name\.ilike/);
  assert.ok(query.searchParams.get("or").includes('\\"A\\"'));
});

test("queries deleted projects in deletion order and parses exact result counts", () => {
  const query = new URL(`https://example.test${window.ProjectData.buildProjectQuery({ deleted: true })}`);
  assert.equal(query.searchParams.get("deleted_at"), "not.is.null");
  assert.equal(query.searchParams.get("order"), "deleted_at.desc,id.asc");
  assert.equal(window.ProjectData.parseContentRange("0-29/1400"), 1400);
  assert.equal(window.ProjectData.parseContentRange("*/0"), 0);
  assert.equal(window.ProjectData.parseContentRange("0-29/*"), null);
});

test("caps project page size and normalizes invalid offsets", () => {
  const query = new URL(`https://example.test${window.ProjectData.buildProjectQuery({
    limit: 5000,
    offset: -10,
  })}`);
  assert.equal(query.searchParams.get("limit"), "30");
  assert.equal(query.searchParams.get("offset"), "0");
});

test("enforces unit quantity precision and safe numeric bounds", () => {
  assert.equal(window.ProjectData.inferQuantityType("m"), "decimal");
  assert.equal(window.ProjectData.inferQuantityType("개"), "integer");
  assert.equal(window.ProjectData.isValidQuantity(1.25, "decimal"), true);
  assert.equal(window.ProjectData.isValidQuantity(1.25, "integer"), false);
  assert.equal(window.ProjectData.isValidQuantity(-1, "decimal"), false);
  assert.equal(window.ProjectData.isValidQuantity(1000001, "integer"), false);
});
