import pg from "pg";
/** Connection reuse is NOT a business rollback decision. EPIPE is not SQLSTATE. */
export function ordinaryServerError(error: unknown): boolean {
  if (!(error instanceof pg.DatabaseError) || error.severity !== "ERROR") return false;
  const code = error.code ?? "";
  return /^W10(?:0[1-9]|1[0-5])$/.test(code) ||
    /^(22|23|42)[0-9A-Z]{3}$/.test(code) || code === "57014";
}
/** Observe before submitting: ErrorResponse can precede delayed ReadyForQuery.
 * pg8.23 emits drain after updating its public transaction status. */
export function observeConnection(client: pg.PoolClient) {
  let ended = false, broken = false, drained = false;
  let changed: (() => void) | undefined;
  let endedResolve!: () => void;
  const terminated = new Promise<void>(resolve => { endedResolve = resolve; });
  const end = () => { ended = true; endedResolve(); changed?.(); };
  const error = () => { broken = true; changed?.(); };
  const drain = () => { drained = true; changed?.(); };
  client.once("end", end); client.on("error", error); client.once("drain", drain);
  return {
    async idleBefore(deadline: number) {
      if (!drained && !ended && !broken) await new Promise<void>(resolve => {
        const timer = setTimeout(finish, Math.max(0, deadline - Date.now()));
        function finish() { clearTimeout(timer); changed = undefined; resolve(); }
        changed = finish;
      });
      return drained && !ended && !broken && client.getTransactionStatus() === "I";
    },
    async retire() {
      // Exactly one pool-owned release; observe actual local end, not the void
      // return value of release(true). Listener was installed before query.
      client.release(true);
      if (!ended) await terminated;
    },
    dispose() {
      changed = undefined;
      client.off("end", end); client.off("error", error); client.off("drain", drain);
    },
  };
}
