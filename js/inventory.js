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

  function createInventoryApi(request) {
    function listItems() {
      return request(
        "/rest/v1/inventory_availability?select=id,name,model,specification,quantity,available_quantity,unit,location,notes,updated_at&order=name.asc",
      );
    }

    function listProjectEquipment(projectId) {
      return request(
        `/rest/v1/project_equipment?select=id,project_id,inventory_item_id,reserved_quantity,checked_out_quantity,returned_quantity,damaged_quantity,lost_quantity,checkout_by,checkout_at,due_at,notes,inventory_items(name,unit)&project_id=eq.${encodeURIComponent(projectId)}&order=created_at.asc`,
      );
    }

    function saveItem(item, itemId = null) {
      const path = itemId
        ? `/rest/v1/inventory_items?id=eq.${encodeURIComponent(itemId)}&select=id`
        : "/rest/v1/inventory_items?select=id";
      return request(path, { method: itemId ? "PATCH" : "POST", body: item });
    }

    function removeItem(itemId) {
      return request(`/rest/v1/inventory_items?id=eq.${encodeURIComponent(itemId)}`, {
        method: "DELETE",
      });
    }

    function recordMovement({
      projectId,
      inventoryItemId,
      action,
      quantity,
      checkoutBy = null,
      dueAt = null,
    }) {
      return request("/rest/v1/rpc/record_equipment_movement", {
        method: "POST",
        body: {
          p_project_id: projectId,
          p_inventory_item_id: inventoryItemId,
          p_action: action,
          p_quantity: quantity,
          p_checkout_by: checkoutBy,
          p_due_at: dueAt,
        },
      });
    }

    return { listItems, listProjectEquipment, saveItem, removeItem, recordMovement };
  }

  window.Inventory = { availableForProject, shortage, createInventoryApi };
})();
