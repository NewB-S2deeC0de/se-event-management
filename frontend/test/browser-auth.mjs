// Run against a Vite instance configured with fake Auth URL https://auth.wms.test.
// Chromium must expose a LOCAL CDP port (default 9223). No real credentials/DB used.
import assert from "node:assert/strict";
import { writeFile } from "node:fs/promises";
const base = process.env.WMS_UI_TEST_URL ?? "http://127.0.0.1:5174";
assert.ok(
  /^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(base),
  "Browser fixtures require localhost.",
);
const pages = await (await fetch("http://127.0.0.1:9223/json/list")).json();
const page = pages.find((p) => p.type === "page");
if (!page) throw Error("Start a local Chromium CDP page.");
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((r) => ws.addEventListener("open", r, { once: true }));
let seq = 0;
const pending = new Map();
const loaded = new Set(), cancelledNetwork = new Set();
let cancelledFixtureRequests = 0;
let creates = 0;
let banners = 0;
let role = "organizer";
let bannerMode = "reject";
let signup = false;
const owner = "11111111-1111-4111-8111-111111111111";
const calls = [];
const browserErrors = [];
function cdp(method, params = {}) {
  return new Promise((resolve, reject) => {
    const id = ++seq;
    pending.set(id, { resolve, reject });
    ws.send(JSON.stringify({ id, method, params }));
  });
}
const user = () => ({
  id: owner,
  email: "organizer@example.test",
  aud: "authenticated",
  role: "authenticated",
  app_metadata: { provider: "email", providers: ["email"] },
  user_metadata: {},
  created_at: "2026-12-17T00:00:00Z",
});
const token = () => ({
  access_token: `${Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url")}.${Buffer.from(JSON.stringify({ sub: owner, exp: Math.floor(Date.now() / 1000) + 3600 })).toString("base64url")}.fixture`,
  token_type: "bearer",
  expires_in: 3600,
  refresh_token: "fixture-only",
  user: user(),
});
ws.addEventListener("message", async (event) => {
  const message = JSON.parse(event.data);
  if (message.id) {
    const task = pending.get(message.id);
    if (task) {
      pending.delete(message.id);
      message.error
        ? task.reject(new Error(JSON.stringify(message.error)))
        : task.resolve(message.result);
    }
    return;
  }
  if (message.method === "Page.lifecycleEvent" && message.params.name === "load") loaded.add(message.params.loaderId);
  if (message.method === "Network.loadingFailed" && message.params.canceled === true) cancelledNetwork.add(message.params.requestId);
  if (message.method === "Runtime.exceptionThrown")
    browserErrors.push(message.params.exceptionDetails.text);
  if (message.method !== "Fetch.requestPaused") return;
  const { requestId, request, networkId } = message.params;
  const url = new URL(request.url);
  let status = 200;
  let body = {};
  try {
    if (url.origin === base) {
      await cdp("Fetch.continueRequest", { requestId });
      return;
    }
    if (
      url.host !== "auth.wms.test" &&
      url.origin !== "http://localhost:3000"
    ) {
      await cdp("Fetch.failRequest", {
        requestId,
        errorReason: "BlockedByClient",
      });
      return;
    }
    calls.push({ path: url.pathname, method: request.method });
    if (request.method === "OPTIONS") {
      status = 204;
    } else if (url.host === "auth.wms.test") {
      if (url.pathname.endsWith("/token")) body = token();
      else if (url.pathname.endsWith("/signup")) {
        signup = true;
        const data = JSON.parse(request.postData);
        assert.deepEqual(data.data, { display_name: "Sinh viên mới" });
        assert.equal("role" in data, false);
        body = { user: user(), session: null };
      } else if (url.pathname.endsWith("/user")) body = user();
      else if (url.pathname.endsWith("/logout")) {
        status = 204;
      } else {
        status = 400;
        body = { message: "Unexpected Auth fixture request" };
      }
    } else if (url.pathname === "/config/issue3") body = { enabled: true };
    else if (url.pathname === "/api/v1/auth/me")
      body = {
        data: {
          id: owner,
          email: "organizer@example.test",
          display_name: "Organizer fixture",
          role,
        },
      };
    else if (
      url.pathname === "/api/v1/workshops" &&
      request.method === "POST"
    ) {
      creates++;
      body = { data: { id: "9007199254740993" } };
    } else if (url.pathname.endsWith("/banner")) {
      banners++;
      if (bannerMode === "reject") {
        status = 415;
        body = {
          error: {
            code: "UNSUPPORTED_MEDIA_TYPE",
            message: "Ảnh không hợp lệ.",
          },
        };
      } else if (bannerMode === "uncertain") {
        status = 500;
        body = {
          error: { code: "INTERNAL_ERROR", message: "Không rõ kết quả lưu." },
        };
      } else
        body = {
          data: {
            workshop_id: "9007199254740993",
            banner_url: "https://banners.example.test/ok.png",
          },
        };
    } else {
      await cdp("Fetch.continueRequest", { requestId });
      return;
    }
    await cdp("Fetch.fulfillRequest", {
      requestId,
      responseCode: status,
      responseHeaders: [
        { name: "Content-Type", value: "application/json" },
        { name: "Access-Control-Allow-Origin", value: base },
        {
          name: "Access-Control-Allow-Headers",
          value:
            "authorization,apikey,content-type,x-client-info,x-supabase-api-version",
        },
        { name: "Access-Control-Allow-Methods", value: "GET,POST,OPTIONS" },
      ],
      body:
        status === 204
          ? ""
          : Buffer.from(JSON.stringify(body)).toString("base64"),
    });
  } catch (error) {
    let protocol;
    try { protocol = JSON.parse(error.message); } catch { /* non-protocol errors remain failures */ }
    if (networkId && protocol?.code === -32602 && /^Invalid InterceptionId\.$/i.test(protocol.message)) {
      // A navigation/AbortController may cancel this exact request before the
      // fixture response arrives. Require independent Network cancellation proof.
      for (let i = 0; i < 20 && !cancelledNetwork.has(networkId); i++) await new Promise(r => setTimeout(r, 10));
      if (cancelledNetwork.has(networkId)) { cancelledFixtureRequests++; return; }
    }
    browserErrors.push(error.message);
    // Keep both errors observable; never issue an unhandled second rejection.
    try { await cdp("Fetch.failRequest", { requestId, errorReason: "Failed" }); }
    catch (cleanupError) { browserErrors.push(cleanupError.message); }
  }
});
async function evaluate(expression) {
  const { result, exceptionDetails } = await cdp("Runtime.evaluate", {
    expression,
    returnByValue: true,
    awaitPromise: true,
  });
  if (exceptionDetails) throw Error(exceptionDetails.text);
  return result.value;
}
async function until(expression) {
  for (let i = 0; i < 100; i++) {
    if (await evaluate(expression)) return;
    await new Promise((r) => setTimeout(r, 50));
  }
  throw Error("Timed out: " + expression);
}
async function navigate(path) {
  const navigation = await cdp("Page.navigate", { url: base + path });
  assert.equal(navigation.errorText, undefined);
  for (let i = 0; i < 160 && !loaded.has(navigation.loaderId); i++) await new Promise(r => setTimeout(r, 50));
  assert.ok(loaded.has(navigation.loaderId), "new document load must finish");
}
async function click(text) {
  await evaluate(
    `(()=>{const matches=[...document.querySelectorAll('button,a')].filter(e=>e.textContent.trim()===${JSON.stringify(text)});const el=matches.find(e=>e.tagName==='BUTTON'&&e.type==='submit')??matches[0];if(!el)throw Error('No control');el.click();})()`,
  );
}
async function fill(name, value) {
  await evaluate(
    `(()=>{const el=document.querySelector('[name="${name}"]');const setter=Object.getOwnPropertyDescriptor(el.tagName==='TEXTAREA'?HTMLTextAreaElement.prototype:HTMLInputElement.prototype,'value').set;setter.call(el,${JSON.stringify(value)});el.dispatchEvent(new Event('input',{bubbles:true}));el.dispatchEvent(new Event('change',{bubbles:true}));})()`,
  );
}
await cdp("Page.enable");
await cdp("Runtime.enable");
await cdp("Network.enable");
await cdp("Page.setLifecycleEventsEnabled", { enabled: true });
await cdp("Fetch.enable", { patterns: [{ urlPattern: "*" }] });
try {
  await navigate("/auth");
  await evaluate("localStorage.clear()");
  await navigate("/organizer/workshops/new");
  await until('document.body.innerText.includes("Vui lòng đăng nhập")');
  assert.equal(await evaluate('!!document.querySelector("form")'), false);
  await navigate("/auth");
  await until('!!document.querySelector("input[name=email]")');
  await fill("email", "organizer@example.test");
  await fill("password", "test-password");
  await click("Đăng nhập");
  await until('document.body.innerText.includes("Organizer fixture")');
  await navigate("/organizer/workshops/new");
  await until('!!document.querySelector("input[name=title]")');
  const values = {
    title: "Workshop browser fixture",
    description: "Description",
    location: "Room",
    category: "Custom category",
    capacity: "3",
    start_at: "2099-01-02T12:00",
    end_at: "2099-01-02T13:00",
    registration_deadline: "2099-01-01T12:00",
  };
  for (const [name, value] of Object.entries(values)) await fill(name, value);
  await evaluate(
    `(()=>{const bytes=Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aMFkAAAAASUVORK5CYII='),c=>c.charCodeAt(0));const dt=new DataTransfer();dt.items.add(new File([bytes],'banner.png',{type:'image/png'}));const input=document.querySelector('input[type=file]');input.files=dt.files;input.dispatchEvent(new Event('change',{bubbles:true}));})()`,
  );
  await click("Tạo workshop");
  await until('document.body.innerText.includes("Thử tải banner lại")');
  assert.equal(creates, 1);
  assert.equal(banners, 1);
  bannerMode = "uncertain";
  await click("Thử tải banner lại");
  await until('document.body.innerText.includes("Chưa xác định kết quả lưu")');
  assert.equal(creates, 1);
  assert.equal(banners, 2);
  assert.equal(
    await evaluate(
      '[...document.querySelectorAll("button")].find(b=>b.textContent.trim()==="Cần xác minh kết quả")?.disabled===true',
    ),
    true,
  );
  assert.ok(
    await evaluate('document.body.innerText.includes("9007199254740993")'),
  );
  for (const [width, height] of [
    [1440, 900],
    [768, 1024],
    [390, 844],
    [320, 844],
  ]) {
    await cdp("Emulation.setDeviceMetricsOverride", {
      width,
      height,
      deviceScaleFactor: 1,
      mobile: width < 500,
    });
    assert.ok(
      await evaluate("document.documentElement.scrollWidth <= innerWidth+1"),
      `overflow at ${width}`,
    );
    if (process.env.WMS_UI_SHOTS) {
      const { data } = await cdp("Page.captureScreenshot", {
        format: "png",
        captureBeyondViewport: true,
      });
      await writeFile(
        `${process.env.WMS_UI_SHOTS}/create-${width}.png`,
        Buffer.from(data, "base64"),
      );
    }
  }
  await cdp("Emulation.setDeviceMetricsOverride", {
    width: 1440,
    height: 900,
    deviceScaleFactor: 1,
    mobile: false,
  });
  await click("Đăng xuất");
  await until('document.body.innerText.includes("Vui lòng đăng nhập")');
  assert.equal(
    await evaluate('document.body.innerText.includes("9007199254740993")'),
    false,
  );
  role = "student";
  await navigate("/auth");
  await until('!!document.querySelector("input[name=email]")');
  await fill("email", "student@example.test");
  await fill("password", "test-password");
  await click("Đăng nhập");
  await until('document.body.innerText.includes("Organizer fixture")');
  await navigate("/organizer/workshops/new");
  await until(
    'document.body.innerText.includes("Bạn không có quyền truy cập")',
  );
  assert.equal(await evaluate('!!document.querySelector("form")'), false);
  await navigate("/auth");
  await until('document.body.innerText.includes("Tài khoản của bạn")');
  await click("Đăng xuất");
  await until('!!document.querySelector("input[name=email]")');
  await click("Đăng ký");
  await fill("display_name", "Sinh viên mới");
  await fill("email", "new@example.test");
  await fill("password", "test-password");
  await click("Tạo tài khoản sinh viên");
  await until('document.body.innerText.includes("kiểm tra email xác nhận")');
  assert.ok(signup);
  assert.deepEqual(browserErrors, []);
  console.log(
    JSON.stringify({
      status: "PASS",
      scope: "Chromium UI with HTTP fakes, NOT real Auth/DB",
      checks: [
        "guest guard",
        "real SDK login against fake endpoint",
        "profile role from API",
        "create then banner definite failure",
        "banner-only retry",
        "unknown commit blocks resubmit",
        "logout clears private form",
        "student organizer denial",
        "signup display_name-only and confirmation",
        "no overflow at 1440/768/390/320",
        "no uncaught browser exceptions",
      ],
      creates,
      banners,
      cancelledFixtureRequests,
    }),
  );
} catch (error) {
  console.error(
    JSON.stringify({
      ui: await evaluate("document.body.innerText"),
      calls,
      browserErrors,
    }),
  );
  throw error;
} finally {
  ws.close();
}
