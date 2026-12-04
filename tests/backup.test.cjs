const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");

const window = {};
const source = fs.readFileSync(path.join(__dirname, "../js/backup.js"), "utf8");
vm.runInNewContext(source, { window });

function validBackup() {
  return {
    format: "ledwallcalculator-backup",
    schemaVersion: 1,
    exportedAt: "2025-01-01T00:00:00.000Z",
    projects: [{
      id: "550e8400-e29b-41d4-a716-446655440000",
      name: "현장 A",
      venue: null,
      event_date: null,
      contact_name: null,
      wall_width: 4,
      wall_height: 3,
      panel_type: "standard",
      materials: [{
        id: "550e8400-e29b-41d4-a716-446655440001",
        name: "HDMI 케이블",
        category: "영상",
        unit: "개",
        notes: null,
        quantity: 2,
      }],
      created_at: "2025-01-01T00:00:00.000Z",
      updated_at: "2025-01-01T00:00:00.000Z",
      version: 1,
      deleted_at: null,
      deleted_by: null,
    }],
    materials: [{
      id: "550e8400-e29b-41d4-a716-446655440001",
      name: "HDMI 케이블",
      category: "영상",
      unit: "개",
      notes: null,
      created_at: "2025-01-01T00:00:00.000Z",
    }],
  };
}

test("accepts an exported backup with valid projects and materials", () => {
  const result = window.Backup.validate(validBackup());
  assert.equal(result.valid, true);
  assert.equal(result.errors.length, 0);

  const mixed = validBackup();
  mixed.projects[0].panel_type = "mixed";
  mixed.projects[0].wall_width = 9.5;
  mixed.projects[0].wall_height = 7.5;
  assert.equal(window.Backup.validate(mixed).valid, true);
});

test("backup API selects the compatible restore RPC by schema version", async () => {
  const calls = [];
  const api = window.Backup.createBackupApi(async (url, options) => {
    calls.push({ url, options });
    return {};
  });
  await api.exportFull();
  await api.restore({ schemaVersion: 3 });
  await api.restore({ schemaVersion: 2 });
  assert.equal(calls[0].url, "/rest/v1/rpc/export_full_backup");
  assert.equal(calls[1].url, "/rest/v1/rpc/restore_full_backup");
  assert.equal(calls[2].url, "/rest/v1/rpc/restore_backup");
});

test("rejects malformed, duplicate, and out-of-range backup records", () => {
  const backup = validBackup();
  backup.projects[0].wall_width = -1;
  const duplicate = validBackup().projects[0];
  duplicate.id = backup.projects[0].id;
  backup.projects.push(duplicate);

  const result = window.Backup.validate(backup);
  assert.equal(result.valid, false);
  assert.ok(result.errors.some((error) => error.includes("필수 값 또는 규격")));

  const duplicatedIds = validBackup();
  duplicatedIds.projects.push({ ...duplicatedIds.projects[0] });
  const duplicateResult = window.Backup.validate(duplicatedIds);
  assert.ok(duplicateResult.errors.some((error) => error.includes("ID가 중복")));
});

test("rejects unsupported backup versions and invalid calendar dates", () => {
  const unsupported = validBackup();
  unsupported.schemaVersion = 3;
  assert.equal(window.Backup.validate(unsupported).valid, false);

  const invalidDate = validBackup();
  invalidDate.projects[0].event_date = "2025-02-30";
  assert.equal(window.Backup.validate(invalidDate).valid, false);

  const invalidExportTimestamp = validBackup();
  invalidExportTimestamp.exportedAt = "yesterday";
  assert.equal(window.Backup.validate(invalidExportTimestamp).valid, false);
});

test("accepts version-two technical settings and controller model catalogs", () => {
  const backup = validBackup();
  backup.schemaVersion = 2;
  backup.controllerModels = [{
    id: "550e8400-e29b-41d4-a716-446655440002",
    manufacturer: "Example",
    model_name: "Controller A",
    port_count: 4,
    port_max_pixels: 100000,
    port_max_width: 512,
    port_max_height: 512,
    total_pixels: 400000,
    notes: null,
    created_at: "2025-01-01T00:00:00.000Z",
    updated_at: "2025-01-01T00:00:00.000Z",
  }];
  backup.projects[0].technical_settings = { wiringMethod: "zigzag" };
  assert.equal(window.Backup.validate(backup).valid, true);

  backup.controllerModels[0].port_count = 0;
  assert.equal(window.Backup.validate(backup).valid, false);
});

test("validates version-three inventory and project equipment backup relationships", () => {
  const backup = validBackup();
  backup.schemaVersion = 3;
  backup.controllerModels = [];
  backup.projects[0].technical_settings = {};
  backup.inventoryItems = [{
    id: "550e8400-e29b-41d4-a716-446655440002",
    name: "LED 패널",
    model: null,
    specification: null,
    quantity: 20,
    unit: "장",
    location: "창고 A",
    notes: null,
    created_at: "2025-01-01T00:00:00.000Z",
    updated_at: "2025-01-01T00:00:00.000Z",
  }];
  backup.projectEquipment = [{
    id: "550e8400-e29b-41d4-a716-446655440003",
    project_id: backup.projects[0].id,
    inventory_item_id: backup.inventoryItems[0].id,
    reserved_quantity: 5,
    checked_out_quantity: 3,
    returned_quantity: 1,
    damaged_quantity: 0,
    lost_quantity: 0,
    checkout_by: null,
    checkout_at: null,
    due_at: null,
    notes: null,
    created_at: "2025-01-01T00:00:00.000Z",
    updated_at: "2025-01-01T00:00:00.000Z",
  }];
  assert.equal(window.Backup.validate(backup).valid, true);

  backup.projectEquipment[0].inventory_item_id = "550e8400-e29b-41d4-a716-446655440004";
  assert.equal(window.Backup.validate(backup).valid, false);
});

test("validates quantities against per-material precision while accepting older backups", () => {
  const legacy = validBackup();
  assert.equal(window.Backup.validate(legacy).valid, true);

  const decimal = validBackup();
  decimal.projects[0].materials[0].quantity = 1.5;
  decimal.projects[0].materials[0].unit = "m";
  assert.equal(window.Backup.validate(decimal).valid, true);

  const invalidInteger = validBackup();
  invalidInteger.projects[0].materials[0].quantity = 1.5;
  assert.equal(window.Backup.validate(invalidInteger).valid, false);

  const invalidType = validBackup();
  invalidType.materials[0].quantity_type = "fractional";
  assert.equal(window.Backup.validate(invalidType).valid, false);
});
