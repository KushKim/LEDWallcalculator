(function () {
  function createRolesApi(request) {
    function list() {
      return request("/rest/v1/user_roles?select=user_id,email,role&order=email.asc");
    }

    function getRole(userId) {
      return request(`/rest/v1/user_roles?select=role&user_id=eq.${encodeURIComponent(userId)}`);
    }

    function update(userId, role) {
      return request(
        `/rest/v1/user_roles?user_id=eq.${encodeURIComponent(userId)}&select=user_id,email,role`,
        { method: "PATCH", body: { role } },
      );
    }

    return { list, getRole, update };
  }

  window.createRolesApi = createRolesApi;
})();
