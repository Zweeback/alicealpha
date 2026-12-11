import {test} from 'node:test';
import assert from 'node:assert/strict';
import {twinSession} from '../server/twinSession.mjs';
const base=()=>({instructions:'original',tools:[{name:'example'}],audio:{output:{voice:'marin'}}});
test('original request remains unchanged',()=>assert.deepEqual(twinSession(base(),undefined,{}),base()));
test('roles are isolated and do not receive tools',()=>{const a=twinSession(base(),'sami',{}),b=twinSession(base(),'elisa',{});assert.match(a.instructions,/SAMI/);assert.match(b.instructions,/ELISA/);assert.notEqual(a.instructions,b.instructions);assert.deepEqual(a.tools,[]);assert.equal(a.tool_choice,'none');});
test('voices are separately configurable',()=>{assert.equal(twinSession(base(),'elisa',{ALICE_ELISA_VOICE:'cedar'}).audio.output.voice,'cedar');assert.equal(twinSession(base(),'sami',{ALICE_SAMI_VOICE:'marin'}).audio.output.voice,'marin');});
test('unknown role cannot override server settings',()=>assert.deepEqual(twinSession(base(),'unknown',{}),base()));