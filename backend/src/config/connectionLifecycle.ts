import pg from "pg";
/** Connection reuse is NOT a business rollback decision. EPIPE is not SQLSTATE. */
export function ordinaryServerError(error: unknown): boolean {
  if (!(error instanceof pg.DatabaseError) || error.severity !== "ERROR") return false;
  const code = error.code ?? "";
  return /^W10(?:0[1-9]|1[0-5])$/.test(code) ||
    /^(22|23|42)[0-9A-Z]{3}$/.test(code) || code === "57014";
}
const lifetimes = new WeakMap<pg.ClientBase, { ended: boolean; broken: boolean; terminated: Promise<void>; notify: Set<() => void> }>();
/** Install during onConnect, before role preflight/checkout can race socket end. */
export function trackConnection(client: pg.ClientBase) {
  let state = lifetimes.get(client);
  if (!state) {
    let resolve!: () => void;
    state = { ended: false, broken: false, terminated: new Promise<void>(done => { resolve = done; }), notify: new Set() };
    const lifetime = state;
    const fault = () => { lifetime.broken = true; for (const listener of lifetime.notify) listener(); };
    client.on('error', fault);
    client.once('end', () => { lifetime.ended = true; client.off('error', fault); resolve(); for (const listener of lifetime.notify) listener(); });
    lifetimes.set(client, lifetime);
  }
  return state;
}
/** Observe before submitting: ErrorResponse can precede delayed ReadyForQuery.
 * pg8.23 emits drain after updating its public transaction status. */
export function observeConnection(client: pg.PoolClient) {
  const lifetime = trackConnection(client);
  let broken = false, drained = false;
  let changed: (() => void) | undefined;
  const end = () => { changed?.(); };
  const error = () => { broken = true; changed?.(); };
  const drain = () => { drained = true; changed?.(); };
  lifetime.notify.add(end); client.on("error", error); client.once("drain", drain);
  return {
    async idleBefore(deadline: number) {
      if (!drained && !lifetime.ended && !lifetime.broken && !broken) await new Promise<void>(resolve => {
        const timer = setTimeout(finish, Math.max(0, deadline - Date.now()));
        function finish() { clearTimeout(timer); changed = undefined; resolve(); }
        changed = finish;
      });
      return drained && !lifetime.ended && !lifetime.broken && !broken && client.getTransactionStatus() === "I";
    },
    async retire() {
      // Exactly one pool-owned release; observe actual local end, not the void
      // return value of release(true). Listener was installed before query.
      client.release(true);
      if (!lifetime.ended) await lifetime.terminated;
    },
    dispose() {
      changed = undefined;
      lifetime.notify.delete(end); client.off("error", error); client.off("drain", drain);
    },
  };
}
