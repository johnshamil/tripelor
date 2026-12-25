const assert = require("node:assert/strict");
const fs = require("node:fs");
const ts = require("typescript");
const { getMiddlewareMatchers } = require("next/dist/build/analysis/get-page-static-info");
const { getMiddlewareRouteMatcher } = require("next/dist/shared/lib/router/utils/middleware-route-matcher");

// Compile the real literal matcher using the same Next.js functions as the build.
const source = fs.readFileSync("middleware.ts", "utf8");
const configText = source.slice(source.indexOf("export const config = ") + "export const config = ".length).trim().replace(/;$/, "");
const config = new Function("return (" + configText + ")")();
const matches = getMiddlewareRouteMatcher(getMiddlewareMatchers(config.matcher, {}));
const protectedPaths = ["/account", "/admin", "/booking", "/speedboat", "/partner", "/api/account", "/api/admin", "/api/booking", "/api/cart-booking", "/api/speedboat", "/api/partner"];
for (const p of protectedPaths) {
  assert.equal(matches(p, {}, {}), true, p);
  assert.equal(matches(p + "/nested", {}, {}), true, p + "/nested");
  assert.equal(matches(p + "-unrelated", {}, {}), false, p + "-unrelated");
}
for (const p of ["/", "/stays", "/stays/example", "/it", "/api/auth/me", "/api/property-photo/fake.jpg", "/partner-quote/sample", "/_next/static/chunk.js", "/api/analytics"]) {
  assert.equal(matches(p, {}, {}), false, p);
}

// Verify public exceptions and real middleware authentication logic remain intact.
const js = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
const m = { exports: {} };
new Function("require", "module", "exports", "fetch", js)(
  name => name === "next/server" ? require(name) : (() => { throw Error(name); })(),
  m, m.exports, () => { throw Error("Unexpected auth request"); }
);
const { NextRequest } = require("next/server");
async function run() {
  for (const path of ["/account/forgot-password", "/account/reset-password", "/api/speedboat/schedule"]) {
    const response = await m.exports.middleware(new NextRequest("https://example.test" + path));
    assert.equal(response.status, 200, path);
  }
  for (const path of protectedPaths) {
    const response = await m.exports.middleware(new NextRequest("https://example.test" + path));
    assert.equal(response.status, path.startsWith("/api/") ? 401 : 307, path);
  }
  const authJs = ts.transpileModule(fs.readFileSync("lib/client-current-user.ts", "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  const auth = { exports: {} };
  let calls = 0, resolve, reject;
  new Function("module", "exports", "fetch", authJs)(auth, auth.exports, (path, options) => {
    assert.equal(path, "/api/auth/me");
    assert.equal(options.cache, "no-store");
    calls++;
    return new Promise((res, rej) => { resolve = res; reject = rej; });
  });
  const request = auth.exports.getCurrentMember;
  const one = request(), two = request(), three = request();
  assert.equal(one, two);
  assert.equal(two, three);
  assert.equal(calls, 1);
  resolve(Response.json({ user: { id: "test" } }));
  assert.deepEqual(await Promise.all([one,two,three]), [{id:"test"},{id:"test"},{id:"test"}]);
  const next = request();
  assert.equal(calls, 2);
  resolve(Response.json({ user: null }));
  assert.equal(await next, null);
  const failed = request();
  reject(new Error("offline"));
  await assert.rejects(failed, /offline/);
  const retry = request();
  assert.equal(calls, 4);
  resolve(Response.json({error: "unavailable"}, {status: 500}));
  assert.equal(await retry, null);
  console.log("Hosting usage: protected routes, public exceptions and concurrent auth checks passed");
}
run().catch(error => { console.error(error); process.exitCode = 1; });
