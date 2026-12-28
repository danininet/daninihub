import test from 'node:test';
import assert from 'node:assert/strict';
import {teamPolicy,createTeamAccess} from '../../src/academy/team-access.mjs';
const a='11111111-1111-4111-8111-111111111111',b='22222222-2222-4222-8222-222222222222',p='33333333-3333-4333-8333-333333333333',x='44444444-4444-4444-8444-444444444444';
const actor=userId=>({userId,authenticated:true});
test('Team requires explicitly approved seats; no guessed entitlement or roles',()=>{
 assert.equal(teamPolicy({}),null);assert.equal(teamPolicy({ACADEMY_TEAM_ACCESS_ENABLED:'true'}),null);
 assert.equal(teamPolicy({ACADEMY_TEAM_ACCESS_ENABLED:'true',ACADEMY_TEAM_APPROVED_SEATS:'1'}),null);
 assert.deepEqual(teamPolicy({ACADEMY_TEAM_ACCESS_ENABLED:'true',ACADEMY_TEAM_APPROVED_SEATS:'3'}),{seats:3});
});
test('only actual verified team owner and assigned members can read; viewer cannot write, revoked or unpaid access denied',async()=>{
 let paid=true,role='viewer';
 const pool={async execute(sql,args){
 if(sql.startsWith('SELECT owner_user_id FROM academy_projects'))return [[...(args[0]===p?[{owner_user_id:a}]:[])]];
 if(sql.startsWith('SELECT role FROM academy_team_members'))return [[...(args[0]===p&&args[1]===b&&role?[{role}]:[])]];
 throw Error('unexpected SQL');
 }};
 const s=createTeamAccess(pool,{seats:3,verifyOwner:async owner=>owner===a&&paid});
 assert.deepEqual(await s.resolve(actor(a),p,true),{ownerId:a,role:'owner'});
 assert.deepEqual(await s.resolve(actor(b),p),{ownerId:a,role:'viewer'});
 await assert.rejects(s.resolve(actor(b),p,true),/not_found/);
 await assert.rejects(s.resolve(actor(x),p),/not_found/);
 role='editor';assert.equal((await s.resolve(actor(b),p,true)).role,'editor');
 role=null;await assert.rejects(s.resolve(actor(b),p),/not_found/);
 paid=false;await assert.rejects(s.resolve(actor(a),p),/not_found/);
});
test('invitation is single-use, stores only hash, seats limited, revoked sharing cannot read or edit',async()=>{
 const users=new Set([a,b,x]),members=new Map(),invites=new Map();let paid=true;
 const pool={async getConnection(){return {...pool,async beginTransaction(){},async commit(){},async rollback(){},release(){}}},async execute(sql,args){
  if(sql.startsWith('SELECT owner_user_id FROM academy_projects'))return [args[0]===p?[{owner_user_id:a}]:[]];
  if(sql.startsWith('SELECT id FROM academy_users'))return [users.has(args[0])?[{id:args[0]}]:[]];
  if(sql.startsWith('SELECT status,valid_until'))return [[{status:paid?'active':'revoked',valid_until:Date.now()+10000}]];
  if(sql.startsWith('SELECT COUNT(DISTINCT'))return [[{n:members.size}]];
  if(sql.startsWith('SELECT COUNT(*)'))return [[{n:[...invites.values()].filter(r=>r.consumed_at==null).length}]];
  if(sql.startsWith('INSERT INTO academy_team_invites')){const [hash,project_id,owner_user_id,role,expires_at]=args;invites.set(hash,{project_id,owner_user_id,role,expires_at,consumed_at:null});return [{}]}
  if(sql.startsWith('SELECT owner_user_id FROM academy_team_invites')){const r=invites.get(args[0]);return [r?[{owner_user_id:r.owner_user_id}]:[]]}
  if(sql.startsWith('SELECT * FROM academy_team_invites'))return [invites.has(args[0])?[invites.get(args[0])]:[]];
  if(sql.startsWith('SELECT DISTINCT member_user_id'))return [[...members.keys()].map(member_user_id=>({member_user_id}))];
  if(sql.startsWith('INSERT INTO academy_team_members')){members.set(args[2],args[3]);return [{}]}
  if(sql.startsWith('UPDATE academy_team_invites')){invites.get(args[1]).consumed_at=args[0];return [{}]}
  if(sql.startsWith('SELECT role FROM academy_team_members'))return [members.has(args[1])?[{role:members.get(args[1])}]:[]];
  if(sql.startsWith('DELETE FROM academy_team_members')){members.delete(args[2]);return [{}]}
  if(sql.startsWith('SELECT id,title,language'))return [[{id:p,title:'Example'}]];
  if(sql.startsWith('SELECT step,content_json'))return [[]];
  throw Error('unexpected SQL '+sql);
 }};
 const s=createTeamAccess(pool,{seats:2,verifyOwner:async owner=>owner===a&&paid});
 await assert.rejects(s.invite(actor(b),p,'editor'),/not_found/);
 const invitation=await s.invite(actor(a),p,'viewer');
 assert.match(invitation.token,/^[a-f0-9]{64}$/);assert.equal(invites.has(invitation.token),false);
 await assert.rejects(s.invite(actor(a),p,'editor'),/team_seat_limit/);
 assert.equal((await s.accept(actor(b),invitation.token)).role,'viewer');
 await assert.rejects(s.accept(actor(x),invitation.token),/not_found/);
 assert.equal((await s.readShared(actor(b),p)).role,'viewer');
 await assert.rejects(s.saveSharedStep(actor(b),p,'niche',{a:'no'}),/not_found/);
 await s.revoke(actor(a),p,b);
 await assert.rejects(s.readShared(actor(b),p),/not_found/);
 paid=false;await assert.rejects(s.invite(actor(a),p,'editor'),/not_found/);
});
