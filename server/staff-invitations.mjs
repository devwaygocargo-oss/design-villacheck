import {createHash, randomBytes, randomUUID, timingSafeEqual} from 'node:crypto';
import {audit} from './database.mjs';
import {assertWriteSession} from './write-session.mjs';
import {requireBusinessPermission} from './business-permissions.mjs';
import {adminAccess} from './admin-access.mjs';

const prefix='staff_invitation:';
const digest=secret=>createHash('sha256').update(secret).digest('hex');
const invalid=()=>{throw Object.assign(Error('รหัสเชิญไม่ถูกต้อง หมดอายุ หรือใช้แล้ว'),{status:400});};
const summary=({id,email,expiresAt,state})=>({id,email,expiresAt,state:state==='PENDING'&&Date.parse(expiresAt)<=Date.now()?'EXPIRED':state});
const put=(db,id,row)=>db.prepare('INSERT INTO system_settings(key,value) VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value')
 .run(prefix+id,JSON.stringify(row));

export async function staffInvitations(db,actor,method,input,config) {
 await requireBusinessPermission(db,actor,config,'roles.manage');
 if(method==='GET'){
  const createdAt=db.dialect==='postgres'?"value::jsonb->>'createdAt'":"json_extract(value,'$.createdAt')";
  const rows=await db.prepare(`SELECT value FROM system_settings WHERE key LIKE ? ESCAPE '!' ORDER BY ${createdAt} DESC, key LIMIT 100`).all('staff!_invitation:%');
  return {invitations:rows.map(row=>summary(JSON.parse(row.value)))};
 }
 if(method!=='POST')throw Object.assign(Error('POST required'),{status:405});
 return db.transaction(async()=>{
  await assertWriteSession(db,actor);
  await requireBusinessPermission(db,actor,config,'roles.manage');
  if(input.action==='revoke'){
   if(typeof input.id!=='string'||!/^[a-f0-9-]{36}$/.test(input.id))invalid();
   const row=await db.prepare('SELECT value FROM system_settings WHERE key=?').get(prefix+input.id);
   const invite=row&&JSON.parse(row.value);
   if(!invite||invite.state!=='PENDING')invalid();
   await put(db,invite.id,{...invite,state:'REVOKED',revokedBy:actor.id});
   await audit(db,actor,'staff.invite.revoked',invite.id);
   return {ok:true};
  }
  const email=typeof input.email==='string'?input.email.trim().toLowerCase():'';
  if(input.action!=='create'||email.length>254||!/^\S+@[^\s@]+\.[^\s@]+$/.test(email))invalid();
  // Reissuing invalidates older links for this mailbox, including concurrent requests.
  const mailboxKey='staff_invitation_mailbox:'+digest(email);
  const previous=await db.prepare('SELECT value FROM system_settings WHERE key=?').get(mailboxKey);
  if(previous){
   const priorRow=await db.prepare('SELECT value FROM system_settings WHERE key=?').get(prefix+previous.value);
   const prior=priorRow&&JSON.parse(priorRow.value);
   if(prior?.state==='PENDING')await put(db,prior.id,{...prior,state:'REVOKED',revokedBy:actor.id});
  }
  const id=randomUUID(), secret=randomBytes(32).toString('hex'), now=Date.now();
  const invite={id,email,digest:digest(secret),issuer:actor.id,state:'PENDING',createdAt:new Date(now).toISOString(),expiresAt:new Date(now+86400000).toISOString()};
  await put(db,id,invite);
  await db.prepare('INSERT INTO system_settings(key,value) VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value').run(mailboxKey,id);
  await audit(db,actor,'staff.invite.created',id);
  return {...summary(invite),token:id+'.'+secret};
 });
}

export async function acceptStaffInvitation(db,actor,token){
 if(typeof token!=='string'||!/^([a-f0-9-]{36})\.([a-f0-9]{64})$/.test(token))invalid();
 const [id,secret]=token.split('.');
 return db.transaction(async()=>{
  await assertWriteSession(db,actor);
  const row=await db.prepare('SELECT value FROM system_settings WHERE key=?').get(prefix+id);
  const invite=row&&JSON.parse(row.value);
  const user=await db.prepare('SELECT id,email,role FROM users WHERE id=?').get(actor.id);
  if(!user||user.role!=='user'||!invite||invite.state!=='PENDING'||invite.email!==user.email.toLowerCase()||
     !(Date.parse(invite.expiresAt)>Date.now())||!timingSafeEqual(Buffer.from(invite.digest,'hex'),Buffer.from(digest(secret),'hex')))invalid();
  const verified=await db.prepare('SELECT value FROM system_settings WHERE key=?').get('verified_email:'+user.id+':'+user.email);
  if(!verified)throw Object.assign(Error('กรุณายืนยันอีเมลของบัญชีนี้ก่อนรับคำเชิญ'),{status:403});
  if(!await adminAccess(db,user)){
   const grant={version:1,userId:user.id,email:user.email,role:'admin',state:'ACTIVE',authorizationSha256:digest(id),grantedBy:invite.issuer,grantedAt:new Date().toISOString()};
   await db.prepare('INSERT INTO system_settings(key,value) VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value')
    .run('admin_access:'+user.id,JSON.stringify(grant));
  }
  await put(db,id,{...invite,state:'USED',acceptedBy:user.id});
  await audit(db,actor,'staff.invite.accepted',id);
  return {ok:true,requiresFreshSession:true};
 });
}
