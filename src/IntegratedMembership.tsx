"use client";
import {useEffect,useState} from "react";
import {api,currentAccount,logoutWorkspace,ApiError} from "./api";
import Phase2Workspace from "./Phase2Workspace";
import BusinessRoleManager from './BusinessRoleManager';
import RouteFeedback from "./RouteFeedback";
import Icon from "./Icon";
import type {WorkspaceEntry} from "./WorkspaceNavigation";
import type {Page} from "./prototype";
import {useUiLanguage} from "./uiLanguage";

type Role="user"|"merchant"|"admin";
type MembershipStatus="loading"|"ready"|"sign-in"|"denied"|"error";
type Escalation={id:string;kind:string;status:string;revision:number};
type OwnerAccess={status:"ready";escalations:Escalation[]}|{status:"denied"}|{status:"error"};
type OwnerSession={portal:"admin"|"user";dashboard:string;staff?:string};

export default function IntegratedMembership({role}:{role:Role}){
 const {locale}=useUiLanguage(),t=(th:string,en:string)=>locale==="en"?en:th;
 const [access,setAccess]=useState<{role:Role;status:MembershipStatus}>({role,status:"loading"});
 const [attempt,setAttempt]=useState(0);
 const status=access.role===role?access.status:"loading";
 useEffect(()=>{
  let active=true;
  const settle=(status:MembershipStatus)=>{if(active)setAccess({role,status});};
  void api<{workspaces:WorkspaceEntry[]}>("/phase2/workspaces")
   .then(r=>settle(r.workspaces.some(w=>w.id===role)?"ready":"denied"))
   .catch(error=>settle(error instanceof ApiError&&error.status===401?"sign-in":
    error instanceof ApiError&&error.status===403?"denied":"error"));
  return()=>{active=false;};
 },[role,attempt]);
 if(status==="loading")return <RouteFeedback variant="private"/>;
 if(status==="error")return <RouteFeedback variant="private" state="error" onRetry={()=>{
  setAccess({role,status:"loading"});setAttempt(value=>value+1);
 }}/>;
 if(status!=="ready")return <section>
  <h1>{status==="sign-in"?t("เข้าสู่ระบบเพื่อดูสิทธิ์สมาชิก","Sign in to view membership"):t("ไม่มีสิทธิ์เข้าพื้นที่นี้","Access denied")}</h1>
  <p>{t("ใช้บัญชีเดิมที่ได้รับสิทธิ์และยืนยันตัวตนแล้ว","Use an existing account with verified access.")}</p>
  <a href={role==="admin"?"/admin/login":"/login"}>{t("เข้าสู่ระบบ","Sign in")}</a>
 </section>;
 return <Phase2Workspace key={role} embedded workspaceRole={role}/>;
}

export function MembershipDashboardCard({role,go}:{role:Role;go:(p:Page)=>void}){
 const {locale}=useUiLanguage(),t=(th:string,en:string)=>locale==="en"?en:th;
 const [availableRole,setAvailableRole]=useState<Role|null>(null);
 useEffect(()=>{
  let active=true;
  void currentAccount().then(()=>api<{workspaces:WorkspaceEntry[]}>("/phase2/workspaces")).then(r=>{
   if(active)setAvailableRole(r.workspaces.some(w=>w.id===role)?role:null);
  }).catch(()=>{if(active)setAvailableRole(null);});
  return()=>{active=false;};
 },[role]);
 if(availableRole!==role)return null;
 return <section className="membership-dashboard-card ops-registry-summary">
  <div>
   <h2>{t("แพ็กเกจและสิทธิ์สมาชิก","Membership")}</h2>
   <p>{t("ดูแพ็กเกจ สิทธิ์ทดลองใช้ และวันหมดอายุของบัญชีนี้","View plans, trial access and expiry dates for this account.")}</p>
  </div>
  <button type="button" className="ops-text-button" onClick={()=>go(role==="admin"?"admin-membership":role==="merchant"?"owner-membership":"user-membership")}>
   {t("ดูแพ็กเกจและสิทธิ์","View membership")}<Icon name="chevron-right" size={16}/>
  </button>
 </section>;
}

