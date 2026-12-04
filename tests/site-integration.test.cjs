const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");

const root = path.join(__dirname, "..");
const html = fs.readFileSync(path.join(root, "index.html"), "utf8");

test("provides unique element IDs and loads required modules before the app", () => {
  const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map((match) => match[1]);
  assert.equal(new Set(ids).size, ids.length, "HTML must not contain duplicate IDs");

  const scripts = [...html.matchAll(/<script\s+src="([^"]+)"/g)].map((match) => match[1]);
  for (const script of scripts.filter((source) => !/^https?:/.test(source))) {
    assert.ok(fs.existsSync(path.join(root, script)), `missing script: ${script}`);
  }
  assert.ok(scripts.indexOf("js/calculator.js") < scripts.indexOf("app.js"));
  assert.ok(scripts.indexOf("js/printer.js") < scripts.indexOf("app.js"));
  assert.ok(scripts.indexOf("js/inventory.js") < scripts.indexOf("app.js"));
  assert.ok(scripts.indexOf("js/advanced-calculators.js") < scripts.indexOf("app.js"));
  assert.ok(scripts.indexOf("js/projects.js") < scripts.indexOf("app.js"));
  assert.ok(scripts.indexOf("js/materials.js") < scripts.indexOf("app.js"));
  assert.ok(scripts.indexOf("js/history.js") < scripts.indexOf("app.js"));
  assert.ok(scripts.indexOf("js/controllers.js") < scripts.indexOf("app.js"));
  assert.ok(scripts.indexOf("js/roles.js") < scripts.indexOf("app.js"));
  assert.ok(scripts.indexOf("js/panel-diagram.js") < scripts.indexOf("app.js"));
  assert.ok(scripts.indexOf("js/utils.js") < scripts.indexOf("app.js"));
  assert.match(html, /id="combined-connection-diagram"/);
  assert.match(html, /id="print-combined-connection-diagram"/);
  assert.match(html, /패널당 최대 1개/);
  assert.match(html, /value="mixed"/);
  assert.match(html, /혼합 계산/);
  assert.match(html, /id="mixed-square-position"/);
  assert.match(html, /id="checkerboard-zoom-in"/);
  assert.match(html, /id="checkerboard-zoom-out"/);
  assert.match(html, /id="show-data-routing"/);
  assert.match(html, /id="show-power-routing"/);
});

test("uses the calculated panel dimensions when drawing the checkerboard", () => {
  const app = fs.readFileSync(path.join(root, "app.js"), "utf8");
  assert.match(
    app,
    /updateCheckerboard\(columns, rows, currentCalculation\.panelWidth \/ currentCalculation\.panelHeight\)/,
  );
  assert.match(app, /mixedRowDefinitions\.push\(\{ kind: "standard" \}\)/);
  assert.match(app, /mixedRowDefinitions\[row\]\?\.kind === "square"/);
  assert.match(app, /function drawCheckerboardPanelNumbers/);
  assert.match(app, /function drawCheckerboardWiring/);
  assert.match(app, /drawCheckerboardWiring\(\{/);
});

test("ships phase migrations in order and includes them in backup/restore coverage", () => {
  const phase3 = fs.readFileSync(path.join(root, "supabase/migrations/003_phase3_calculators.sql"), "utf8");
  const phase4 = fs.readFileSync(path.join(root, "supabase/migrations/004_phase4_inventory.sql"), "utf8");
  const phase5 = fs.readFileSync(path.join(root, "supabase/migrations/005_mixed_panels.sql"), "utf8");
  assert.match(phase3, /add column if not exists technical_settings/);
  assert.match(phase3, /create table if not exists public\.controller_models/);
  assert.match(phase4, /create table if not exists public\.inventory_items/);
  assert.match(phase4, /function public\.record_equipment_movement/);
  assert.match(phase4, /function public\.export_full_backup/);
  assert.match(phase4, /function public\.restore_full_backup/);
  assert.match(phase4, /^begin;/);
  assert.match(phase4, /commit;\s*$/);
  assert.match(phase5, /panel_type_check/);
  assert.match(phase5, /'mixed'/);
});
