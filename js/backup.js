(function () {
  const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

  function isRecord(value) {
    return value !== null && typeof value === "object" && !Array.isArray(value);
  }

  function validText(value, maxLength, nullable = false) {
    return (nullable && value === null)
      || (typeof value === "string" && value.length <= maxLength);
  }

  function validRequiredText(value, maxLength) {
    return typeof value === "string"
      && value.trim().length > 0
      && value.trim().length <= maxLength;
  }

  function validDate(value) {
    if (value === null) return true;
    if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    const date = new Date(`${value}T00:00:00.000Z`);
    return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
  }

  function validTimestamp(value, nullable = false) {
    return (nullable && value === null)
      || (typeof value === "string"
        && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/.test(value)
        && Number.isFinite(Date.parse(value)));
  }

  function inferQuantityType(unit) {
    return /^(m|meter|meters|미터|cm|mm|km|kg|g|l|ml|리터)$/i.test(String(unit || "").trim())
      ? "decimal"
      : "integer";
  }

  function validQuantity(value, type, unit) {
    const quantityType = type || inferQuantityType(unit);
    return typeof value === "number"
      && Number.isFinite(value)
      && value > 0
      && value <= 1000000
      && (quantityType === "decimal" || (quantityType === "integer" && Number.isInteger(value)));
  }

  function validate(backup) {
    const errors = [];
    const supportedVersion = isRecord(backup) && [1, 2, 3].includes(backup.schemaVersion);
    if (!isRecord(backup)
      || backup.format !== "ledwallcalculator-backup"
      || !supportedVersion
      || !validTimestamp(backup.exportedAt)
      || !Array.isArray(backup.projects)
      || !Array.isArray(backup.materials)
      || (backup.schemaVersion >= 2 && !Array.isArray(backup.controllerModels))
      || (backup.schemaVersion === 3
        && (!Array.isArray(backup.inventoryItems) || !Array.isArray(backup.projectEquipment)))) {
      return { valid: false, errors: ["지원하지 않는 백업 형식입니다."] };
    }

    if (backup.projects.length > 10000
      || backup.materials.length > 10000
      || (backup.controllerModels?.length || 0) > 10000
      || (backup.inventoryItems?.length || 0) > 10000
      || (backup.projectEquipment?.length || 0) > 10000) {
      return { valid: false, errors: ["프로젝트 또는 자재가 10,000개를 초과합니다."] };
    }

    const projectIds = new Set();
    backup.projects.forEach((project, index) => {
      const label = `프로젝트 ${index + 1}`;
      if (!isRecord(project)
        || !uuidPattern.test(project.id || "")
        || !validRequiredText(project.name, 80)
        || !validText(project.venue, 80, true)
        || !validText(project.contact_name, 40, true)
        || !validDate(project.event_date)
        || typeof project.wall_width !== "number"
        || !Number.isFinite(project.wall_width)
        || project.wall_width < 0.1
        || project.wall_width > 100
        || typeof project.wall_height !== "number"
        || !Number.isFinite(project.wall_height)
        || project.wall_height < 0.1
        || project.wall_height > 100
        || !["standard", "square", "mixed"].includes(project.panel_type)
        || !Array.isArray(project.materials)
        || (backup.schemaVersion >= 2
          && (!isRecord(project.technical_settings)
            || Object.keys(project.technical_settings).length > 100))
        || !validTimestamp(project.created_at)
        || !validTimestamp(project.deleted_at, true)
        || !validTimestamp(project.updated_at)
        || !(project.deleted_by === null || uuidPattern.test(project.deleted_by || ""))) {
        errors.push(`${label}의 필수 값 또는 규격이 올바르지 않습니다.`);
        return;
      }
      if (projectIds.has(project.id)) errors.push(`${label} ID가 중복되었습니다.`);
      projectIds.add(project.id);

      project.materials.forEach((item, itemIndex) => {
        if (!isRecord(item)
          || !(item.id === null || uuidPattern.test(item.id || ""))
          || !validRequiredText(item.name, 80)
          || !validRequiredText(item.category, 40)
          || !validRequiredText(item.unit, 20)
          || !validText(item.notes, 120, true)
          || !(item.quantity_type === undefined || ["integer", "decimal"].includes(item.quantity_type))
          || !validQuantity(item.quantity, item.quantity_type, item.unit)) {
          errors.push(`${label}의 자재 ${itemIndex + 1} 항목이 올바르지 않습니다.`);
        }
      });
    });

    const materialIds = new Set();
    const materialNames = new Set();
    backup.materials.forEach((material, index) => {
      const label = `자재 ${index + 1}`;
      if (!isRecord(material)
        || !uuidPattern.test(material.id || "")
        || !validRequiredText(material.name, 80)
        || !validRequiredText(material.category, 40)
        || !validRequiredText(material.unit, 20)
        || !validText(material.notes, 120, true)
        || !(material.quantity_type === undefined || ["integer", "decimal"].includes(material.quantity_type))
        || !validTimestamp(material.created_at)) {
        errors.push(`${label}의 필수 값 또는 규격이 올바르지 않습니다.`);
        return;
      }
      if (materialIds.has(material.id)) errors.push(`${label} ID가 중복되었습니다.`);
      if (materialNames.has(material.name)) errors.push(`${label} 이름이 중복되었습니다.`);
      materialIds.add(material.id);
      materialNames.add(material.name);
    });

    const controllerIds = new Set();
    const controllerNames = new Set();
    (backup.controllerModels || []).forEach((model, index) => {
      const label = `컨트롤러 ${index + 1}`;
      if (!isRecord(model)
        || !uuidPattern.test(model.id || "")
        || !validRequiredText(model.manufacturer, 80)
        || !validRequiredText(model.model_name, 80)
        || !Number.isInteger(model.port_count)
        || model.port_count < 1
        || model.port_count > 256
        || !Number.isSafeInteger(model.port_max_pixels)
        || model.port_max_pixels < 1
        || !Number.isInteger(model.port_max_width)
        || model.port_max_width < 1
        || !Number.isInteger(model.port_max_height)
        || model.port_max_height < 1
        || !Number.isSafeInteger(model.total_pixels)
        || model.total_pixels < 1
        || !validText(model.notes, 300, true)
        || !validTimestamp(model.created_at)
        || !validTimestamp(model.updated_at)) {
        errors.push(`${label}의 사양이 올바르지 않습니다.`);
        return;
      }
      const normalizedName = `${model.manufacturer} ${model.model_name}`.toLocaleLowerCase("ko");
      if (controllerIds.has(model.id)) errors.push(`${label} ID가 중복되었습니다.`);
      if (controllerNames.has(normalizedName)) errors.push(`${label} 제조사/모델명이 중복되었습니다.`);
      controllerIds.add(model.id);
      controllerNames.add(normalizedName);
    });

    const inventoryIds = new Set();
    (backup.inventoryItems || []).forEach((item, index) => {
      const label = `재고 ${index + 1}`;
      if (!isRecord(item)
        || !uuidPattern.test(item.id || "")
        || !validRequiredText(item.name, 80)
        || !validText(item.model, 80, true)
        || !validText(item.specification, 160, true)
        || typeof item.quantity !== "number"
        || !Number.isFinite(item.quantity)
        || item.quantity < 0
        || item.quantity > 1000000000
        || Math.round(item.quantity * 1000) !== item.quantity * 1000
        || !validRequiredText(item.unit, 20)
        || !validText(item.location, 100, true)
        || !validText(item.notes, 300, true)
        || !validTimestamp(item.created_at)
        || !validTimestamp(item.updated_at)) {
        errors.push(`${label}의 정보가 올바르지 않습니다.`);
        return;
      }
      if (inventoryIds.has(item.id)) errors.push(`${label} ID가 중복되었습니다.`);
      inventoryIds.add(item.id);
    });

    const equipmentIds = new Set();
    (backup.projectEquipment || []).forEach((equipment, index) => {
      const label = `프로젝트 장비 ${index + 1}`;
      const quantities = [
        equipment?.reserved_quantity,
        equipment?.checked_out_quantity,
        equipment?.returned_quantity,
        equipment?.damaged_quantity,
        equipment?.lost_quantity,
      ];
      const quantityValuesValid = quantities.every((value) => (
        typeof value === "number"
        && Number.isFinite(value)
        && value >= 0
        && Math.round(value * 1000) === value * 1000
      ));
      if (!isRecord(equipment)
        || !uuidPattern.test(equipment.id || "")
        || !uuidPattern.test(equipment.project_id || "")
        || !uuidPattern.test(equipment.inventory_item_id || "")
        || !projectIds.has(equipment.project_id)
        || !inventoryIds.has(equipment.inventory_item_id)
        || !quantityValuesValid
        || equipment.returned_quantity + equipment.damaged_quantity + equipment.lost_quantity
          > equipment.checked_out_quantity
        || equipment.checked_out_quantity > equipment.reserved_quantity
        || !validText(equipment.checkout_by, 80, true)
        || !validTimestamp(equipment.checkout_at, true)
        || !validDate(equipment.due_at)
        || !validText(equipment.notes, 300, true)
        || !validTimestamp(equipment.created_at)
        || !validTimestamp(equipment.updated_at)) {
        errors.push(`${label}의 정보가 올바르지 않습니다.`);
        return;
      }
      if (equipmentIds.has(equipment.id)) errors.push(`${label} ID가 중복되었습니다.`);
      equipmentIds.add(equipment.id);
    });

    return { valid: errors.length === 0, errors };
  }

  function createBackupApi(request) {
    function exportFull() {
      return request("/rest/v1/rpc/export_full_backup", {
        method: "POST",
        body: {},
      });
    }

    function restore(backup) {
      const rpc = backup.schemaVersion === 3 ? "restore_full_backup" : "restore_backup";
      return request(`/rest/v1/rpc/${rpc}`, {
        method: "POST",
        body: { p_backup: backup },
      });
    }

    return { exportFull, restore };
  }

  window.Backup = { validate, createBackupApi };
})();
