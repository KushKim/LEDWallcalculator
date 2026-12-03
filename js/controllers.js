(function () {
  function createControllerApi(request) {
    function list() {
      return request(
        "/rest/v1/controller_models?select=id,manufacturer,model_name,port_count,port_max_pixels,port_max_width,port_max_height,total_pixels,notes&order=manufacturer.asc,model_name.asc",
      );
    }

    function save(model) {
      return request("/rest/v1/controller_models?select=id", {
        method: "POST",
        body: model,
      });
    }

    function remove(modelId) {
      return request(`/rest/v1/controller_models?id=eq.${encodeURIComponent(modelId)}`, {
        method: "DELETE",
      });
    }

    return { list, save, remove };
  }

  window.createControllerApi = createControllerApi;
})();
