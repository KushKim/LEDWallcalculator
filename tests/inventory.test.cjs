const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");

const window = {};
const source = fs.readFileSync(path.join(__dirname, "../js/inventory.js"), "utf8");
vm.runInNewContext(source, { window, Number, Math });

test("adds this project's reserved and outstanding equipment to warehouse availability", () => {
  const projectEquipment = [
    {
      inventory_item_id: "item-a",
      reserved_quantity: 8,
      returned_quantity: 2,
      damaged_quantity: 1,
      lost_quantity: 0,
    },
    {
      inventory_item_id: "item-b",
      reserved_quantity: 20,
      returned_quantity: 0,
      damaged_quantity: 0,
      lost_quantity: 0,
    },
  ];
  assert.equal(window.Inventory.availableForProject(3, projectEquipment, "item-a"), 8);
  assert.equal(window.Inventory.shortage(10, 8), 2);
  assert.equal(window.Inventory.shortage(5, 8), 0);
});

test("rejects invalid quantities instead of reporting a plausible shortage", () => {
  assert.equal(window.Inventory.availableForProject(Number.NaN, [], "item-a"), null);
  assert.equal(window.Inventory.shortage(-1, 4), null);
});
