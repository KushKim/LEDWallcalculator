const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");

function createApiFactory() {
  const window = {
    APP_CONFIG: {},
    fetch: async () => {
      throw new Error("Unexpected default fetch");
    },
  };
  const source = fs.readFileSync(path.join(__dirname, "../js/supabase-api.js"), "utf8");
  vm.runInNewContext(source, { window, CustomEvent: class CustomEvent {} });
  return window.createSupabaseApi;
}

function response(status, body = null) {
  return {
    status,
    ok: status >= 200 && status < 300,
    text: async () => body === null ? "" : JSON.stringify(body),
    headers: new Headers({ "content-range": "0-0/1" }),
  };
}

test("retries a REST request once after refreshing an expired session", async () => {
  const createApi = createApiFactory();
  const authorizationHeaders = [];
  let fetchCount = 0;
  const api = createApi({
    supabaseUrl: "https://example.supabase.co",
    anonKey: "public-key",
    getAccessToken: async () => "expired-token",
    refreshAccessToken: async () => ({ access_token: "fresh-token" }),
    onAuthExpired: () => assert.fail("A refreshed session must not expire"),
    fetchImpl: async (_url, options) => {
      authorizationHeaders.push(options.headers.Authorization);
      fetchCount += 1;
      return fetchCount === 1 ? response(401, { message: "expired" }) : response(200, [{ id: 1 }]);
    },
  });

  const result = await api.request("/rest/v1/projects");
  assert.equal(result.length, 1);
  assert.equal(result[0].id, 1);
  assert.deepEqual(authorizationHeaders, ["Bearer expired-token", "Bearer fresh-token"]);
});

test("reports an expired session when refresh fails without retrying", async () => {
  const createApi = createApiFactory();
  let fetchCount = 0;
  let expiredCount = 0;
  const api = createApi({
    supabaseUrl: "https://example.supabase.co",
    anonKey: "public-key",
    getAccessToken: async () => "expired-token",
    refreshAccessToken: async () => {
      const error = new Error("refresh rejected");
      error.status = 401;
      throw error;
    },
    onAuthExpired: () => {
      expiredCount += 1;
    },
    fetchImpl: async () => {
      fetchCount += 1;
      return response(401, { message: "expired" });
    },
  });

  await assert.rejects(api.request("/rest/v1/projects"), (error) => {
    assert.equal(error.status, 401);
    assert.equal(error.code, "AUTH_EXPIRED");
    return true;
  });
  assert.equal(fetchCount, 1);
  assert.equal(expiredCount, 1);
});

test("keeps a temporary refresh network failure separate from an expired session", async () => {
  const createApi = createApiFactory();
  let expiredCount = 0;
  const api = createApi({
    supabaseUrl: "https://example.supabase.co",
    anonKey: "public-key",
    getAccessToken: async () => "expired-token",
    refreshAccessToken: async () => {
      const error = new Error("offline");
      error.status = 0;
      throw error;
    },
    onAuthExpired: () => {
      expiredCount += 1;
    },
    fetchImpl: async () => response(401, { message: "expired" }),
  });

  await assert.rejects(api.request("/rest/v1/projects"), (error) => {
    assert.equal(error.status, 0);
    assert.equal(error.code, "NETWORK_ERROR");
    return true;
  });
  assert.equal(expiredCount, 0);
});

test("keeps permission failures distinct from expired authentication", async () => {
  const createApi = createApiFactory();
  let expiredCount = 0;
  const api = createApi({
    supabaseUrl: "https://example.supabase.co",
    anonKey: "public-key",
    getAccessToken: async () => "valid-token",
    refreshAccessToken: async () => {
      assert.fail("403 must not refresh");
    },
    onAuthExpired: () => {
      expiredCount += 1;
    },
    fetchImpl: async () => response(403, { message: "forbidden" }),
  });

  await assert.rejects(api.request("/rest/v1/materials"), (error) => {
    assert.equal(error.status, 403);
    assert.match(error.message, /권한이 없습니다/);
    return true;
  });
  assert.equal(expiredCount, 0);
});

test("classifies fetch failures as network errors", async () => {
  const createApi = createApiFactory();
  const api = createApi({
    supabaseUrl: "https://example.supabase.co",
    anonKey: "public-key",
    getAccessToken: async () => "valid-token",
    refreshAccessToken: async () => null,
    onAuthExpired: () => {},
    fetchImpl: async () => {
      throw new Error("offline");
    },
  });

  await assert.rejects(api.request("/rest/v1/projects"), (error) => {
    assert.equal(error.code, "NETWORK_ERROR");
    assert.equal(error.status, 0);
    return true;
  });
});

test("requests exact counts and returns response headers for paginated data", async () => {
  const createApi = createApiFactory();
  let preferHeader;
  const api = createApi({
    supabaseUrl: "https://example.supabase.co",
    anonKey: "public-key",
    getAccessToken: async () => "valid-token",
    refreshAccessToken: async () => null,
    onAuthExpired: () => {},
    fetchImpl: async (_url, options) => {
      preferHeader = options.headers.Prefer;
      return response(200, [{ id: 1 }]);
    },
  });

  const result = await api.request("/rest/v1/projects?limit=30", {
    countExact: true,
    includeResponseMetadata: true,
  });
  assert.equal(preferHeader, "count=exact");
  assert.equal(result.data.length, 1);
  assert.equal(result.headers.get("content-range"), "0-0/1");
});
