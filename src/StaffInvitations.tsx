"use client";
import {useEffect,useState,type FormEvent} from "react";
import {api,currentAccount} from "./api";
import {useUiLanguage} from "./uiLanguage";

type Invite={id:string;email:string;state:"PENDING"|"EXPIRED"|"REVOKED"|"USED";expiresAt:string};
export function StaffInvitations(){
 const {locale}=useUiLanguage(),t=(th:string,en:string)=>locale==="en"?en:th;
 const [invites,setInvites]=useState<Invite[]>([]),[email,setEmail]=useState(""),[token,setToken]=useState("");
 const [busy,setBusy]=useState(false),[error,setError]=useState("");
 const load=()=>api<{invitations:Invite[]}>("/admin/staff-invitations").then(r=>setInvites(r.invitations));
 useEffect(()=>{void load().catch(()=>setError(t("โหลดคำเชิญไม่สำเร็จ","Could not load invitations")));},[locale]);
 async function change(data:object){
  if(busy)return;
  setBusy(true);setError("");setToken("");
  try{await currentAccount();const r=await api<{token?:string}>("/admin/staff-invitations",data);if(r.token){setToken(r.token);setEmail("");}await load();}
  catch(e){setError(e instanceof Error?e.message:t("ทำรายการไม่สำเร็จ","Request failed"));}
  finally{setBusy(false);}
 }
 const states={PENDING:t("รอตอบรับ","Pending"),USED:t("ใช้แล้ว","Accepted"),REVOKED:t("ยกเลิก","Cancelled"),EXPIRED:t("หมดอายุ","Expired")};
 return <section className="merchant-panel"><h2>{t("เชิญพนักงานตรวจเอกสาร","Invite a document reviewer")}</h2>
  <p>{t("รหัสผูกกับอีเมล ใช้ได้ครั้งเดียวภายใน 24 ชั่วโมง","The code is bound to the email address and can be used once within 24 hours.")}</p>
  <form className="portal-form" onSubmit={e=>{e.preventDefault();void change({action:"create",email});}}>
   <label>{t("อีเมลพนักงาน","Staff email")}<input type="email" required value={email} onChange={e=>setEmail(e.target.value)}/></label>
   <button className="primary-button" disabled={busy}>{t("สร้างรหัสเชิญ","Create invitation")}</button></form>
  {token&&<div role="status"><label>{t("คัดลอกรหัสนี้ส่งให้ผู้รับ","Copy this code for the recipient")}<input readOnly value={token} onFocus={e=>e.currentTarget.select()}/></label> <a href="/staff/invitation">{t("หน้ารับคำเชิญ","Accept invitation page")}</a></div>}
  {error&&<p role="alert">{error}</p>}
  <ul>{invites.map(inv=><li key={inv.id}>{inv.email} · {states[inv.state]} {inv.state==="PENDING"&&<button disabled={busy} onClick={()=>void change({action:"revoke",id:inv.id})}>{t("ยกเลิกคำเชิญ","Cancel invitation")}</button>}</li>)}</ul>
 </section>;
}

export function AcceptStaffInvite(){
 const {locale}=useUiLanguage(),t=(th:string,en:string)=>locale==="en"?en:th;
 const [code,setCode]=useState(""),[message,setMessage]=useState(""),[error,setError]=useState(""),[busy,setBusy]=useState(false);
 async function accept(e:FormEvent){e.preventDefault();if(busy)return;setBusy(true);setMessage("");setError("");
  try{await currentAccount();await api("/account/staff-invitations/accept",{token:code.trim()});setCode("");setMessage(t("รับคำเชิญแล้ว เข้าใช้งานผ่านหน้าพนักงาน","Invitation accepted. Sign in to the staff portal."));}
  catch(e){setError(e instanceof Error?e.message:t("ตรวจรหัสเชิญไม่สำเร็จ","Unable to verify invitation"));}
  finally{setBusy(false);}
 }
 return <main className="container merchant-panel"><h1>{t("รับคำเชิญพนักงาน","Accept staff invitation")}</h1>
  <p>{t("เข้าสู่ระบบบัญชีที่ยืนยันอีเมลตรงกับคำเชิญ แล้วกรอกรหัสที่ได้รับ","Sign in with the verified email on the invitation, then enter your code.")} <a href="/login">{t("เข้าสู่ระบบ","Sign in")}</a></p>
  <form className="portal-form" onSubmit={accept}><label>{t("รหัสเชิญ","Invitation code")}<input required value={code} maxLength={110} autoComplete="off" onChange={e=>setCode(e.target.value)}/></label><button disabled={busy||!code.trim()}>{t("รับคำเชิญ","Accept invitation")}</button></form>
  {error&&<p role="alert">{error}</p>}{message&&<p role="status">{message} <a href="/admin/login">{t("เข้าสู่ระบบพนักงาน","Staff sign in")}</a></p>}</main>;
}
