// HTTP fixtures only. Run enabled FE on 5174, default-disabled FE on 5175; dedicated Chromium CDP 9223.
import assert from "node:assert/strict";
const root = "http://127.0.0.1:5174",
  disabledRoot = "http://127.0.0.1:5175";
const errors = [];
const state = {
  gate: "on",
  logoutFail: false,
  profileStatus: 200,
  createMode: "ok",
  bannerMode: "ok",
  creates: 0,
  banners: 0,
  authMutations: 0,
  logoutCalls: 0,
};
const actors = {
  a: "11111111-1111-4111-8111-111111111111",
  b: "22222222-2222-4222-8222-222222222222",
};
const user = (id) => ({
  id,
  email: `${id === actors.a ? "a" : "b"}@example.test`,
  aud: "authenticated",
  role: "authenticated",
  app_metadata: { provider: "email", providers: ["email"] },
  user_metadata: {},
  created_at: "2026-12-17T00:00:00Z",
});
const token = (id) =>
  `${Buffer.from('{"alg":"HS256"}').toString("base64url")}.${Buffer.from(JSON.stringify({ sub: id, exp: Math.floor(Date.now() / 1000) + 3600 })).toString("base64url")}.fixture`;
const session = (id) => ({
  access_token: token(id),
  expires_at: Math.floor(Date.now() / 1000) + 3600,
  expires_in: 3600,
  token_type: "bearer",
  refresh_token: "fixture-only",
  user: user(id),
});
function fromHeader(request) {
  try {
    const auth = Object.entries(request.headers).find(
      ([k]) => k.toLowerCase() === "authorization",
    )?.[1];
    return JSON.parse(Buffer.from(auth.split(".")[1], "base64url")).sub;
  } catch {
    return actors.a;
  }
}
async function page(base = root) {
  const info = await (
    await fetch(
      `http://127.0.0.1:9223/json/new?${encodeURIComponent("about:blank")}`,
      { method: "PUT" },
    )
  ).json();
  const ws = new WebSocket(info.webSocketDebuggerUrl);
  await new Promise((r) => ws.addEventListener("open", r, { once: true }));
  let seq = 0;
  const tasks = new Map();
  const call = (method, params = {}) =>
    new Promise((resolve, reject) => {
      const id = ++seq;
      tasks.set(id, { resolve, reject });
      ws.send(JSON.stringify({ id, method, params }));
    });
  ws.addEventListener("message", async (event) => {
    const m = JSON.parse(event.data);
    if (m.id) {
      const task = tasks.get(m.id);
      if (task) {
        tasks.delete(m.id);
        m.error ? task.reject(Error(m.error.message)) : task.resolve(m.result);
      }
      return;
    }
    if (m.method === "Runtime.exceptionThrown")
      errors.push(m.params.exceptionDetails.text);
    if (m.method === "Runtime.consoleAPICalled" && m.params.type === "error") {
      const message = m.params.args
        .map((a) => a.value ?? a.description ?? "")
        .join(" ");
      if (
        /cannot be a child|validateDOMNesting|nesting|not valid inside/i.test(
          message,
        )
      )
        errors.push(message);
    }
    if (m.method !== "Fetch.requestPaused") return;
    const { request, requestId } = m.params;
    const url = new URL(request.url);
    const send = async (status, body) =>
      call("Fetch.fulfillRequest", {
        requestId,
        responseCode: status,
        responseHeaders: [
          { name: "Content-Type", value: "application/json" },
          { name: "Cache-Control", value: "no-store" },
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
    try {
      if (url.origin === base) {
        await call("Fetch.continueRequest", { requestId });
        return;
      }
      if (
        !["https://auth.wms.test", "http://localhost:3000"].includes(url.origin)
      ) {
        await call("Fetch.failRequest", {
          requestId,
          errorReason: "BlockedByClient",
        });
        return;
      }
      if (request.method === "OPTIONS") {
        await send(204, {});
        return;
      }
      if (url.pathname === "/config/issue3") {
        if (state.gate === "unavailable") {
          await call("Fetch.failRequest", {
            requestId,
            errorReason: "ConnectionRefused",
          });
          return;
        }
        if (state.gate === "timeout") return;
        await send(
          200,
          state.gate === "malformed"
            ? { enabled: "true" }
            : { enabled: state.gate === "on" },
        );
        return;
      }
      if (url.host === "auth.wms.test") {
        if (url.pathname.endsWith("/token")) {
          state.authMutations++;
          const email = JSON.parse(request.postData ?? "{}").email;
          await send(
            200,
            session(email?.startsWith("b@") ? actors.b : actors.a),
          );
          return;
        }
        if (url.pathname.endsWith("/logout")) {
          state.logoutCalls++;
          await send(
            state.logoutFail ? 503 : 204,
            state.logoutFail ? { message: "Fixture network failure" } : {},
          );
          return;
        }
        if (url.pathname.endsWith("/user")) {
          await send(200, user(fromHeader(request)));
          return;
        }
        if (url.pathname.endsWith("/signup")) {
          state.authMutations++;
          await send(200, { user: user(actors.a), session: null });
          return;
        }
      }
      if (url.pathname === "/api/v1/auth/me") {
        const id = fromHeader(request);
        await send(
          state.profileStatus,
          state.profileStatus === 200
            ? {
                data: {
                  id,
                  email: user(id).email,
                  display_name: id === actors.a ? "Actor A" : "Actor B",
                  role: "organizer",
                },
              }
            : {
                error: {
                  code:
                    state.profileStatus === 403
                      ? "FORBIDDEN"
                      : "INTERNAL_ERROR",
                  message: "Profile fixture unavailable",
                },
              },
        );
        return;
      }
      if (url.pathname === "/api/v1/workshops" && request.method === "POST") {
        state.creates++;
        assert.equal(
          Object.keys(request.headers).some(
            (k) => k.toLowerCase() === "idempotency-key",
          ),
          false,
        );
        if (state.createMode === "hold") return;
        if (state.createMode === "lost") {
          await call("Fetch.failRequest", {
            requestId,
            errorReason: "TimedOut",
          });
          return;
        }
        await send(201, { data: { id: "9007199254740993" } });
        return;
      }
      if (url.pathname.endsWith("/banner")) {
        state.banners++;
        if (state.bannerMode === "lost") {
          await call("Fetch.failRequest", {
            requestId,
            errorReason: "TimedOut",
          });
          return;
        }
        await send(
          state.bannerMode === "reject" ? 415 : 201,
          state.bannerMode === "reject"
            ? {
                error: {
                  code: "UNSUPPORTED_MEDIA_TYPE",
                  message: "Banner fixture rejected",
                },
              }
            : {
                data: {
                  workshop_id: "9007199254740993",
                  banner_url: "https://banners.example.test/ok.png",
                },
              },
        );
        return;
      }
      await call("Fetch.failRequest", {
        requestId,
        errorReason: "BlockedByClient",
      });
    } catch (error) {
      if (
        !/Invalid InterceptionId|Invalid interceptionId|session.*closed|Target closed/i.test(
          error.message,
        )
      )
        errors.push(error.message);
    }
  });
  const evaluate = async (expression) => {
    const r = await call("Runtime.evaluate", {
      expression,
      returnByValue: true,
      awaitPromise: true,
    });
    if (r.exceptionDetails) throw Error(r.exceptionDetails.text);
    return r.result.value;
  };
  const until = async (expression) => {
    for (let i = 0; i < 160; i++) {
      if (await evaluate(expression)) return;
      await new Promise((r) => setTimeout(r, 50));
    }
    throw Error(
      "Timed out: " +
        expression +
        " UI=" +
        (await evaluate("document.body.innerText")),
    );
  };
  const goto = async (path) => {
    await call("Page.navigate", { url: base + path });
    await until('document.readyState==="complete"');
  };
  const click = async (text) =>
    evaluate(
      `(()=>{const matches=[...document.querySelectorAll('button,a,summary')].filter(e=>e.textContent.trim()===${JSON.stringify(text)}&&e.getClientRects().length);const el=matches.find(e=>e.tagName==='BUTTON'&&e.type==='submit')??matches[0];if(!el)throw Error('Missing control: '+${JSON.stringify(text)});el.click();})()`,
    );
  const fill = async (name, value) =>
    evaluate(
      `(()=>{const el=document.querySelector('[name="${name}"]');const prototype=el.tagName==='TEXTAREA'?HTMLTextAreaElement.prototype:el.tagName==='SELECT'?HTMLSelectElement.prototype:HTMLInputElement.prototype;Object.getOwnPropertyDescriptor(prototype,'value').set.call(el,${JSON.stringify(value)});el.dispatchEvent(new Event('input',{bubbles:true}));el.dispatchEvent(new Event('change',{bubbles:true}));})()`,
    );
  await call("Page.enable");
  await call("Runtime.enable");
  await call("Fetch.enable", { patterns: [{ urlPattern: "*" }] });
  return {
    call,
    evaluate,
    until,
    goto,
    click,
    fill,
    async close() {
      ws.close();
      await fetch(`http://127.0.0.1:9223/json/close/${info.id}`);
    },
  };
}
async function login(p, actor = "a") {
  await p.goto("/auth");
  await p.until('!!document.querySelector("input[name=email]")');
  await p.fill("email", `${actor}@example.test`);
  await p.fill("password", "fixture-password");
  await p.click("Đăng nhập");
}
async function form(p) {
  await p.goto("/organizer/workshops/new");
  await p.until('!!document.querySelector("input[name=title]")');
  for (const [name, value] of Object.entries({
    title: "Private fixture title",
    description: "Private fixture text",
    location: "Room",
    category: "General",
    capacity: "2",
    start_at: "2099-01-02T12:00",
    end_at: "2099-01-02T13:00",
    registration_deadline: "2099-01-01T12:00",
  }))
    await p.fill(name, value);
}
async function chooseFile(p) {
  await p.evaluate(
    `(()=>{const dt=new DataTransfer();dt.items.add(new File([new Uint8Array([1,2,3])],'fixture.png',{type:'image/png'}));const el=document.querySelector('input[type=file]');el.files=dt.files;el.dispatchEvent(new Event('change',{bubbles:true}));})()`,
  );
}
async function reconcile(p, outcome, id) {
  await p.click("Xác minh intent với người được ủy quyền");
  await p.fill("outcome", outcome);
  if (id) await p.fill("workshop_id", id);
  await p.fill("reference", "Fixture authorized verification");
  await p.evaluate(`document.querySelector('input[name=confirmed]').click()`);
  await p.click("Ghi nhận xác minh thủ công");
}
const p = await page();
const opened = [p];
try {
  await p.goto("/auth");
  await p.evaluate("localStorage.clear()");
  const off = await page(disabledRoot);
  opened.push(off);
  await off.goto("/auth");
  await off.until('document.body.innerText.includes("đang tắt")');
  assert.equal(
    await off.evaluate('!!document.querySelector("input[name=email]")'),
    false,
  );
  for (const gate of ["off", "malformed", "unavailable", "timeout"]) {
    state.gate = gate;
    const before = state.authMutations;
    await p.goto("/auth");
    await p.until('document.body.innerText.includes("đang tắt")');
    assert.equal(
      await p.evaluate('!!document.querySelector("input[name=email]")'),
      false,
    );
    assert.equal(state.authMutations, before);
  }
  state.gate = "on";
  await login(p);
  await p.until('document.body.innerText.includes("Actor A")');
  // Concurrent same-actor tabs: both mount before the first request, then only one create may leave.
  const second = await page();
  opened.push(second);
  await form(p);
  await form(second);
  state.createMode = "hold";
  await p.click("Tạo workshop");
  await p.until(
    `localStorage.getItem('wms:mutation:v1:${actors.a}:create-workshop')?.includes('pending-create')`,
  );
  await second.evaluate(
    `(()=>{const button=[...document.querySelectorAll('button')].find(b=>b.textContent.trim()==='Tạo workshop');if(button&&!button.disabled)button.click();})()`,
  );
  await second.until("/chưa xác minh|tab khác/.test(document.body.innerText)");
  assert.equal(state.creates, 1);
  await p.goto("/organizer/workshops/new");
  await p.until('document.body.innerText.includes("chưa xác minh")');
  assert.equal(state.creates, 1);
  await second.close();
  opened.splice(opened.indexOf(second), 1);
  // No create occurred in this held fake server; authorized fixture verification permits a new intent.
  await reconcile(p, "not-created");
  await p.until('document.body.innerText.includes("chủ động gửi intent mới")');
  state.createMode = "ok";
  state.bannerMode = "reject";
  await form(p);
  await chooseFile(p);
  await p.click("Tạo workshop");
  await p.until('document.body.innerText.includes("Thử tải banner lại")');
  assert.equal(state.creates, 2);
  await p.goto("/organizer/workshops/new");
  await p.until('document.body.innerText.includes("Thử tải banner lại")');
  assert.ok(
    await p.evaluate('document.body.innerText.includes("9007199254740993")'),
  );
  assert.equal(state.creates, 2);
  state.bannerMode = "lost";
  await chooseFile(p);
  await p.click("Thử tải banner lại");
  await p.until('document.body.innerText.includes("Chưa xác định")');
  await p.goto("/organizer/workshops/new");
  await p.until('document.body.innerText.includes("chưa xác minh")');
  assert.equal(state.creates, 2);
  assert.equal(state.banners, 2);
  const stored = await p.evaluate(
    `localStorage.getItem('wms:mutation:v1:${actors.a}:create-workshop')`,
  );
  assert.ok(
    !stored.includes("Private") &&
      !stored.includes("access_token") &&
      !stored.includes("example.test"),
  );
  // Logout failure in mobile HTML: one alert, retry survives reload, no token use/restoration.
  await p.goto("/auth");
  await p.until('document.body.innerText.includes("Tài khoản của bạn")');
  await p.call("Emulation.setDeviceMetricsOverride", {
    width: 390,
    height: 844,
    deviceScaleFactor: 1,
    mobile: true,
  });
  await p.evaluate(
    `document.querySelector('[aria-label="Mở menu điều hướng"]').click()`,
  );
  state.logoutFail = true;
  await p.click("Đăng xuất");
  await p.until('document.querySelectorAll("[role=alert]").length===1');
  assert.equal(
    await p.evaluate('document.querySelectorAll("[role=alert]").length'),
    1,
  );
  assert.equal(
    await p.evaluate('document.querySelector("svg p")===null'),
    true,
  );
  await p.goto("/auth");
  await p.until('document.body.innerText.includes("Thử đăng xuất lại")');
  assert.equal(
    await p.evaluate(
      `import('/src/lib/supabase.ts').then(m=>m.getAccessToken()).then(x=>x===null)`,
    ),
    true,
  );
  const observer = await page();
  opened.push(observer);
  await observer.goto("/auth");
  await observer.until('document.body.innerText.includes("Thử đăng xuất lại")');
  await p.evaluate(
    `(()=>{const key=Object.keys(localStorage).find(k=>k.endsWith('-auth-token'));if(key){const s=JSON.parse(localStorage.getItem(key));s.expires_at+=100;localStorage.setItem(key,JSON.stringify(s));}})()`,
  );
  await observer.until('!document.body.innerText.includes("Actor A")');
  state.logoutFail = false;
  await p.click("Thử đăng xuất lại");
  await p.until('!!document.querySelector("input[name=email]")');
  await observer.until('!!document.querySelector("input[name=email]")');
  await off.until('document.body.innerText.includes("đang tắt")');
  assert.equal(
    await off.evaluate('!!document.querySelector("input[name=email]")'),
    false,
  );
  // Actor B sees no A marker; returning to A restores it, never a fresh create.
  await login(p, "b");
  await p.until('document.body.innerText.includes("Actor B")');
  await form(p);
  assert.equal(
    await p.evaluate('document.body.innerText.includes("9007199254740993")'),
    false,
  );
  await p.goto("/auth");
  await p.until('document.body.innerText.includes("Tài khoản của bạn")');
  await p.click("Đăng xuất");
  await p.until('!!document.querySelector("input[name=email]")');
  await login(p, "a");
  await p.until('document.body.innerText.includes("Actor A")');
  await p.goto("/organizer/workshops/new");
  await p.until('document.body.innerText.includes("chưa xác minh")');
  assert.equal(state.creates, 2);
  await reconcile(p, "completed", "9007199254740993");
  await p.until(
    'document.body.innerText.includes("Tạo workshop khác bằng intent mới")',
  );
  await p.click("Tạo workshop khác bằng intent mới");
  state.bannerMode = "ok";
  await form(p);
  await p.click("Tạo workshop");
  await p.until('document.body.innerText.includes("Workshop đã được tạo")');
  assert.equal(state.creates, 3);
  // Profile failure preserves logout path and describes provider/app states separately.
  for (const status of [403, 500]) {
    await p.goto("/auth");
    await p.until('document.body.innerText.includes("Tài khoản của bạn")');
    await p.click("Đăng xuất");
    await p.until('!!document.querySelector("input[name=email]")');
    state.profileStatus = status;
    await login(p);
    await p.until(
      'document.body.innerText.includes("quyền truy cập ứng dụng chưa sẵn sàng")',
    );
    assert.ok(
      await p.evaluate(
        '!![...document.querySelectorAll("button")].find(b=>b.textContent.includes("Đăng xuất phiên provider"))',
      ),
    );
    await p.click("Đăng xuất phiên provider");
    state.profileStatus = 200;
    await p.until('!!document.querySelector("input[name=email]")');
    await login(p);
    await p.until('document.body.innerText.includes("Actor A")');
  }
  // Browser capability failures must not start a mutation or drop a known intent.
  await p.goto("/organizer/workshops/new");
  await p.until(
    'document.body.innerText.includes("Tạo workshop khác bằng intent mới")',
  );
  await p.click("Tạo workshop khác bằng intent mới");
  await form(p);
  const beforeCapabilities = state.creates;
  await p.evaluate(
    `Object.defineProperty(navigator,'locks',{value:undefined,configurable:true})`,
  );
  await p.click("Tạo workshop");
  await p.until('document.body.innerText.includes("Web Locks")');
  assert.equal(state.creates, beforeCapabilities);
  await form(p);
  await p.evaluate(
    `Storage.prototype.setItem=function(){throw new Error('Storage fixture blocked');}`,
  );
  await p.click("Tạo workshop");
  await p.until(
    'document.body.innerText.includes("Storage fixture blocked")||document.body.innerText.includes("Không thể")',
  );
  assert.equal(state.creates, beforeCapabilities);
  // R25-03 delay the peer removal handler until after a new shared login.
  // Run same-account and different-account transitions; no peer SDK signOut
  // exists to succeed/fail late against the replacement session.
  await p.goto("/auth");
  await p.until('document.body.innerText.includes("Tài khoản của bạn")');
  for (const nextActor of ["a", "b"]) {
    const peer = await page(); opened.push(peer);
    await peer.call("Page.addScriptToEvaluateOnNewDocument", {source: `
      window.__held=[];
      const add=window.addEventListener.bind(window);
      window.addEventListener=function(type,fn,opts){
        if(type==='storage') return add(type,e=>{
          if(e.key==='wms:auth:v1:logout-suspended' && e.newValue===null) window.__held.push(()=>fn(e));
          else fn(e);
        },opts);
        return add(type,fn,opts);
      };`});
    await peer.goto("/auth");
    await peer.until('document.body.innerText.includes("Tài khoản của bạn")');
    await p.click("Đăng xuất");
    await p.until('!!document.querySelector("input[name=email]")');
    await peer.until('window.__held.length>0');
    await login(p,nextActor);
    await p.until(`document.body.innerText.includes("Actor ${nextActor.toUpperCase()}")`);
    const logoutCount=state.logoutCalls;
    state.logoutFail=true; // a stale cleanup would now fail and re-suspend
    await peer.evaluate('window.__held.splice(0).forEach(run=>run())');
    await peer.until('!!document.querySelector("input[name=email]")');
    assert.equal(state.logoutCalls,logoutCount);
    assert.equal(await p.evaluate('localStorage.getItem("wms:auth:v1:logout-suspended")'),null);
    assert.equal(await p.evaluate("import('/src/lib/supabase.ts').then(m=>m.getAccessToken()).then(t=>t!==null)"),true);
    state.logoutFail=false;
    await peer.close(); opened.splice(opened.indexOf(peer),1);
  }
  assert.deepEqual(errors, []);
  console.log(
    JSON.stringify({
      status: "PASS",
      scope: "F01/F02/F03/F06 Chromium HTTP fixtures only",
      creates: state.creates,
      banners: state.banners,
      checks: [
        "disabled SDK configured",
        "FE/BE mismatch/malformed/unavailable/timeout",
        "two-tab single create",
        "pending reload",
        "known-ID banner rejection and timeout reload",
        "durable minimal marker",
        "mobile single HTML alert",
        "logout fail/retry/reload/cross-tab",
        "suspended token blocked",
        "actor isolation",
        "deliberate new intent after verified completion",
        "profile 403/500 logout path",
        "no DOM warnings",
        "delayed peer cleanup after same/different account login cannot mutate SDK or suspend replacement",
      ],
    }),
  );
} finally {
  await Promise.allSettled(opened.map((p) => p.close()));
}
