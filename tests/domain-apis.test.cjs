const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");

const root = path.join(__dirname, "..");

function loadApi(filename, window, extras = {}) {
  const source = fs.readFileSync(path.join(root, "js", filename), "utf8");
  vm.runInNewContext(source, { window, ...extras });
}

test("projects module builds filtered pages and version-checked CRUD requests", async () => {
  const calls = [];
  const request = async (url, options) => {
    calls.push({ url, options });
    return [];
  };
  const window = {};
  loadApi("project-data.js", window, { URLSearchParams });
  loadApi("projects.js", window);
  const api = window.createProjectsApi(request);

  await api.list({ search: "Show", deleted: false, offset: 30, limit: 30 });
  assert.match(calls[0].url, /name\.ilike/);
  assert.equal(calls[0].options.countExact, true);
  assert.equal(calls[0].options.includeResponseMetadata, true);

  await api.save({ name: "New" });
  assert.equal(calls[1].options.method, "POST");
  await api.save({ name: "Updated" }, { id: "p/1", version: 3 });
  assert.match(calls[2].url, /id=eq\.p%2F1/);
  assert.match(calls[2].url, /version=eq\.3/);
  assert.equal(calls[2].options.method, "PATCH");

  await api.softDelete({ id: "p/1", version: 3 }, "user-1");
  const deletion = calls[3];
  assert.equal(deletion.options.method, "PATCH");
  assert.equal(deletion.options.body.deleted_by, "user-1");
  assert.ok(Number.isFinite(Date.parse(deletion.options.body.deleted_at)));

  await api.restore({ id: "p/1", version: 4 });
  assert.deepEqual(JSON.parse(JSON.stringify(calls[4].options.body)), {
    deleted_at: null,
    deleted_by: null,
  });
  await api.getActive("p/1");
  assert.match(calls[5].url, /deleted_at=is\.null/);
});

test("materials module owns catalog reads, create/update, and deletion requests", async () => {
  const calls = [];
  const request = async (url, options) => {
    calls.push({ url, options });
    return [];
  };
  const window = {};
  loadApi("materials.js", window);
  const api = window.createMaterialsApi(request);

  await api.list();
  assert.match(calls[0].url, /order=category\.asc,name\.asc/);
  await api.save({ name: "Cable" });
  assert.equal(calls[1].options.method, "POST");
  await api.save({ name: "Updated" }, "m/1");
  assert.match(calls[2].url, /id=eq\.m%2F1/);
  assert.equal(calls[2].options.method, "PATCH");
  await api.remove("m/1");
  assert.equal(calls[3].options.method, "DELETE");
});

test("history module encodes the project ID and bounds its query", async () => {
  let call;
  const window = {};
  loadApi("history.js", window);
  const api = window.createHistoryApi(async (url) => {
    call = url;
    return [];
  });

  await api.listProjectHistory("project/1");
  assert.match(call, /project_id=eq\.project%2F1/);
  assert.match(call, /order=changed_at\.desc&limit=50$/);
});

test("controller and role APIs centralize catalog and permission requests", async () => {
  const calls = [];
  const request = async (url, options) => {
    calls.push({ url, options });
    return [];
  };
  const window = {};
  loadApi("controllers.js", window);
  loadApi("roles.js", window);
  const controllers = window.createControllerApi(request);
  const roles = window.createRolesApi(request);

  await controllers.list();
  await controllers.save({ manufacturer: "Maker" });
  assert.equal(calls[1].options.method, "POST");
  await controllers.remove("model/1");
  assert.match(calls[2].url, /id=eq\.model%2F1/);

  await roles.list();
  await roles.getRole("user/1");
  assert.match(calls[4].url, /user_id=eq\.user%2F1/);
  await roles.update("user/1", "admin");
  assert.equal(calls[5].options.method, "PATCH");
  assert.deepEqual(JSON.parse(JSON.stringify(calls[5].options.body)), { role: "admin" });
});
