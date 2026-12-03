const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");

const window = {};
const source = fs.readFileSync(path.join(__dirname, "../js/utils.js"), "utf8");
vm.runInNewContext(source, { window });

test("formats localized numbers and meter values for the UI", () => {
  assert.equal(window.AppUtils.formatNumber(12345), "12,345");
  assert.equal(window.AppUtils.formatMeters(2.345), "2.35m");
});
