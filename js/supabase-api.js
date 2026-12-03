(function () {
  class ApiError extends Error {
    constructor(message, { status = 0, code = null, details = null } = {}) {
      super(message);
      this.name = "ApiError";
      this.status = status;
      this.code = code;
      this.details = details;
    }
  }

  const statusMessages = {
    400: "요청한 데이터가 올바르지 않습니다.",
    401: "로그인 세션이 만료되었습니다. 다시 로그인해 주세요.",
    403: "이 작업을 수행할 권한이 없습니다.",
    404: "요청한 데이터를 찾을 수 없습니다.",
    409: "다른 작업과 충돌했습니다. 최신 데이터를 확인해 주세요.",
    429: "요청이 너무 많습니다. 잠시 후 다시 시도해 주세요.",
  };

  function createSupabaseApi({
    supabaseUrl,
    anonKey,
    getAccessToken,
    refreshAccessToken,
    onAuthExpired,
    fetchImpl = window.fetch.bind(window),
  }) {
    async function send(path, { method, body, authenticated, countExact }, accessToken) {
      const headers = {
        apikey: anonKey,
        "Content-Type": "application/json",
        Authorization: `Bearer ${authenticated && accessToken ? accessToken : anonKey}`,
      };
      if (method === "POST" || method === "PATCH" || method === "DELETE") {
        headers.Prefer = "return=representation";
      }
      if (countExact) headers.Prefer = headers.Prefer ? `${headers.Prefer}, count=exact` : "count=exact";

      let response;
      let responseText;
      try {
        response = await fetchImpl(`${supabaseUrl.replace(/\/$/, "")}${path}`, {
          method,
          headers,
          body: body === undefined ? undefined : JSON.stringify(body),
        });
        responseText = await response.text();
      } catch (error) {
        throw new ApiError("네트워크 연결을 확인한 뒤 다시 시도해 주세요.", {
          code: "NETWORK_ERROR",
          details: error,
        });
      }

      let responseBody = null;
      if (responseText) {
        try {
          responseBody = JSON.parse(responseText);
        } catch {
          responseBody = null;
        }
      }

      return { response, responseBody };
    }

    async function request(path, { method = "GET", body, authenticated = true, countExact = false, includeResponseMetadata = false } = {}) {
      const options = { method, body, authenticated, countExact };
      const accessToken = authenticated ? await getAccessToken() : null;
      let result = await send(path, options, accessToken);

      if (result.response.status === 401 && authenticated) {
        let refreshedSession;
        try {
          refreshedSession = await refreshAccessToken();
        } catch (error) {
          const refreshStatus = Number(error?.status) || 0;
          if (refreshStatus === 0) {
            throw new ApiError("세션 갱신 중 네트워크에 연결할 수 없습니다. 연결 후 다시 시도해 주세요.", {
              code: "NETWORK_ERROR",
              details: error,
            });
          }
          if (refreshStatus === 429 || refreshStatus >= 500) {
            const message = refreshStatus === 429
              ? "세션 갱신 요청이 너무 많습니다. 잠시 후 다시 시도해 주세요."
              : "인증 서버에서 오류가 발생했습니다. 세션을 다시 확인해 주세요.";
            throw new ApiError(message, { status: refreshStatus, details: error });
          }
          if (refreshStatus !== 400 && refreshStatus !== 401) {
            throw new ApiError("세션 갱신 권한을 확인할 수 없습니다.", {
              status: refreshStatus,
              details: error,
            });
          }
          onAuthExpired(error);
          throw new ApiError(statusMessages[401], {
            status: 401,
            code: "AUTH_EXPIRED",
            details: error,
          });
        }

        if (!refreshedSession?.access_token) {
          onAuthExpired();
          throw new ApiError(statusMessages[401], { status: 401, code: "AUTH_EXPIRED" });
        }
        result = await send(path, options, refreshedSession.access_token);
      }

      if (!result.response.ok) {
        if (result.response.status === 401 && authenticated) {
          onAuthExpired();
        }
        const status = result.response.status;
        const serverMessage = result.responseBody?.message
          || result.responseBody?.msg
          || result.responseBody?.hint
          || null;
        const message = statusMessages[status]
          || (status >= 500 ? "Supabase 서버에서 오류가 발생했습니다. 잠시 후 다시 시도해 주세요." : `요청에 실패했습니다 (${status}).`);
        const userMessage = serverMessage && status !== 401 && status !== 403
          ? `${message} ${serverMessage}`
          : message;
        throw new ApiError(userMessage, {
          status,
          code: result.responseBody?.code || null,
          details: serverMessage,
        });
      }
      return includeResponseMetadata
        ? { data: result.responseBody, headers: result.response.headers }
        : result.responseBody;
    }

    return { request };
  }

  const config = window.APP_CONFIG ?? {};
  window.createSupabaseApi = createSupabaseApi;
  window.AppApi = createSupabaseApi({
    supabaseUrl: config.supabaseUrl || "",
    anonKey: config.supabaseAnonKey || "",
    getAccessToken: async () => (await window.AppAuth.getSession())?.access_token || null,
    refreshAccessToken: () => window.AppAuth.refreshSession(),
    onAuthExpired: (error) => {
      window.dispatchEvent(new CustomEvent("app:session-expired", { detail: error }));
    },
  });
})();
