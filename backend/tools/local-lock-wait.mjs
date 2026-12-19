// Local fixture observer only: prove the exact writer is blocked by our transaction.
import assert from 'node:assert/strict';
export async function waitForBlocked(observer, writerPid, blockerPid) {
 const deadline=Date.now()+5000;
 do {
  await observer.query('SELECT pg_catalog.pg_stat_clear_snapshot()');
  const row=(await observer.query("SELECT wait_event_type='Lock' AND $2::int=ANY(pg_catalog.pg_blocking_pids(pid)) AS blocked FROM pg_catalog.pg_stat_activity WHERE pid=$1",[writerPid,blockerPid])).rows[0];
  if(row?.blocked)return;
  await new Promise(resolve=>setTimeout(resolve,10));
 }while(Date.now()<deadline);
 assert.fail(`Local writer ${writerPid} did not wait on expected blocker ${blockerPid}`);
}
