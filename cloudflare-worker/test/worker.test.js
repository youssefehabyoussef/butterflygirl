import test from "node:test";
import assert from "node:assert/strict";
import worker from "../src/index.js";

function fakeDb({ museumRow = null, collaborations = [] } = {}) {
  const queries = [];
  return {
    queries,
    prepare(sql) {
      const statement = {
        values: [],
        bind(...values) { this.values = values; return this; },
        async first() {
          queries.push({ sql, values: this.values, method: "first" });
          if (sql.includes("FROM museum_images")) return museumRow;
          return null;
        },
        async all() {
          queries.push({ sql, values: this.values, method: "all" });
          if (sql.includes("FROM collaborations")) return { results: collaborations };
          return { results: [] };
        },
      };
      return statement;
    },
  };
}

test("published Museum images stream through the Worker without exposing GitHub credentials", async () => {
  const originalFetch = globalThis.fetch;
  const originalCaches = globalThis.caches;
  const token = "github-secret-test-token";
  const imageBytes = Uint8Array.from([137, 80, 78, 71, 13, 10, 26, 10, 1, 2, 3]);
  let requestedUrl = "";
  let authorization = "";
  let accept = "";

  globalThis.fetch = async (url, options = {}) => {
    requestedUrl = String(url);
    authorization = options.headers?.Authorization || "";
    accept = options.headers?.Accept || "";
    return new Response(imageBytes, { status: 200 });
  };
  try {
    const db = fakeDb({ museumRow: {
      id: "museum-1",
      object_key: "app/static/uploads/museum/museum-1.png",
      original_name: "museum.png",
    } });
    const response = await worker.fetch(
      new Request("https://worker.example/v1/public/museum-images/museum-1"),
      {
        DB: db,
        GITHUB_OWNER: "private-owner",
        GITHUB_REPO: "private-media",
        GITHUB_BRANCH: "main",
        GITHUB_TOKEN: token,
      },
    );

    assert.equal(response.status, 200);
    assert.equal(response.headers.get("content-type"), "image/png");
    assert.equal(response.headers.get("x-content-type-options"), "nosniff");
    assert.match(requestedUrl, /api\.github\.com\/repos\/private-owner\/private-media\/contents\//);
    assert.equal(authorization, `Bearer ${token}`);
    assert.equal(accept, "application/vnd.github.raw+json");
    assert.deepEqual(new Uint8Array(await response.arrayBuffer()), imageBytes);
    assert.equal(response.headers.get("authorization"), null);
    assert.equal(response.headers.get("set-cookie"), null);
  } finally {
    globalThis.fetch = originalFetch;
    if (originalCaches === undefined) delete globalThis.caches;
    else globalThis.caches = originalCaches;
  }
});

test("unpublished Museum images are not fetched from GitHub", async () => {
  const originalFetch = globalThis.fetch;
  let fetchCount = 0;
  globalThis.fetch = async () => { fetchCount += 1; throw new Error("must not fetch"); };
  try {
    const response = await worker.fetch(
      new Request("https://worker.example/v1/public/museum-images/hidden-image"),
      { DB: fakeDb({ museumRow: null }) },
    );
    assert.equal(response.status, 404);
    assert.equal(fetchCount, 0);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("public collaborations query honors the configured sort order", async () => {
  const db = fakeDb({ collaborations: [{
    id: "collab-1", video_id: "youtube:abcdefghijk", platform: "youtube",
    video_url: "https://www.youtube.com/watch?v=abcdefghijk", title: "Test",
    tags_json: "[]", sort_order: 1,
  }] });
  const response = await worker.fetch(
    new Request("https://worker.example/v1/public/collaborations"),
    { DB: db },
  );
  assert.equal(response.status, 200);
  const payload = await response.json();
  assert.equal(payload.items.length, 1);
  assert.match(db.queries[0].sql, /ORDER BY sort_order ASC, created_at DESC/);
});

test("event start is rejected when another event is already active", async () => {
  const sqlCalls = [];
  const db = {
    prepare(sql) {
      const statement = {
        values: [],
        bind(...values) { this.values = values; return this; },
        async first() {
          sqlCalls.push({ sql, values: this.values, method: "first" });
          if (sql.includes("setting_key = 'site_lockdown'")) return null;
          if (sql.includes("SELECT * FROM events WHERE id=?")) {
            return { id: "event-to-start", status: "draft", vote_seconds: 16 };
          }
          return null;
        },
        async run() {
          sqlCalls.push({ sql, values: this.values, method: "run" });
          if (sql.includes("NOT EXISTS (SELECT 1 FROM events")) return { meta: { changes: 0 } };
          return { meta: { changes: 1 } };
        },
      };
      return statement;
    },
  };
  const token = "test-admin-token-at-least-32-characters";
  const response = await worker.fetch(
    new Request("https://worker.example/v1/admin/events/event-to-start/action", {
      method: "POST",
      headers: {
        authorization: `Bearer ${token}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({ action: "start" }),
    }),
    { DB: db, ADMIN_API_TOKEN: token },
  );
  assert.equal(response.status, 409);
  assert.deepEqual(await response.json(), { error: "another_event_is_already_active" });
  assert.ok(sqlCalls.some((call) => call.sql.includes("NOT EXISTS (SELECT 1 FROM events")));
});

test("health check reports degraded when private GitHub storage is not reachable", async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => new Response("forbidden", { status: 403 });
  try {
    const db = {
      prepare() {
        return { async first() { return { ok: 1 }; } };
      },
    };
    const response = await worker.fetch(
      new Request("https://worker.example/health"),
      {
        DB: db,
        GITHUB_OWNER: "private-owner",
        GITHUB_REPO: "private-media",
        GITHUB_BRANCH: "main",
        GITHUB_TOKEN: "token-for-test",
      },
    );
    assert.equal(response.status, 503);
    const body = await response.json();
    assert.equal(body.status, "degraded");
    assert.equal(body.database, true);
    assert.equal(body.storage, false);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
