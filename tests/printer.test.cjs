const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");

const window = {};
const source = fs.readFileSync(path.join(__dirname, "../js/printer.js"), "utf8");
vm.runInNewContext(source, { window });

test("encodes CSV with UTF-8 BOM, escaped quotes, and CRLF rows", () => {
  const output = window.Printer.encodeCsv([
    ["이름", "비고"],
    ["케이블", '길이 "10m", 확인'],
  ]);
  assert.equal(output.charCodeAt(0), 0xFEFF);
  assert.equal(output, '\uFEFF"이름","비고"\r\n"케이블","길이 ""10m"", 확인"');
});

test("neutralizes spreadsheet formula prefixes in untrusted CSV text", () => {
  const output = window.Printer.encodeCsv([["=1+1", " @SUM(A1:A2)"]]);
  assert.equal(output, '\uFEFF"\'=1+1","\' @SUM(A1:A2)"');
});

test("copies the canvas drawing into a preview clone and estimates pages", () => {
  const originalCanvas = { width: 640, height: 260 };
  let drawnFrom = null;
  const clonedCanvas = {
    getContext: () => ({ drawImage: (canvas) => { drawnFrom = canvas; } }),
  };
  const clone = {
    removeAttribute: () => {},
    querySelectorAll: (selector) => selector === "canvas" ? [clonedCanvas] : [],
  };
  const source = {
    cloneNode: () => clone,
    querySelectorAll: () => [originalCanvas],
  };
  const preview = {
    replaceChildren: () => {},
    append: (value) => assert.equal(value, clone),
  };

  assert.equal(window.Printer.preparePreview(source, preview, 45), 3);
  assert.equal(clonedCanvas.width, 640);
  assert.equal(clonedCanvas.height, 260);
  assert.equal(drawnFrom, originalCanvas);
});
