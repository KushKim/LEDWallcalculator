(function () {
  const projectFields = [
    "id",
    "name",
    "venue",
    "event_date",
    "contact_name",
    "wall_width",
    "wall_height",
    "panel_type",
    "materials",
    "technical_settings",
    "created_at",
    "updated_at",
    "version",
    "deleted_at",
    "deleted_by",
  ].join(",");

  function escapeFilterValue(value) {
    return String(value)
      .replaceAll("\\", "\\\\")
      .replaceAll('"', '\\"')
      .replace(/[%_*]/g, "\\$&");
  }

  function buildProjectQuery({ search = "", date = "", contact = "", deleted = false, offset = 0, limit = 30 } = {}) {
    const requestedLimit = Number(limit);
    const requestedOffset = Number(offset);
    const safeLimit = Number.isFinite(requestedLimit)
      ? Math.min(30, Math.max(1, Math.trunc(requestedLimit) || 30))
      : 30;
    const safeOffset = Number.isFinite(requestedOffset) ? Math.max(0, Math.trunc(requestedOffset)) : 0;
    const params = new URLSearchParams({
      select: projectFields,
      order: deleted ? "deleted_at.desc,id.asc" : "updated_at.desc,id.asc",
      offset: String(safeOffset),
      limit: String(safeLimit),
    });
    params.set("deleted_at", deleted ? "not.is.null" : "is.null");
    if (date) params.set("event_date", `eq.${date}`);
    if (contact) params.set("contact_name", `ilike."${escapeFilterValue(contact)}"`);
    if (search.trim()) {
      const term = `*${escapeFilterValue(search.trim())}*`;
      params.set("or", `(name.ilike."${term}",venue.ilike."${term}",contact_name.ilike."${term}")`);
    }
    return `/rest/v1/projects?${params.toString()}`;
  }

  function parseContentRange(value) {
    if (typeof value !== "string") return null;
    const match = value.match(/^(?:\d+-\d+|\*)\/(\d+|\*)$/);
    if (!match || match[1] === "*") return null;
    const total = Number(match[1]);
    return Number.isSafeInteger(total) ? total : null;
  }

  function inferQuantityType(unit) {
    const normalized = String(unit || "").trim().toLocaleLowerCase("ko");
    return /^(m|meter|meters|미터|cm|mm|km|kg|g|l|ml|리터)$/i.test(normalized)
      ? "decimal"
      : "integer";
  }

  function isValidQuantity(quantity, quantityType = "integer") {
    return Number.isFinite(quantity)
      && quantity > 0
      && quantity <= 1000000
      && (quantityType === "decimal" || (quantityType === "integer" && Number.isInteger(quantity)));
  }

  window.ProjectData = { buildProjectQuery, parseContentRange, inferQuantityType, isValidQuantity };
})();
