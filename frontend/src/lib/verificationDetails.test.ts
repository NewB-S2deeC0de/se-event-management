import {expect,it} from 'vitest';
import {verificationDetails} from './verificationDetails';
it('R25-15 copying uses only actor/intent/time/known ID, never arbitrary form or token fields',()=>{
 const state={phase:'uncertain' as const,intent:'intent',startedAt:'time',workshopId:'123',message:'sensitive-form',observation:'secret-token'};
 expect(verificationDetails('actor',state)).toBe('Actor: actor\nIntent: intent\nTime: time\nWorkshop ID: 123');
});
