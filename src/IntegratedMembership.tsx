"use client";
import {useEffect,useState} from "react";
import {api,currentAccount,logoutWorkspace,ApiError} from "./api";
import Phase2Workspace from "./Phase2Workspace";
import BusinessRoleManager from './BusinessRoleManager';
import type {WorkspaceEntry} from "./WorkspaceNavigation";
import type {Page} from "./prototype";
import {useUiLanguage} from "./uiLanguage";
type Role="user"|"merchant"|"admin";
export default function IntegratedMembership({role}:{role:Role}){
 const [state,setState]=useState("loading");
 useEffect(()=>{let active=true;void api<{workspaces:WorkspaceEntry[]}>("/phase2/workspaces").then(r=>{if(active)setState(r.workspaces.some(w=>w.id===role)?"ready":"denied")}).catch(()=>{if(active)setState("denied")});return()=>{active=false}},[role]);
 if(state==="loading")return <p role="status">กำลังตรวจสอบสิทธิ์ / Checking access…</p>;
 if(state!=="ready")return <section><h1>ไม่มีสิทธิ์เข้าพื้นที่นี้ / Access denied</h1><p>ใช้บัญชีเดิมที่ได้รับสิทธิ์และยืนยันตัวตนแล้ว</p><a href={role==="admin"?"/admin/login":"/login"}>เข้าสู่ระบบ / Sign in</a></section>;
 return <Phase2Workspace key={role} embedded workspaceRole={role}/>;
}
export function MembershipDashboardCard({role,go}:{role:Role;go:(p:Page)=>void}){
 const [visible,setVisible]=useState(false);
 useEffect(()=>{let active=true;void currentAccount().then(()=>api<{workspaces:WorkspaceEntry[]}>("/phase2/workspaces")).then(r=>{if(active)setVisible(r.workspaces.some(w=>w.id===role))}).catch(()=>{});return()=>{active=false}},[role]);
 if(!visible)return null;
 return <section className="merchant-panel membership-dashboard-card"><h2>แพ็กเกจและสิทธิ์สมาชิก / Membership</h2><p>ดูแพ็กเกจ สิทธิ์ Trial และวันหมดอายุในบัญชีเดิม ยังไม่เปิดรับชำระเงิน</p><button className="primary-button" onClick={()=>go(role==="admin"?"admin-membership":role==="merchant"?"owner-membership":"user-membership")}>ดูแพ็กเกจและสิทธิ์ / View membership</button></section>;
}
export function OwnerWorkspace(){
 const {locale}=useUiLanguage(), en=locale==="en", t=(th:string,english:string)=>en?english:th;
 const [permissions,setPermissions]=useState<string[]>([]),[canBindOwner,setCanBindOwner]=useState(false);
 useEffect(()=>{
  let active=true,revision=0;
  const refresh=()=>{const request=++revision;setPermissions([]);
   void currentAccount().then(account=>{if(active&&request===revision)setPermissions(account.businessPermissions||[]);}).catch(()=>{});
  };
  refresh();window.addEventListener("auth-session-changed",refresh);window.addEventListener("focus",refresh);
  return()=>{active=false;window.removeEventListener("auth-session-changed",refresh);window.removeEventListener("focus",refresh);};
 },[]);
 const [state,setState]=useState<{workspace?:string;escalations?:{id:string;kind:string;status:string;revision:number}[];denied?:boolean;failed?:boolean}|null>(null);
 const [portal,setPortal]=useState<"admin"|"user">("user"),[dashboard,setDashboard]=useState("/dashboard"),[busy,setBusy]=useState(false),[actionsReady,setActionsReady]=useState(false),[error,setError]=useState("");
 useEffect(()=>{let active=true;void (async()=>{
  try{const data=await api<{workspace:string;escalations:{id:string;kind:string;status:string;revision:number}[]}>("/phase2/owner-workspace");if(active)setState(data);}
  catch(e){if(!active)return;if(e instanceof ApiError&&e.status===401){window.location.replace("/owner/login");return;}if(!(e instanceof ApiError)||e.status!==403){setState({failed:true});return;}setState({denied:true});try{const c=await api<{canBindOwner?:boolean}>("/phase2/catalog");if(active)setCanBindOwner(c.canBindOwner===true);}catch{/* A failed capability check never enables access. */}}
  try{const access=await api<{sessionPortal:"admin"|"user";workspaces:WorkspaceEntry[]}>("/phase2/workspaces");if(active){setActionsReady(true);setPortal(access.sessionPortal==="admin"?"admin":"user");setDashboard(access.workspaces.find(w=>w.id==="admin")?.href||access.workspaces.find(w=>w.id==="merchant")?.href||"/dashboard");}}catch{/* Owner information remains withheld; no permission is inferred. */}
 })();return()=>{active=false}},[]);
 async function confirmOwner(){if(busy||!canBindOwner)return;setBusy(true);setError("");try{await currentAccount();await api("/phase2/owner-session",{});window.location.reload();}catch(e){setError(e instanceof ApiError&&e.status===401?"session":e instanceof ApiError&&e.status===403?"denied":"confirm");setBusy(false);}}
 async function signOut(){if(busy||!actionsReady)return;setBusy(true);setError("");try{await logoutWorkspace(portal);window.location.replace(portal==="admin"?"/admin/login":"/login");}catch(e){if(e instanceof ApiError&&e.status===401)window.location.replace(portal==="admin"?"/admin/login":"/login");else{setError("logout");setBusy(false);}}}
 const back=t("กลับหน้าบัญชี","Back to dashboard");
 if(!state)return <p role="status">{t("กำลังตรวจสอบสิทธิ์…","Checking access…")}</p>;
 if(state.failed)return <section><h1>{t("เปิดพื้นที่เจ้าของกิจการไม่ได้","Owner workspace unavailable")}</h1><p role="alert">{t("ยืนยันสิทธิ์ไม่ได้ในขณะนี้ กรุณาลองใหม่","We could not verify access. Please try again.")}</p><button onClick={()=>window.location.reload()}>{t("ลองใหม่","Retry")}</button><a href="/dashboard">{back}</a></section>;
 const actions=<div className="button-row owner-access-actions">
  <button disabled={busy||!actionsReady} onClick={()=>void signOut()}>{t("เปลี่ยนบัญชี","Switch account")}</button>
  <button disabled={busy||!actionsReady} onClick={()=>void signOut()}>{t("ออกจากระบบ","Sign out")}</button>
  {actionsReady?<a href={dashboard}>{back}</a>:<span role="status">{t("กำลังตรวจสอบบัญชี…","Checking your session…")}</span>}
  {error&&<p role="alert">{error==="session"?t("กรุณาเข้าสู่ระบบอีกครั้ง","Please sign in again."):error==="denied"?t("บัญชีนี้ยังไม่ได้รับสิทธิ์เจ้าของกิจการ","Your account has not been granted owner access."):error==="confirm"?t("ยืนยันสิทธิ์ไม่สำเร็จ กรุณาลองใหม่","We could not confirm your access. Please retry."):t("ออกจากระบบไม่สำเร็จ กรุณาลองใหม่","We could not sign you out. Please retry.")}</p>}
 </div>;
 if(state.denied)return <section><h1>{t("ยังเข้าใช้พื้นที่เจ้าของกิจการไม่ได้","Company owner access required")}</h1><p>{t("พื้นที่นี้ต้องใช้บัญชีที่ได้รับสิทธิ์เจ้าของกิจการและยืนยันสิทธิ์สำหรับการเข้าสู่ระบบครั้งนี้","This workspace requires company owner access confirmed for this session.")}</p>{canBindOwner&&<button disabled={busy} onClick={()=>void confirmOwner()}>{t("ยืนยันสิทธิ์เจ้าของกิจการ","Confirm owner access")}</button>}{actions}</section>;
 const kinds:Record<string,string>={POLICY_CHANGE:t("เปลี่ยนนโยบาย","Policy change"),TRIAL_EXCEPTION:t("ข้อยกเว้นการทดลองใช้","Trial exception"),PROMOTION_EXCEPTION:t("ข้อยกเว้นโปรโมชัน","Promotion exception")};
 const statuses:Record<string,string>={pending:t("รอพิจารณา","Pending"),approved:t("อนุมัติแล้ว","Approved"),changes:t("ขอแก้ไข","Changes requested"),rejected:t("ปฏิเสธ","Rejected")};
 return <section><h1>{t("พื้นที่เจ้าของกิจการ VillaCheck","Company owner workspace")}</h1>
  <p>{t("ตรวจเรื่องที่ทีมงานส่งต่อและจัดการงานตามสิทธิ์ของบัญชีนี้","Review requests from staff and manage the areas available to your account.")}</p>{actions}
  <p><a href="/admin">{t("งานดูแลระบบ","Staff operations")}</a>
   {permissions.includes("payments.review")&&<>{" · "}<a href="/admin#page=admin-receiving-bank">{t("บัญชีรับเงิน","Receiving bank account")}</a>{" · "}<a href="/admin#page=admin-packages">{t("ราคาแพ็กเกจ","Package pricing")}</a></>}
   {" · "}<a href="/admin#page=admin-settings">{t("ตั้งค่าระบบ","System settings")}</a></p>
  {permissions.includes("roles.manage")&&<BusinessRoleManager/>}
  <h2>{t("รายการส่งต่อ","Escalations")}</h2>{state.escalations?.length?state.escalations.map(e=><article key={e.id}><p>{kinds[e.kind]||e.kind} — {statuses[e.status]||e.status}</p></article>):<p>{t("ยังไม่มีรายการส่งต่อ","No escalations")}</p>}
 </section>;
}
