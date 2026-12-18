// HTTP fixtures only. Run enabled FE on 5174, default-disabled FE on 5175; dedicated Chromium CDP 9223.
import assert from "node:assert/strict";
const root = "http://127.0.0.1:5174",
  disabledRoot = "http://127.0.0.1:5175";
const errors = [];
const state = {
  gate: "on",
  logoutFail: false,
  logoutHold: false,
  profileRole: "organizer",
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
  const loaded = new Set();
  const external = [];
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
    if (m.method === "Page.lifecycleEvent" && m.params.name === "load") loaded.add(m.params.loaderId);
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
      external.push(url.origin + url.pathname);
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
          if (state.logoutHold) { state.releaseLogout = () => send(503, {message:"held fixture failure"}); return; }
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
        if (state.profileStatus === 0) return;
        const id = fromHeader(request);
        await send(
          state.profileStatus,
          state.profileStatus === 200
            ? {
                data: {
                  id,
                  email: user(id).email,
                  display_name: id === actors.a ? "Actor A" : "Actor B",
                  role: state.profileRole,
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
    if (r.exceptionDetails) throw Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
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
    const navigation = await call("Page.navigate", {url:base + path});
    for(let i=0;i<160&&!loaded.has(navigation.loaderId);i++) await new Promise(r=>setTimeout(r,50));
    assert.ok(loaded.has(navigation.loaderId));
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
  await call("Page.setLifecycleEventsEnabled",{enabled:true});
  await call("Runtime.enable");
  await call("Fetch.enable", { patterns: [{ urlPattern: "*" }] });
  return {
    call,
    external,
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
const opened=[];
async function shell(p,privateContent=false){
  assert.deepEqual(await p.evaluate('[document.querySelectorAll("header").length,document.querySelectorAll("footer").length,document.querySelectorAll("main").length]'),[1,1,1]);
  assert.equal(await p.evaluate(`!!document.querySelector('[aria-label="Menu Ban tổ chức"]')`),privateContent);
}
try {
 const p=await page();opened.push(p);await p.goto('/auth');await p.evaluate('localStorage.clear()');
 const denied=await page(disabledRoot);opened.push(denied);
 const paths=['/organizer/workshops','/organizer/workshops/new','/organizer/workshops/101/roster'];
 for(const path of paths){await denied.goto(path);await denied.until('document.body.innerText.includes("Phiên chưa khả dụng")');await shell(denied);}
 for(const path of paths){await p.goto(path);await p.until('document.body.innerText.includes("Vui lòng đăng nhập")');await shell(p);assert.equal(await p.evaluate('!!document.querySelector("input[name=title]")'),false);}
 state.profileRole='student';await login(p);await p.until('document.body.innerText.includes("Actor A")');
 for(const path of paths){await p.goto(path);await p.until('document.body.innerText.includes("Bạn không có quyền")');await shell(p);}
 await p.goto('/auth');await p.until('document.body.innerText.includes("Tài khoản của bạn")');await p.click('Đăng xuất');await p.until('!!document.querySelector("input[name=email]")');
 state.profileRole='organizer';await login(p);await p.until('document.body.innerText.includes("Actor A")');
 for(const path of paths){await p.goto(path);await p.until(`!!document.querySelector('[aria-label="Menu Ban tổ chức"]')`);await shell(p,true);}
 state.profileStatus=0;await p.goto('/organizer/workshops/new');await p.until('document.body.innerText.includes("Đang xác minh phiên")');await shell(p);
 state.profileStatus=500;await p.goto('/organizer/workshops/new');await p.until('document.body.innerText.includes("Chưa thể truy cập")');await shell(p);
 state.profileStatus=200;await form(p);await shell(p,true);
 state.logoutHold=true;await p.click('Đăng xuất');await p.until('document.body.innerText.includes("Đang đăng xuất")');await shell(p);
 await p.until('document.querySelectorAll("[role=alert]").length===0');
 await state.releaseLogout();state.logoutHold=false;await p.until('document.body.innerText.includes("Thử đăng xuất lại")');await shell(p);
 assert.equal(await p.evaluate('document.querySelectorAll("[role=alert]").length'),1);
 await p.call('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});await shell(p);
 await p.click('Thử đăng xuất lại');await p.until('document.body.innerText.includes("Vui lòng đăng nhập")');
 await login(p);await p.until('document.body.innerText.includes("Actor A")');await form(p);
 state.createMode='lost';await p.click('Tạo workshop');await p.until('document.body.innerText.includes("Kết quả cần được xác minh")');
 await p.evaluate(`Object.defineProperty(navigator,'clipboard',{value:{writeText:async value=>{window.__copied=value}},configurable:true})`);
 const before=state.creates;await p.click('Sao chép thông tin xác minh');await p.until('!!window.__copied');
 const copied=await p.evaluate('window.__copied');assert.ok(copied.includes('Actor:'));assert.ok(copied.includes('Intent:'));assert.ok(!/Private|fixture-password|access_token|Bearer/.test(copied));assert.equal(state.creates,before);
 await p.goto('/organizer/workshops/new');await p.until('document.body.innerText.includes("Kết quả cần được xác minh")');assert.equal(state.creates,before);
 for(const [port,role] of [[5177,'organizer'],[5178,'student']]){
   const preview=await page(`http://127.0.0.1:${port}`);opened.push(preview);
   await preview.goto(role==='student'?'/dev-preview/my-workshops':'/dev-preview/organizer/workshops');
   await preview.until('document.body.innerText.includes("Dữ liệu mẫu / DEV preview")');await shell(preview);
   assert.equal(await preview.evaluate(`import('/src/lib/supabase.ts').then(m=>m.supabase===null)`),true);
   assert.equal(await preview.evaluate(`import('/src/lib/api.ts').then(m=>m.apiFetch('/workshops',{method:'POST',body:{}})).then(()=>false,e=>e.code==='FORBIDDEN')`),true);
   if(role==='organizer'){await preview.goto('/dev-preview/organizer/workshops/101/roster');await preview.until('document.body.innerText.includes("Roster — scaffold #9")');}
   await preview.goto(role==='student'?'/dev-preview/organizer/workshops':'/dev-preview/my-workshops');await preview.until('document.body.innerText.includes("DEV preview không khả dụng")');
   await preview.goto('/organizer/workshops/new');await preview.until('document.body.innerText.includes("Phiên chưa khả dụng")');assert.equal(await preview.evaluate('!!document.querySelector("input[name=title]")'),false);
   assert.deepEqual(preview.external,[]);
 }
 const production=await page('http://127.0.0.1:5179');opened.push(production);
 await production.goto('/dev-preview/organizer/workshops');await production.until('document.body.innerText.includes("DEV preview không khả dụng")');
 assert.equal(await production.evaluate('document.body.innerText.includes("Dữ liệu mẫu / DEV preview")'),false);
 assert.deepEqual(production.external,[]);assert.deepEqual(errors,[]);
 console.log(JSON.stringify({status:'PASS',scope:'WP0 shell/DEV preview/uncertain fixture only',checks:['one public shell for guest/student/disabled/loading/error/logout/organizer','no protected children while denied','single logout alert mobile','copy minimal verification details without mutation','reload unknown remains blocked','DEV role fixture-only API/SDK blocked','production ignores preview']}));
}finally{await Promise.allSettled(opened.map(p=>p.close()))}
