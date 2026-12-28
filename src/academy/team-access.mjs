// Access to a shared existing Academy project. No authority from names or browser role strings.
import {createHash,randomBytes} from 'node:crypto';
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const ROLES=['viewer','editor'];
const denied=()=>{throw Object.assign(Error('not_found'),{status:404})};
const invalid=()=>{throw Object.assign(Error('invalid_input'),{status:400})};
const ownerId=a=>a?.authenticated===true&&UUID.test(a.userId||'')?a.userId:denied();
const key=v=>UUID.test(v||'')?v:invalid();
const tokenHash=v=>createHash('sha256').update(v).digest('hex');
export function teamPolicy(env){
 if(env.ACADEMY_TEAM_ACCESS_ENABLED!=='true')return null;
 const n=Number(env.ACADEMY_TEAM_APPROVED_SEATS);
 if(!Number.isSafeInteger(n)||n<2||n>100)return null; // no seat count is inferred
 return {seats:n};
}
async function tx(pool,fn){const c=await pool.getConnection();try{await c.beginTransaction();const value=await fn(c);await c.commit();return value;}catch(e){try{await c.rollback()}catch{}throw e;}finally{c.release();}}
async function projectOwner(c,project,lock=false){
 const [rows]=await c.execute('SELECT owner_user_id FROM academy_projects WHERE id=?'+(lock?' FOR UPDATE':''),[project]);return rows[0]?.owner_user_id;
}
async function lockOwner(c,owner){const [rows]=await c.execute('SELECT id FROM academy_users WHERE id=? FOR UPDATE',[owner]);if(rows.length!==1)denied();}
async function roleOf(c,project,actor){const [rows]=await c.execute('SELECT role FROM academy_team_members WHERE project_id=? AND member_user_id=?',[project,actor]);return ROLES.includes(rows[0]?.role)?rows[0].role:null;}
export function createTeamAccess(pool,{seats,verifyOwner}){
 if(!Number.isSafeInteger(seats)||seats<2||typeof verifyOwner!=='function')invalid();
 const entitled=async(c,owner)=>{const [rows]=await c.execute('SELECT status,valid_until FROM academy_memberships WHERE owner_user_id=? AND sku=? FOR UPDATE',[owner,'TEAM']);return ['active','trialing'].includes(rows[0]?.status)&&Number(rows[0]?.valid_until)>Date.now();};
 const verifiedProject=async(project)=>{const owner=await projectOwner(pool,project);if(!owner||!await verifyOwner(owner))denied();return owner;};
 const checkedOwner=async(c,project,actor,lock=false)=>{
  const owner=await projectOwner(c,project,lock);
  if(!owner||owner!==actor||!await entitled(c,owner))denied();return owner;
 };
 return {
  async resolve(actor,project,write=false){
   const user=ownerId(actor),p=key(project),owner=await projectOwner(pool,p);
   if(!owner||!await verifyOwner(owner))denied();
   if(owner===user)return {ownerId:owner,role:'owner'};
   const role=await roleOf(pool,p,user);
   if(!role||(write&&role!=='editor'))denied();return {ownerId:owner,role};
  },
  async shared(actor){
   const user=ownerId(actor),[rows]=await pool.execute('SELECT p.id,p.title,m.role,m.owner_user_id FROM academy_team_members m JOIN academy_projects p ON p.id=m.project_id AND p.owner_user_id=m.owner_user_id WHERE m.member_user_id=? ORDER BY p.updated_at DESC LIMIT 100',[user]);
   const out=[];for(const r of rows)if(ROLES.includes(r.role)&&await verifyOwner(r.owner_user_id))out.push({id:r.id,title:r.title,role:r.role});return out;
  },
  async readShared(actor,project){
   const user=ownerId(actor),p=key(project),verified=await verifiedProject(p);return tx(pool,async c=>{const owner=await projectOwner(c,p,true);if(owner!==verified||!await entitled(c,owner))denied();const role=owner===user?'owner':await roleOf(c,p,user);if(!role)denied();const [rows]=await c.execute('SELECT id,title,language,status,updated_at FROM academy_projects WHERE id=? AND owner_user_id=?',[p,owner]);const [steps]=await c.execute('SELECT step,content_json,updated_at FROM academy_project_steps WHERE project_id=?',[p]);return {project:rows[0],role,steps:steps.map(r=>({step:r.step,fields:JSON.parse(r.content_json),updatedAt:Number(r.updated_at)}))};});
  },
  async saveSharedStep(actor,project,step,fields){
   const user=ownerId(actor),p=key(project);
   if(!['niche','market','offer','online_presence','operations','validation'].includes(step)||!fields||Object.getPrototypeOf(fields)!==Object.prototype||Object.keys(fields).length<1||Object.keys(fields).length>12)invalid();
   const clean={};for(const [k,v] of Object.entries(fields)){if(!['a','b','c'].includes(k)||typeof v!=='string'||!v.trim()||v.length>1500||/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(v))invalid();clean[k]=v.trim();}
   const content=JSON.stringify(clean);if(Buffer.byteLength(content)>12000)invalid();
   const verified=await verifiedProject(p);return tx(pool,async c=>{const owner=await projectOwner(c,p,true);if(owner!==verified||!await entitled(c,owner))denied();const role=owner===user?'owner':await roleOf(c,p,user);if(!['owner','editor'].includes(role))denied();const now=Date.now();
    await c.execute('INSERT INTO academy_project_steps(project_id,step,content_json,updated_at) VALUES (?,?,?,?) ON DUPLICATE KEY UPDATE content_json=VALUES(content_json),updated_at=VALUES(updated_at)',[p,step,content,now]);
    await c.execute('UPDATE academy_projects SET updated_at=? WHERE id=? AND owner_user_id=?',[now,p,owner]);return {saved:true,step};});
  },
  async invite(actor,project,role){
   const user=ownerId(actor),p=key(project);if(!ROLES.includes(role))invalid();if(await verifiedProject(p)!==user)denied();
   return tx(pool,async c=>{await lockOwner(c,user);await checkedOwner(c,p,user,true);
    const [existing]=await c.execute('SELECT COUNT(DISTINCT member_user_id) AS n FROM academy_team_members WHERE owner_user_id=?',[user]);
    const [pending]=await c.execute('SELECT COUNT(*) AS n FROM academy_team_invites WHERE owner_user_id=? AND consumed_at IS NULL AND expires_at>?',[user,Date.now()]);
    if(1+Number(existing[0].n)+Number(pending[0].n)>=seats)throw Object.assign(Error('team_seat_limit'),{status:409});
    const token=randomBytes(32).toString('hex'),expiresAt=Date.now()+86400000;
    await c.execute('INSERT INTO academy_team_invites(token_hash,project_id,owner_user_id,role,expires_at) VALUES (?,?,?,?,?)',[tokenHash(token),p,user,role,expiresAt]);return {token,expiresAt,role};
   });
  },
  async accept(actor,token){
   const user=ownerId(actor);if(typeof token!=='string'||!/^[a-f0-9]{64}$/.test(token))invalid();
   const hash=tokenHash(token),[found]=await pool.execute('SELECT owner_user_id FROM academy_team_invites WHERE token_hash=?',[hash]);const owner=found[0]?.owner_user_id;if(!owner||owner===user||!await verifyOwner(owner))denied();
   return tx(pool,async c=>{
    await lockOwner(c,owner);
    const [rows]=await c.execute('SELECT * FROM academy_team_invites WHERE token_hash=? FOR UPDATE',[hash]);const r=rows[0];
    if(!r||r.consumed_at!=null||Number(r.expires_at)<=Date.now()||r.owner_user_id!==owner||!ROLES.includes(r.role)||await projectOwner(c,r.project_id,true)!==owner||!await entitled(c,owner))denied();
    const [members]=await c.execute('SELECT DISTINCT member_user_id FROM academy_team_members WHERE owner_user_id=?',[owner]);
    if(!members.some(x=>x.member_user_id===user)&&members.length+1>=seats)throw Object.assign(Error('team_seat_limit'),{status:409});
    await c.execute('INSERT INTO academy_team_members(project_id,owner_user_id,member_user_id,role) VALUES (?,?,?,?) ON DUPLICATE KEY UPDATE role=VALUES(role)',[r.project_id,owner,user,r.role]);
    await c.execute('UPDATE academy_team_invites SET consumed_at=? WHERE token_hash=?',[Date.now(),hash]);return {projectId:r.project_id,role:r.role};
   });
  },
  async revoke(actor,project,member){const user=ownerId(actor),p=key(project),m=key(member);return tx(pool,async c=>{await lockOwner(c,user);if(await projectOwner(c,p,true)!==user)denied();await c.execute('DELETE FROM academy_team_members WHERE project_id=? AND owner_user_id=? AND member_user_id=?',[p,user,m]);return {revoked:true};});},
  async list(actor,project){const user=ownerId(actor),p=key(project);if(await projectOwner(pool,p)!==user)denied();const [rows]=await pool.execute('SELECT member_user_id,role FROM academy_team_members WHERE project_id=? AND owner_user_id=? ORDER BY member_user_id',[p,user]);return rows.map(r=>({memberId:r.member_user_id,role:r.role}));}
 };
}
