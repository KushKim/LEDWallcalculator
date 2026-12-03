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

test("inventory API centralizes item and transactional movement requests", async () => {
  const calls = [];
  const api = window.Inventory.createInventoryApi(async (url, options) => {
    calls.push({ url, options });
    return [];
  });

  await api.listItems();
  await api.listProjectEquipment("project/1");
  assert.match(calls[1].url, /project_id=eq\.project%2F1/);
  await api.saveItem({ name: "Panel" }, "item/1");
  assert.equal(calls[2].options.method, "PATCH");
  await api.removeItem("item/1");
  assert.equal(calls[3].options.method, "DELETE");
  await api.recordMovement({
    projectId: "project/1",
    inventoryItemId: "item/1",
    action: "checkout",
    quantity: 2,
    checkoutBy: "crew",
    dueAt: "2026-12-10",
  });
  assert.equal(calls[4].url, "/rest/v1/rpc/record_equipment_movement");
  assert.deepEqual(JSON.parse(JSON.stringify(calls[4].options.body)), {
    p_project_id: "project/1",
    p_inventory_item_id: "item/1",
    p_action: "checkout",
    p_quantity: 2,
    p_checkout_by: "crew",
    p_due_at: "2026-12-10",
  });
});
