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

  function createProjectsApi(request) {
    function list(filters) {
      return request(window.ProjectData.buildProjectQuery(filters), {
        countExact: true,
        includeResponseMetadata: true,
      });
    }

    function save(payload, project = null) {
      const path = project
        ? `/rest/v1/projects?id=eq.${encodeURIComponent(project.id)}&version=eq.${encodeURIComponent(project.version)}&deleted_at=is.null&select=${projectFields}`
        : `/rest/v1/projects?select=${projectFields}`;
      return request(path, {
        method: project ? "PATCH" : "POST",
        body: payload,
      });
    }

    function softDelete(project, userId) {
      const path = `/rest/v1/projects?id=eq.${encodeURIComponent(project.id)}&version=eq.${encodeURIComponent(project.version)}&deleted_at=is.null&select=${projectFields}`;
      return request(path, {
        method: "PATCH",
        body: { deleted_at: new Date().toISOString(), deleted_by: userId },
      });
    }

    function restore(project) {
      const path = `/rest/v1/projects?id=eq.${encodeURIComponent(project.id)}&version=eq.${encodeURIComponent(project.version)}&deleted_at=not.is.null&select=${projectFields}`;
      return request(path, {
        method: "PATCH",
        body: { deleted_at: null, deleted_by: null },
      });
    }

    function getActive(projectId) {
      return request(
        `/rest/v1/projects?select=${projectFields}&id=eq.${encodeURIComponent(projectId)}&deleted_at=is.null`,
      );
    }

    return { list, save, softDelete, restore, getActive };
  }

  window.createProjectsApi = createProjectsApi;
})();