export function OwnerWorkspace(){
 const {locale}=useUiLanguage(), en=locale==="en", t=(th:string,english:string)=>en?english:th;
 const [permissions,setPermissions]=useState<string[]>([]),[canBindOwner,setCanBindOwner]=useState(false);
 const [access,setAccess]=useState<OwnerAccess|null>(null);
 const [session,setSession]=useState<OwnerSession|null>(null);
 const [attempt,setAttempt]=useState(0);
 const [busy,setBusy]=useState(false),[error,setError]=useState("");
 useEffect(()=>{
  let active=true,revision=0;
  const refresh=()=>{const request=++revision;setPermissions([]);
   void currentAccount().then(account=>{if(active&&request===revision)setPermissions(account.businessPermissions||[]);}).catch(()=>{});
  };
  refresh();window.addEventListener("auth-session-changed",refresh);window.addEventListener("focus",refresh);
  return()=>{active=false;window.removeEventListener("auth-session-changed",refresh);window.removeEventListener("focus",refresh);};
 },[]);
 useEffect(()=>{
  let active=true;
  void (async()=>{
   let result:OwnerAccess;
   try {
    const data=await api<{workspace:string;escalations:Escalation[]}>("/phase2/owner-workspace");
    result={status:"ready",escalations:data.escalations??[]};
   }catch(error){
    if(!active)return;
    if(error instanceof ApiError&&error.status===401){window.location.replace("/owner/login");return;}
    if(!(error instanceof ApiError)||error.status!==403){setAccess({status:"error"});return;}
    result={status:"denied"};
    try {
     const catalog=await api<{canBindOwner?:boolean}>("/phase2/catalog");
     if(active)setCanBindOwner(catalog.canBindOwner===true);
    }catch{/* A failed capability check never enables access. */}
   }
   try {
    const workspace=await api<{sessionPortal:"admin"|"user";workspaces:WorkspaceEntry[]}>("/phase2/workspaces");
    if(!active)return;
    const staff=workspace.workspaces.find(w=>w.id==="admin")?.href;
    setSession({
     portal:workspace.sessionPortal==="admin"?"admin":"user",
     dashboard:staff||workspace.workspaces.find(w=>w.id==="merchant")?.href||"/dashboard",
     staff,
    });
    setAccess(result);
   }catch(error){
    if(!active)return;
    if(error instanceof ApiError&&error.status===401){window.location.replace("/owner/login");return;}
    setAccess(result.status==="denied"?result:{status:"error"});
   }
  })();
  return()=>{active=false;};
 },[attempt]);
 function retryAccess(){
  setAccess(null);setSession(null);setCanBindOwner(false);setError("");setAttempt(value=>value+1);
 }
 async function confirmOwner(){if(busy||!canBindOwner)return;setBusy(true);setError("");try{await currentAccount();await api("/phase2/owner-session",{});window.location.reload();}catch(e){setError(e instanceof ApiError&&e.status===401?"session":e instanceof ApiError&&e.status===403?"denied":"confirm");setBusy(false);}}
 async function signOut(){if(busy||!session)return;const {portal}=session;setBusy(true);setError("");try{await logoutWorkspace(portal);window.location.replace(portal==="admin"?"/admin/login":"/login");}catch(e){if(e instanceof ApiError&&e.status===401)window.location.replace(portal==="admin"?"/admin/login":"/login");else{setError("logout");setBusy(false);}}}
 const back=t("กลับหน้าบัญชี","Back to dashboard");
 if(!access)return <RouteFeedback variant="private" title={t("กำลังตรวจสอบสิทธิ์…","Checking access…")}/>;
 if(access.status==="error")return <section className="ops-owner">
  <h1>{t("เปิดพื้นที่เจ้าของกิจการไม่ได้","Owner workspace unavailable")}</h1>
  <RouteFeedback variant="private" state="error" description={t("ยืนยันสิทธิ์ไม่ได้ในขณะนี้","We could not verify access.")} onRetry={retryAccess}/>
  <a className="ops-text-button" href="/dashboard">{back}</a>
 </section>;
 const actions=<div className="button-row owner-access-actions">
  <button type="button" className="ops-text-button" disabled={busy||!session} onClick={()=>void signOut()}>{t("เปลี่ยนบัญชี","Switch account")}</button>
  <button type="button" className="ops-text-button" disabled={busy||!session} onClick={()=>void signOut()}>{t("ออกจากระบบ","Sign out")}</button>
  {session?<a className="ops-text-button" href={session.dashboard}>{back}</a>:<button type="button" className="ops-text-button" disabled={busy} onClick={retryAccess}>{t("โหลดข้อมูลบัญชีอีกครั้ง","Retry loading account information")}</button>}
  {error&&<p role="alert">{error==="session"?t("กรุณาเข้าสู่ระบบอีกครั้ง","Please sign in again."):error==="denied"?t("บัญชีนี้ยังไม่ได้รับสิทธิ์เจ้าของกิจการ","Your account has not been granted owner access."):error==="confirm"?t("ยืนยันสิทธิ์ไม่สำเร็จ กรุณาลองใหม่","We could not confirm your access. Please retry."):t("ออกจากระบบไม่สำเร็จ กรุณาลองใหม่","We could not sign you out. Please retry.")}</p>}
 </div>;
 if(access.status==="denied")return <section className="ops-owner">
  <h1>{t("ยังเข้าใช้พื้นที่เจ้าของกิจการไม่ได้","Company owner access required")}</h1>
  <p>{t("พื้นที่นี้ต้องใช้บัญชีที่ได้รับสิทธิ์เจ้าของกิจการและยืนยันสิทธิ์สำหรับการเข้าสู่ระบบครั้งนี้","This workspace requires company owner access confirmed for this session.")}</p>
  {canBindOwner&&<button type="button" className="primary-button" disabled={busy} onClick={()=>void confirmOwner()}>{t("ยืนยันสิทธิ์เจ้าของกิจการ","Confirm owner access")}</button>}
  {actions}
 </section>;
 const kinds:Record<string,string>={POLICY_CHANGE:t("เปลี่ยนนโยบาย","Policy change"),TRIAL_EXCEPTION:t("ข้อยกเว้นการทดลองใช้","Trial exception"),PROMOTION_EXCEPTION:t("ข้อยกเว้นโปรโมชัน","Promotion exception")};
 const statuses:Record<string,string>={pending:t("รอพิจารณา","Pending"),approved:t("อนุมัติแล้ว","Approved"),changes:t("ขอแก้ไข","Changes requested"),rejected:t("ปฏิเสธ","Rejected")};
 const staff=session?.staff?.split("#",1)[0];
 const shortcuts=[
  ["villas.manage","admin-property-trust",t("ผลตรวจก่อนโอน","Pre-payment checks")],
  ["bank.manage","admin-receiving-bank",t("บัญชีรับเงินของบริษัท","Company receiving account")],
  ["packages.configure","admin-packages",t("ราคาแพ็กเกจ","Package pricing")],
  ["system.configure","admin-settings",t("ตั้งค่าระบบ","System settings")],
 ].filter(([permission])=>permissions.includes(permission));
 return <section className="ops-owner">
  <header className="portal-head"><div><h1>{t("พื้นที่เจ้าของกิจการ VillaCheck","Company owner workspace")}</h1>
    <p>{t("ติดตามเรื่องที่ทีมงานส่งมา และจัดการการเข้าถึงของทีม","Track requests from staff and manage team access.")}</p></div></header>
  <section className="ops-owner-panel" aria-labelledby="owner-escalations-title">
   <div className="ops-section-title"><span className="ops-section-symbol"><Icon name="files" size={20}/></span><h2 id="owner-escalations-title">{t("รายการส่งต่อ","Escalations")}</h2>
     <span className="ops-count">{access.escalations.length}</span></div>
   {access.escalations.length?<ul className="ops-owner-escalations">
    {[...access.escalations].sort((a,b)=>Number(b.status==="pending")-Number(a.status==="pending")).map(entry=><li key={entry.id}>
     <span>{kinds[entry.kind]||entry.kind}</span><span className="ops-case-status" data-state={entry.status}>{statuses[entry.status]||entry.status}</span>
    </li>)}
   </ul>:<p>{t("ยังไม่มีรายการส่งต่อ","No escalations")}</p>}
  </section>
  {permissions.includes("roles.manage")&&<BusinessRoleManager/>}
  {staff&&shortcuts.length>0&&<nav className="ops-owner-shortcuts" aria-label={t("ทางลัดงานทีมงาน","Staff shortcuts")}>
   {shortcuts.map(([,page,label])=><a key={page} className="ops-text-button" href={staff+"#page="+page}>{label}</a>)}
  </nav>}
  {actions}
 </section>;
}
