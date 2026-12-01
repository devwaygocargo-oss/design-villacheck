"use client";
import {useEffect,useState,type FormEvent} from 'react';
import {useUiLanguage} from "./uiLanguage";
import {api,currentAccount} from './api';
import {StaffInvitations} from "./StaffInvitations";
import Icon from "./Icon";

type Entry={id:string;email:string;name:string;primaryRole:string;admin:boolean;finance:boolean;owner:boolean};
export default function BusinessRoleManager(){
 const {locale}=useUiLanguage(),t=(th:string,en:string)=>locale==="en"?en:th;
 const [invitationsOpened,setInvitationsOpened]=useState(false);
 const [rolesOpened,setRolesOpened]=useState(false);
 return <>
  <details className="ops-disclosure" data-owner-disclosure="invitations" onToggle={event=>{
   if(event.currentTarget.open)setInvitationsOpened(true);
  }}>
   <summary><span>{t("รหัสเชิญทีมงาน","Staff invitation codes")}</span><Icon name="chevron-down" size={17}/></summary>
   {invitationsOpened&&<div className="ops-disclosure-body"><StaffInvitations/></div>}
  </details>
  <details className="ops-disclosure" data-owner-disclosure="roles" onToggle={event=>{
   if(event.currentTarget.open)setRolesOpened(true);
  }}>
   <summary><span>{t("จัดการสิทธิ์ผู้ดูแล","Administrator permissions")}</span><Icon name="chevron-down" size={17}/></summary>
   {rolesOpened&&<div className="ops-disclosure-body"><AdministratorPermissions/></div>}
  </details>
 </>;
}

function AdministratorPermissions(){
 const {locale}=useUiLanguage();const t=(th:string,en:string)=>locale==="en"?en:th;
 const [accounts,setAccounts]=useState<Entry[]>([]),[accountId,setAccountId]=useState(''),[capability,setCapability]=useState('ADMIN'),[action,setAction]=useState('grant'),[slot,setSlot]=useState('dew'),[reason,setReason]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState(''),[message,setMessage]=useState('');
 async function load(){await currentAccount();const r=await api<{accounts:Entry[]}>('/admin/access-roles');setAccounts(r.accounts);}
 useEffect(()=>{void load().catch(e=>setError(e.message));},[]);
 async function save(e:FormEvent){e.preventDefault();if(busy)return;setBusy(true);setError('');setMessage('');try{await api('/admin/access-roles',{accountId,capability,action,reason,...(capability==='BUSINESS_OWNER'&&action==='grant'?{slot}:{})});await load();setMessage(t("บันทึกสิทธิ์แล้ว ผู้รับสิทธิ์ต้องเข้าสู่ระบบใหม่ การเงินยังไม่ถูกเปิดใช้","Access saved. The account holder must sign in again. Payments remain disabled."));}catch(e){setError(e instanceof Error?e.message:'บันทึกไม่สำเร็จ');}finally{setBusy(false);}}
 return <section aria-label={t("จัดการสิทธิ์ผู้ดูแล","Administrator permissions")}><h2>{t("จัดการสิทธิ์ผู้ดูแล","Administrator permissions")}</h2><p>{t("ใช้บัญชีเดิมเท่านั้น การเพิ่มสิทธิ์ไม่เปลี่ยนบัญชีหลัก ไม่เปิดการเงิน และไม่ถอด Admin หลักผ่านหน้านี้","Use existing accounts. Access changes preserve primary identity, keep payments disabled and do not remove native Admin access here.")}</p>{error&&<p role="alert">{error}</p>}{message&&<p role="status">{message}</p>}
 <ul>{accounts.map(a=><li key={a.id}>{a.email} · {a.finance?t("มีสิทธิ์การเงิน","Finance access"):""} · Admin: {a.admin?t('มี','Yes'):t('ไม่มี','No')} · Owner: {a.owner?t('มี','Yes'):t('ไม่มี','No')}</li>)}</ul>
 <form className="portal-form" onSubmit={e=>void save(e)}><label>{t("บัญชีเดิม","Existing account")}<select aria-label={t("บัญชีเดิม","Existing account")} required disabled={busy} value={accountId} onChange={e=>setAccountId(e.target.value)}><option value="">{t("เลือกบัญชี","Select account")}</option>{accounts.map(a=><option key={a.id} value={a.id}>{a.email}</option>)}</select></label><label>{t("สิทธิ์","Capability")}<select aria-label={t("สิทธิ์","Capability")} disabled={busy} value={capability} onChange={e=>setCapability(e.target.value)}><option value="ADMIN">{t("พนักงานตรวจเอกสาร","Document staff")}</option><option value="FINANCE">{t("สิทธิ์การเงิน","Finance access")}</option><option value="BUSINESS_OWNER">Business Owner</option></select></label><label>{t("ดำเนินการ","Action")}<select aria-label={t("ดำเนินการ","Action")} disabled={busy} value={action} onChange={e=>setAction(e.target.value)}><option value="grant">{t("เพิ่มสิทธิ์","Grant access")}</option><option value="revoke">{t("ถอนสิทธิ์ที่เพิ่มแยก","Revoke additional access")}</option></select></label>{capability==='BUSINESS_OWNER'&&action==='grant'&&<label>{t("ช่องเจ้าของธุรกิจ","Business Owner slot")}<select aria-label={t("ช่องเจ้าของธุรกิจ","Business Owner slot")} value={slot} disabled={busy} onChange={e=>setSlot(e.target.value)}><option value="game">Game</option><option value="prin">Prin</option><option value="dew">Dew</option></select></label>}<label>{t("เหตุผล","Reason")}<textarea aria-label={t("เหตุผล","Reason")} required disabled={busy} maxLength={1000} value={reason} onChange={e=>setReason(e.target.value)}/></label><button disabled={busy||!accountId||!reason.trim()}>{t("ยืนยันการเปลี่ยนสิทธิ์","Confirm access change")}</button></form></section>;
}
