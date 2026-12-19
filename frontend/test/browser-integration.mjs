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
  profileRole: "student",
  full: false,
  registrationMode: "ok",
  registrations: 0,
};
const heldRegistrations = [];
const detail = (id = "101") => ({ id, title:"Combined integration fixture", description:"Public details", location:"Room", category:"General", banner_url:null, organizer_id:"33333333-3333-4333-8333-333333333333", start_at:"2099-01-02T00:00:00Z", end_at:"2099-01-02T01:00:00Z", registration_deadline:"2099-01-01T00:00:00Z", capacity:10, confirmed_count:state.full?10:1, remaining_slots:state.full?0:9, waitlist_count:0, registration_status:"open",event_status:"active",is_registration_available:true,speaker:null,eligibility_notes:"ALL",created_at:"2026-01-01T00:00:00Z",updated_at:"2026-01-01T00:00:00Z" });
const registration = (waitlist=false, id="101") => ({ id:"700",workshop_id:id,status:waitlist?"waitlisted":"confirmed",ticket:waitlist?null:{registration_id:id==="101"?"PRIVATE-A-TICKET":"PRIVATE-B-TICKET"},queue_position:waitlist?1:null, registered_at:"2026-12-17T00:00:00Z",confirmed_at:null,cancelled_at:null,cancellation_reason:null });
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
              "authorization,apikey,content-type,x-client-info,x-supabase-api-version,idempotency-key",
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
      if (url.pathname === "/api/v1/workshops" && request.method === "GET") {
        await send(200,{data:[detail()],pagination:{page:1,limit:12,total:1}});return;
      }
      if (/^\/api\/v1\/workshops\/(101|102)$/.test(url.pathname) && request.method === "GET") {
        await send(200,{data:detail(url.pathname.split("/").at(-1))});return;
      }
      if (/^\/api\/v1\/workshops\/(101|102)\/registrations$/.test(url.pathname)) {
        state.registrations++;
        assert.ok(Object.entries(request.headers).find(([k])=>k.toLowerCase()==='idempotency-key'));
        const workshopId=url.pathname.split("/").at(-2);
        const waitlist=JSON.parse(request.postData).accept_waitlist;
        if(state.registrationMode==='hold') { heldRegistrations.push((fail=false)=>send(fail?409:201,fail?{error:{code:"WORKSHOP_FULL",message:"Late A error"}}:{data:registration(waitlist,workshopId)})); return; }
        await send(201,{data:registration(waitlist,workshopId)});return;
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
    const navigation = await call("Page.navigate", { url: base + path });
    assert.equal(navigation.errorText, undefined);
    for (let i = 0; i < 160 && !loaded.has(navigation.loaderId); i++)
      await new Promise(r => setTimeout(r, 50));
    assert.ok(loaded.has(navigation.loaderId), "new document load must finish");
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
  await call("Page.setLifecycleEventsEnabled", { enabled: true });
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
const p = await page();
const opened=[p];
try {
  await p.goto('/'); await p.evaluate('localStorage.clear()'); await p.goto('/');
  await p.until('document.body.innerText.includes("Combined integration fixture")');
  await p.goto('/workshops/101');
  await p.until('document.body.innerText.includes("Public details")');
  assert.equal(await p.evaluate("[...document.querySelectorAll('button')].find(b=>b.textContent==='Đăng ký tham gia').disabled"),true);
  assert.equal(state.registrations,0);
  await login(p); await p.until('document.body.innerText.includes("Actor A")');
  await p.goto('/workshops/101'); await p.until('document.body.innerText.includes("Public details")');
  await p.until(`[...document.querySelectorAll('button')].some(b=>b.textContent.trim()==='Đăng ký tham gia'&&!b.disabled)`);await p.click('Đăng ký tham gia');
  await p.until('document.body.innerText.includes("PRIVATE-A-TICKET")');
  // R25-06 SPA resource transitions, including a transport deliberately ignoring abort.
  await p.goto('/workshops/101'); await p.until('document.body.innerText.includes("Public details")');
  await p.evaluate(`window.__fetch=window.fetch;window.fetch=(url,opts)=>window.__fetch(url,String(url).includes('/registrations')?{...opts,signal:undefined}:opts)`);
  state.registrationMode='hold';
  await p.until(`[...document.querySelectorAll('button')].some(b=>b.textContent.trim()==='Đăng ký tham gia'&&!b.disabled)`);await p.click('Đăng ký tham gia');await p.until('document.body.innerText.includes("Đang xử lý")');
  await p.evaluate(`history.pushState({},'', '/workshops/102');dispatchEvent(new PopStateEvent('popstate'))`);
  await p.until('document.body.innerText.includes("Chi tiết #102")');
  state.registrationMode='ok';await p.until(`[...document.querySelectorAll('button')].some(b=>b.textContent.trim()==='Đăng ký tham gia'&&!b.disabled)`);await p.click('Đăng ký tham gia');
  await p.until('document.body.innerText.includes("PRIVATE-B-TICKET")');
  for(const send of heldRegistrations.splice(0)) await send();
  assert.equal(await p.evaluate('document.body.innerText.includes("PRIVATE-A-TICKET")'),false);
  await p.evaluate(`history.pushState({},'', '/workshops/101');dispatchEvent(new PopStateEvent('popstate'))`);
  await p.until('document.body.innerText.includes("Chi tiết #101")');
  state.registrationMode='hold';await p.until(`[...document.querySelectorAll('button')].some(b=>b.textContent.trim()==='Đăng ký tham gia'&&!b.disabled)`);await p.click('Đăng ký tham gia');await p.until('document.body.innerText.includes("Đang xử lý")');
  await p.evaluate(`history.pushState({},'', '/workshops/102');dispatchEvent(new PopStateEvent('popstate'))`);
  await p.until('document.body.innerText.includes("Chi tiết #102")');
  await p.until(`[...document.querySelectorAll('button')].some(b=>b.textContent.trim()==='Đăng ký tham gia'&&!b.disabled)`);await p.click('Đăng ký tham gia');await p.until('document.body.innerText.includes("Đang xử lý")');
  const late=heldRegistrations.shift();await late(true);
  assert.equal(await p.evaluate('document.body.innerText.includes("Late A error")'),false);
  assert.equal(await p.evaluate('document.body.innerText.includes("Đang xử lý")'),true);
  for(const send of heldRegistrations.splice(0))await send();
  await p.until('document.body.innerText.includes("PRIVATE-B-TICKET")');
  state.registrationMode='ok';
  await p.goto('/workshops/101');await p.until('document.body.innerText.includes("Public details")');
  await p.until(`[...document.querySelectorAll('button')].some(b=>b.textContent.trim()==='Đăng ký tham gia'&&!b.disabled)`);await p.click('Đăng ký tham gia');await p.until('document.body.innerText.includes("PRIVATE-A-TICKET")');
  // SDK account switch without navigation must remount private registration state.
  await p.evaluate(`import('/src/lib/supabase.ts').then(m=>m.supabase.auth.setSession(${JSON.stringify({access_token:token(actors.b),refresh_token:'fixture-only'})}))`);
  await p.until('document.body.innerText.includes("Actor B")');
  assert.equal(await p.evaluate('document.body.innerText.includes("PRIVATE-A-TICKET")'),false);
  state.registrationMode='hold';
  await p.until(`[...document.querySelectorAll('button')].some(b=>b.textContent.trim()==='Đăng ký tham gia'&&!b.disabled)`);await p.click('Đăng ký tham gia');
  await p.until('document.body.innerText.includes("Đang xử lý")');
  await p.evaluate(`import('/src/lib/supabase.ts').then(m=>m.supabase.auth.setSession(${JSON.stringify({access_token:token(actors.a),refresh_token:'fixture-only'})}))`);
  await p.until('document.body.innerText.includes("Actor A")');
  for(const send of heldRegistrations.splice(0)) {try{await send()}catch{ /* aborted request */ }}
  assert.equal(await p.evaluate('document.body.innerText.includes("PRIVATE-A-TICKET")'),false);
  state.registrationMode='ok';state.full=true;
  await p.goto('/workshops/101');await p.until(`[...document.querySelectorAll('button')].some(b=>b.textContent.trim()==='Đăng ký vào danh sách chờ'&&!b.disabled)`);
  const beforeConsent=state.registrations;
  await p.click('Đăng ký vào danh sách chờ');
  await p.until('document.body.innerText.includes("Đồng ý vào hàng chờ")');
  assert.equal(state.registrations,beforeConsent);
  await p.click('Đồng ý vào hàng chờ');
  await p.until('document.body.innerText.includes("Đã ghi nhận vào danh sách chờ")');
  state.profileRole='organizer';
  await p.goto('/workshops/101');await p.until('document.body.innerText.includes("Chỉ tài khoản sinh viên")');
  const beforeOrganizer=state.registrations;
  await p.click('Đăng ký vào danh sách chờ');
  assert.equal(state.registrations,beforeOrganizer);
  // Preserve explicit demo adapter behavior while feature activation is default-off.
  const mock=await page('http://127.0.0.1:5176');opened.push(mock);
  await mock.goto('/');await mock.until('document.body.innerText.includes("Workshop")');
  await mock.goto('/workshops/101');await mock.until('document.body.innerText.includes("Dữ liệu mẫu")');
  await mock.click('Đăng ký vào danh sách chờ');
  await mock.until('document.body.innerText.includes("Đồng ý vào hàng chờ")');
  await mock.click('Đồng ý vào hàng chờ');
  await mock.until('document.body.innerText.includes("Đã ghi nhận vào danh sách chờ")');
  await mock.goto('/workshops/102');await mock.until('document.body.innerText.includes("Đăng ký tham gia")');
  await mock.click('Đăng ký tham gia');await mock.until('document.body.innerText.includes("Đăng ký thành công")');
  assert.deepEqual(errors,[]);
  console.log(JSON.stringify({status:'PASS',scope:'PR21 + PR25 combined Chromium fixtures; NOT runtime',checks:['SPA A-B-A scope; stale success/error/finally with abort-ignoring transport','guest public catalog/detail','student confirmed booking','account switch clears private ticket','pending abort ignores stale result','waitlist explicit consent','organizer blocked','mock guest booking/waitlist remains explicit demo'],registrations:state.registrations}));
} finally {await Promise.allSettled(opened.map(p=>p.close()))}
