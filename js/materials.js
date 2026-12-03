(function () {
  const materialFields = "id,name,category,unit,notes,quantity_type,created_at";

  function createMaterialsApi(request) {
    function list() {
      return request(`/rest/v1/materials?select=${materialFields}&order=category.asc,name.asc`);
    }

    function save(material, materialId = null) {
      const path = materialId
        ? `/rest/v1/materials?id=eq.${encodeURIComponent(materialId)}&select=${materialFields}`
        : `/rest/v1/materials?select=${materialFields}`;
      return request(path, {
        method: materialId ? "PATCH" : "POST",
        body: material,
      });
    }

    function remove(materialId) {
      return request(
        `/rest/v1/materials?id=eq.${encodeURIComponent(materialId)}&select=id`,
        { method: "DELETE" },
      );
    }

    return { list, save, remove };
  }

  window.createMaterialsApi = createMaterialsApi;
})();
