import {createHash,createHmac,randomInt,randomUUID,timingSafeEqual} from 'node:crypto';
import {adminAccess} from './admin-access.mjs';
const fail=(status,message)=>{throw Object.assign(Error(message),{status});};
export const staffMfaRequired=config=>config.appEnvironment==='production'||config.staffMfaRequired===true;
const hmac=(secret,id,code)=>createHmac('sha256',secret).update(id+'\0'+code).digest('hex');
export async function verifyStaffFactor(db,user,input,config,transport) {
 const from=config.adminPasswordSetupFrom||config.smtpFrom||config.otpLoginProviderConfig?.smtpFrom;
 if(!transport?.sendMail||!from||typeof config.otpSecret!=='string'||config.otpSecret.length<32)fail(503,'ระบบยืนยันตัวตนพนักงานยังไม่พร้อม');
 const key='staff_mfa:'+user.id;
 const get=async()=>{const row=await db.prepare('SELECT value FROM system_settings WHERE key=?').get(key);return row&&JSON.parse(row.value);};
 const put=value=>db.prepare('INSERT INTO system_settings(key,value) VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value').run(key,JSON.stringify(value));
 const passwordVersion=createHash('sha256').update(user.password_hash).digest('hex');
 const access=await adminAccess(db,user);
 if(!access)fail(403,'ไม่มีสิทธิ์พนักงาน');
 const status=await db.prepare('SELECT value FROM system_settings WHERE key=?').get('account_status:'+user.id);
 if(status&&JSON.parse(status.value).status==='suspended')fail(403,'บัญชีถูกระงับ');
 const context=input.context==='owner'?'owner':'admin';
 const matches=c=>c?.email===user.email&&c.context===context&&c.expiresAt>Date.now()&&c.passwordVersion===passwordVersion&&c.access===access.fingerprint;
 if(input.challengeId!==undefined||input.code!==undefined){
  if(typeof input.challengeId!=='string'||typeof input.code!=='string'||!/^\d{6}$/.test(input.code))fail(401,'รหัสยืนยันไม่ถูกต้องหรือหมดอายุ');
  const ok=await db.transaction(async()=>{
   const c=await get();
   if(!matches(c)||c.id!==input.challengeId||c.attempts>=5)return false;
   const correct=timingSafeEqual(Buffer.from(c.hash,'hex'),Buffer.from(hmac(config.otpSecret,c.id,input.code),'hex'));
   if(correct)await db.prepare('DELETE FROM system_settings WHERE key=?').run(key);
   else await put({...c,attempts:c.attempts+1});
   return correct;
  });
  if(!ok)fail(401,'รหัสยืนยันไม่ถูกต้องหรือหมดอายุ');
  return null;
 }
 const code=String(randomInt(1000000)).padStart(6,'0');
 const challenge=await db.transaction(async()=>{
  const prior=await get();
  if(matches(prior)&&Date.now()<prior.createdAt+60000)return {id:prior.id,send:false};
  const id=randomUUID(),now=Date.now();
  await put({id,email:user.email,context,passwordVersion,access:access.fingerprint,hash:hmac(config.otpSecret,id,code),attempts:0,createdAt:now,expiresAt:now+300000});
  return {id,send:true};
 });
 if(challenge.send){
  try{
   const receipt=await transport.sendMail({from,to:user.email,subject:'VillaCheck · รหัสยืนยันพนักงาน',text:'รหัสยืนยัน '+code+' สำหรับเข้าสู่ระบบพนักงาน VillaCheck ใช้ได้ภายใน 5 นาที'});
   if(receipt?.rejected?.length||receipt?.accepted&&!receipt.accepted.some(to=>String(to).toLowerCase()===user.email.toLowerCase()))throw Error('rejected');
  }catch{
   await db.transaction(async()=>{if((await get())?.id===challenge.id)await db.prepare('DELETE FROM system_settings WHERE key=?').run(key);});
   fail(503,'ส่งรหัสยืนยันไม่สำเร็จ กรุณาลองใหม่');
  }
 }
 return {mfaRequired:true,challengeId:challenge.id};
}
