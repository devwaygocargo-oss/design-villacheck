import {uiText} from "./uiLanguage";
import LanguageSwitcher,{usePublicLanguage} from "./publicLanguage";
import HomeLogoLink from "./HomeLogoLink";
import { useEffect, useRef, useState } from "react";
import { ApiError, authenticateAdmin, logout } from "./api";
import type { Page } from "./prototype";
import {adminLoginTarget} from "./navigation";
import {availableWorkspaces} from "./WorkspaceNavigation";

export default function AdminLogin({go,owner=false}:{go:(page:Page,item?:string)=>void;owner?:boolean}) {
  const [email,setEmail]=useState("");
  const [password,setPassword]=useState("");
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [challenge,setChallenge]=useState(""), [code,setCode]=useState("");
  const [chooseWorkspace,setChooseWorkspace]=useState(false);
  const codeInput=useRef<HTMLInputElement>(null), emailInput=useRef<HTMLInputElement>(null);
  useEffect(()=>{if(challenge)codeInput.current?.focus();},[challenge]);
  const {locale}=usePublicLanguage(), en=locale==="en";
  const title = owner ? (en?"Company owner sign-in":"เข้าสู่ระบบเจ้าของกิจการ VillaCheck") : (en?"Staff sign-in":"เข้าสู่ระบบทีมงาน");
  return <main className="login-screen"><div className="login-sheet">
    <HomeLogoLink className="login-brand" onNavigate={()=>go("home")}><strong>VillaCheck</strong></HomeLogoLink>
    <LanguageSwitcher/><h1 className="login-title">{chooseWorkspace?(en?"Choose a workspace":"เลือกพื้นที่ทำงาน"):challenge?(en?"Verify your sign-in":"ยืนยันการเข้าสู่ระบบ"):title}</h1>
    {chooseWorkspace ? <div className="login-email-form">
      <button className="login-submit" type="button" onClick={()=>go("admin-dashboard")}>{en?"Staff workspace":"พื้นที่ทีมงาน"}</button>
      <a className="outline-button" href="/owner?context=admin">{en?"Company owner workspace":"พื้นที่เจ้าของกิจการ"}</a>
    </div> : <>
    {!challenge && <p className="login-account-note">{owner
      ? en?"Sign in with your company staff account. The company owner workspace requires separate approval.":"ใช้บัญชีทีมงานของบริษัท พื้นที่เจ้าของกิจการต้องได้รับสิทธิ์แยกต่างหาก"
      : en?"Use the staff account assigned to you by VillaCheck.":"ใช้บัญชีทีมงานที่ VillaCheck มอบให้คุณ"}</p>}
    <form className="login-email-form" onSubmit={async event=>{
      event.preventDefault();if(busy)return;setBusy(true);setError("");
      try {
        const account=await authenticateAdmin(email,password,{...(owner?{context:"owner" as const}:{}),...(challenge?{challengeId:challenge,code}:{})});
        if("mfaRequired" in account){setCode("");setChallenge(account.challengeId);return;}
        setPassword("");setCode("");setChallenge("");
        if(account.role!=="admin"){await logout();setError("บัญชีนี้ไม่มีสิทธิ์ Admin");return;}
        if(owner){window.location.assign("/owner?context=admin");return;}
        const target=adminLoginTarget(window.location.search);
        if(target){go(target.page,target.item);return;}
        const membership=await availableWorkspaces().catch(()=>[]);
        if(membership.some(item=>item.id==="owner"))setChooseWorkspace(true);
        else go("admin-dashboard");
      }catch(e){
        if(challenge && e instanceof ApiError && [400,401,409,410].includes(e.status)){
          setCode("");codeInput.current?.focus();
          setError(en?"The code is incorrect or has expired. Try again or restart sign-in.":"รหัสไม่ถูกต้องหรือหมดอายุแล้ว ลองกรอกอีกครั้งหรือเริ่มเข้าสู่ระบบใหม่");
        }else setError(e instanceof Error?e.message:"เข้าสู่ระบบไม่สำเร็จ");
      }
      finally{setBusy(false);}
    }}>
      {challenge ? <>
        <p role="status" id="staff-code-help">{en?"Check your sign-in email for the six-digit verification code.":"ตรวจอีเมลที่ใช้เข้าสู่ระบบ แล้วกรอกรหัสยืนยัน 6 หลัก"}</p>
        <label className="login-field"><span>{en?"Verification code":"รหัสยืนยัน"}</span>
          <input ref={codeInput} required type="text" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6}
            aria-describedby="staff-code-help" value={code} onChange={event=>setCode(event.target.value.replace(/[^0-9]/g,""))}/></label>
      </> : <>
        <label className="login-field"><span>{en?"Email":"อีเมล"}</span><input ref={emailInput} required type="email" autoComplete="username" value={email} onChange={e=>setEmail(e.target.value)}/></label>
        <label className="login-field"><span>{uiText("รหัสผ่าน")}</span><input required type="password" autoComplete="current-password" value={password} onChange={e=>setPassword(e.target.value)}/></label>
      </>}
      {error&&<p role="alert" className="login-error">{uiText(error)}</p>}
      <button type="submit" disabled={busy} className="login-submit">{busy?uiText("กำลังเข้าสู่ระบบ…"):challenge?(en?"Verify and sign in":"ยืนยันและเข้าสู่ระบบ"):en?"Sign in":"เข้าสู่ระบบ"}</button>
      {challenge&&<button type="button" className="outline-button" disabled={busy} onClick={()=>{
        setChallenge("");setCode("");setPassword("");setError("");requestAnimationFrame(()=>emailInput.current?.focus());
      }}>{en?"Start again":"เริ่มเข้าสู่ระบบใหม่"}</button>}
    </form>
    <a href="/admin/password/request">{en?"Set or recover your password":"ตั้งหรือกู้รหัสผ่าน"}</a>
    <p><a href={owner?"/admin/login":"/owner/login"}>{owner?(en?"Staff sign-in":"เข้าสู่ระบบทีมงาน"):(en?"Company owner sign-in":"เข้าสู่ระบบเจ้าของกิจการ VillaCheck")}</a></p>
    </>}
  </div></main>;
}
