(function () {
  function availableForProject(warehouseAvailable, equipmentRecords, inventoryItemId) {
    if (!Number.isFinite(warehouseAvailable) || !Array.isArray(equipmentRecords)) return null;
    const assignedToProject = equipmentRecords
      .filter((entry) => entry.inventory_item_id === inventoryItemId)
      .reduce((sum, entry) => sum + Math.max(
        0,
        Number(entry.reserved_quantity)
          - Number(entry.returned_quantity)
          - Number(entry.damaged_quantity)
          - Number(entry.lost_quantity),
      ), 0);
    return warehouseAvailable + assignedToProject;
  }

  function shortage(requiredQuantity, availableQuantity) {
    if (!Number.isFinite(requiredQuantity) || !Number.isFinite(availableQuantity)
      || requiredQuantity < 0 || availableQuantity < 0) {
      return null;
    }
    return Math.max(0, requiredQuantity - availableQuantity);
  }

  window.Inventory = { availableForProject, shortage };
})();
