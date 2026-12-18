import type {Submission} from './createWorkshop';
/** Explicit minimal projection; never serialize form state, auth state or journal wholesale. */
export function verificationDetails(actor: string, state: Submission): string {
  return [`Actor: ${actor}`, `Intent: ${state.intent ?? 'unavailable'}`,
    `Time: ${state.startedAt ?? 'unavailable'}`, `Workshop ID: ${state.workshopId ?? 'unknown'}`].join('\n');
}
