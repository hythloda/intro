import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const source = fileURLToPath(new URL("./sync-committee-companies.mjs", import.meta.url));
const pages = ["collateral", "fa-accountability", "marketing", "sv-accountability", "technology-operations", "tokenomics"];
const oldAsset = 'window.COMMITTEE_COMPANIES_DATA = {"generatedAt":"2026-01-01T00:00:00Z","committees":{"marketing":{"companies":["Previous Company"]}}};\n';
const oldPage = '<script src="assets/committee-companies-data.js?v=previous" defer></script>\n';

async function runSync(t, mode = "success", groupIds = {}) {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "committee-sync-test-"));
  t.after(() => fs.rm(root, { recursive: true, force: true }));
  await Promise.all(["scripts", "assets", "data"].map((dir) => fs.mkdir(path.join(root, dir))));
  await fs.copyFile(source, path.join(root, "scripts", "sync-committee-companies.mjs"));
  await fs.writeFile(path.join(root, "assets", "committee-companies-data.js"), oldAsset);
  await fs.writeFile(path.join(root, "data", "member-domain-map.json"), JSON.stringify({
    "alpha.example": "Alpha Labs", "beta.example": "Beta Markets"
  }));
  await Promise.all(pages.map((page) => fs.writeFile(path.join(root, `committee-${page}.html`), oldPage)));

  const mock = `
    import fs from "node:fs";
    const requests = [];
    const mode = ${JSON.stringify(mode)};
    const marketingId = ${JSON.stringify(String(groupIds.marketing || "132655"))};
    const response = (payload, status = 200) => ({
      ok: status === 200, status,
      json: async () => payload, text: async () => JSON.stringify(payload)
    });
    globalThis.fetch = async (input) => {
      const url = new URL(input);
      if (url.origin !== "https://lists.sync.global" || url.pathname !== "/api/v1/getmembers") {
        throw new Error("Unexpected request: " + url.pathname);
      }
      const query = Object.fromEntries(url.searchParams);
      requests.push(query);
      fs.writeFileSync(${JSON.stringify(path.join(root, "requests.json"))}, JSON.stringify(requests));
      if (query.group_name === "Marketing" || (mode === "tokenomicsPermissions" && query.group_name === "tokenomics")) {
        return response({ type: "inadequate_permissions" }, 403);
      }
      if (query.group_id !== marketingId) return response({ data: [], has_more: false });
      if (mode === "permissions") return response({ type: "inadequate_permissions" }, 403);
      if (mode === "malformed") return response({ object: "error", type: "inadequate_permissions" });
      if (mode === "missingCursor") return response({ data: [{ email: "one@alpha.example" }], has_more: true });
      if (mode === "repeatedCursor") return response({ data: [{ email: "one@alpha.example" }], has_more: true, next_page_token: "again" });
      if (!query.page_token) return response({
        data: [...Array.from({ length: 99 }, (_, i) => ({ email: "member" + i + "@us.alpha.example" })), { email: "person@gmail.com" }],
        has_more: true, next_page_token: "marketing-page-2"
      });
      if (query.page_token !== "marketing-page-2") throw new Error("Unexpected page token");
      return response({
        member_infos: [...Array.from({ length: 57 }, (_, i) => ({ user: { email: "member" + i + "@beta.example" } })), {}],
        has_more: false
      });
    };
  `;
  const preload = path.join(root, "mock-fetch.mjs");
  await fs.writeFile(preload, mock);
  const result = spawnSync(process.execPath, ["--import", preload, path.join(root, "scripts", "sync-committee-companies.mjs")], {
    encoding: "utf8", timeout: 10000,
    env: { ...process.env, GROUPS_IO_API_KEY: "test-key", GROUPS_IO_TOKEN: "", GROUPS_IO: "", GROUPSIO: "",
      GROUPS_IO_BASE_URL: "https://lists.sync.global/api/v1", COMMITTEE_EMAIL_TO_COMPANY_JSON: "{}",
      COMMITTEE_GROUP_IDS_JSON: JSON.stringify(groupIds) }
  });
  return {
    ...result, root,
    asset: await fs.readFile(path.join(root, "assets", "committee-companies-data.js"), "utf8"),
    pages: await Promise.all(pages.map((page) => fs.readFile(path.join(root, `committee-${page}.html`), "utf8"))),
    requests: JSON.parse(await fs.readFile(path.join(root, "requests.json"), "utf8"))
  };
}

test("Marketing uses the verified group ID and includes every page without publishing emails or guessed companies", async (t) => {
  const result = await runSync(t);
  assert.equal(result.status, 0, result.stderr);
  const data = JSON.parse(result.asset.replace(/^window\.COMMITTEE_COMPANIES_DATA = /, "").replace(/;\s*$/, ""));
  assert.deepEqual(data.committees.marketing.companies, ["Alpha Labs", "Beta Markets"]);
  const requests = result.requests.filter((query) => query.group_id === "132655");
  assert.equal(requests.length, 2);
  assert.equal(requests[1].page_token, "marketing-page-2");
  assert.ok(requests.every((query) => query.limit === "100" && query.type === "members"));
  assert.ok(!result.requests.some((query) => query.group_name === "Marketing"));
  assert.match(result.stdout, /Marketing Committee: 2 companies matched from 156 of 158 subscriptions/);
  assert.doesNotMatch(result.asset, /@|gmail/);
  assert.ok(result.pages.every((page) => page.includes(data.generatedAt.replace(/[^0-9]/g, ""))));
});

test("an explicitly configured Marketing group ID still overrides the default", async (t) => {
  const result = await runSync(t, "success", { marketing: "999999" });
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.requests.filter((query) => query.group_id === "999999").length, 2);
  assert.ok(!result.requests.some((query) => query.group_id === "132655"));
});

for (const mode of ["permissions", "malformed", "missingCursor", "repeatedCursor", "tokenomicsPermissions"]) {
  test(`${mode} fails without replacing the previous public data or page versions`, async (t) => {
    const result = await runSync(t, mode);
    assert.equal(result.status, 1, result.stdout + result.stderr);
    assert.match(result.stderr, /Existing public data has not been changed/);
    assert.equal(result.asset, oldAsset);
    assert.ok(result.pages.every((page) => page === oldPage));
  });
}
