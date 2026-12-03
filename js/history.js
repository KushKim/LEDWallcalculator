(function () {
  function createHistoryApi(request) {
    function listProjectHistory(projectId) {
      return request(
        `/rest/v1/project_history?select=id,changed_by_email,changed_at,changed_fields,before_data,after_data&project_id=eq.${encodeURIComponent(projectId)}&order=changed_at.desc&limit=50`,
      );
    }

    return { listProjectHistory };
  }

  window.createHistoryApi = createHistoryApi;
})();
