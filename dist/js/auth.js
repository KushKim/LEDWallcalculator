(function () {
  const config = window.APP_CONFIG ?? {};
  const storageKey = "wallmate-supabase-auth";

  if (!window.supabase?.createClient) {
    throw new Error("Supabase Auth SDK를 불러오지 못했습니다.");
  }
  if (typeof config.supabaseUrl !== "string" || typeof config.supabaseAnonKey !== "string") {
    throw new Error("Supabase URL 또는 공개 키가 설정되지 않았습니다.");
  }

  const client = window.supabase.createClient(config.supabaseUrl, config.supabaseAnonKey, {
    auth: {
      autoRefreshToken: true,
      detectSessionInUrl: false,
      persistSession: true,
      storageKey,
    },
  });

  function throwIfError(error) {
    if (!error) return;
    const status = Number(error.status) || 0;
    const message = status === 400 || status === 401
      ? "이메일과 비밀번호를 확인해 주세요."
      : status === 429
        ? "로그인 시도가 너무 많습니다. 잠시 후 다시 시도해 주세요."
        : status >= 500
          ? "인증 서버에서 오류가 발생했습니다. 잠시 후 다시 시도해 주세요."
          : status === 0
            ? "인증 서버에 연결할 수 없습니다. 네트워크를 확인해 주세요."
            : "인증 요청을 완료하지 못했습니다.";
    const authError = new Error(message);
    authError.name = "AuthError";
    authError.code = error.code || null;
    authError.status = status;
    authError.details = error.message || null;
    throw authError;
  }

  function removePersistedSession() {
    try {
      localStorage.removeItem(storageKey);
      return null;
    } catch (error) {
      return error;
    }
  }

  window.AppAuth = {
    client,
    storageKey,
    async signIn(email, password) {
      const { data, error } = await client.auth.signInWithPassword({ email, password });
      throwIfError(error);
      if (!data.session) {
        const authError = new Error("로그인 세션을 만들지 못했습니다. 계정 상태를 확인해 주세요.");
        authError.name = "AuthError";
        throw authError;
      }
      return data.session;
    },
    async signOut() {
      const { error } = await client.auth.signOut({ scope: "local" });
      if (error) {
        const storageError = removePersistedSession();
        const storageMessage = storageError ? ` 저장된 세션 삭제도 실패했습니다: ${storageError.message}` : "";
        const authError = new Error(`로그아웃 요청을 완료하지 못했습니다.${storageMessage}`);
        authError.name = "AuthError";
        authError.code = error.code || null;
        authError.details = error.message || null;
        throw authError;
      }
    },
    async getSession() {
      const { data, error } = await client.auth.getSession();
      throwIfError(error);
      return data.session;
    },
    async refreshSession() {
      const { data, error } = await client.auth.refreshSession();
      throwIfError(error);
      return data.session;
    },
    onAuthStateChange(callback) {
      return client.auth.onAuthStateChange(callback);
    },
    clearLocalSession() {
      const error = removePersistedSession();
      if (error) {
        const authError = new Error(`저장된 로그인 정보를 삭제하지 못했습니다: ${error.message}`);
        authError.name = "AuthError";
        throw authError;
      }
    },
  };
})();
