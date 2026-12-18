import {expect,it} from 'vitest';
import {selectPreviewRole} from './preview';
it('R25-13 preview only accepts explicit role with DEV, mock true and gate off',()=>{
 for(const role of ['student','organizer'] as const)expect(selectPreviewRole({dev:true,mock:'true',gate:'false',role})).toBe(role);
 for(const config of [
  {dev:false,mock:'true',gate:'false',role:'organizer'},
  {dev:true,mock:'false',gate:'false',role:'organizer'},
  {dev:true,mock:'true',gate:'true',role:'organizer'},
  {dev:true,mock:'true',gate:'garbage',role:'organizer'},
  {dev:true,mock:'true',role:'admin'}, {dev:true,mock:'true'},
 ])expect(selectPreviewRole(config)).toBe(null);
});
