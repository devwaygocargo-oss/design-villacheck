import {publicLoginReturn} from "../server/public-login-return.mjs";
import PhoneVerification from "./PhoneVerification";
import {normalizeProfileOtpPhone} from "../server/phone-number.mjs";
import {usePublicLanguage} from "./publicLanguage";
import PasswordSignup from "./PasswordSignup";
import {uiText} from "./uiLanguage";
import AccountPrivacy from "./AccountPrivacy"
import AccountSecurity from "./AccountSecurity"
import OtpLogin from "./OtpLogin"
import SocialLogin from "./SocialLogin";
import HomeLogoLink from "./HomeLogoLink";
import { useEffect, useId, useState } from "react";
import { api, currentAccount, ApiError } from "./api";
import { PortalShell, type Page } from "./prototype";

export { SocialLogin };

export function UserRegistration({ go, reference }: { go: (page: Page, item?: string) => void; reference: string }) {
  const {locale}=usePublicLanguage(),en=locale==="en";
  const [method,setMethod]=useState<"password"|"otp">("password");
  const methodName=useId();
  const destination=publicLoginReturn(reference);
  const afterRegistration=()=>go(destination.page,destination.item);

  return <main className="auth-page registration-page">
    <div className="auth-card">
      <HomeLogoLink className="flow-brand" onNavigate={()=>go("home")}/>
      <button type="button" className="text-button" onClick={()=>go("login",reference)}>{en?"← Sign in":"← เข้าสู่ระบบ"}</button>
      <h1>{en?"Get started with VillaCheck":"เริ่มใช้งาน VillaCheck"}</h1>
      <fieldset className="registration-methods">
        <legend>{en?"Choose how to continue":"เลือกวิธีเข้าใช้งาน"}</legend>
        <label>
          <input type="radio" name={methodName} value="password" checked={method==="password"} onChange={()=>setMethod("password")}/>
          <span>{en?"Create an account":"สร้างบัญชีด้วยรหัสผ่าน"}</span>
        </label>
        <label>
          <input type="radio" name={methodName} value="otp" checked={method==="otp"} onChange={()=>setMethod("otp")}/>
          <span>{en?"Sign in with OTP":"เข้าใช้ด้วย OTP"}</span>
        </label>
      </fieldset>
      <div className="registration-panel" hidden={method!=="password"}>
        <PasswordSignup onAuthenticated={afterRegistration}/>
      </div>
      <div className="registration-panel" hidden={method!=="otp"}>
        <OtpLogin accountType="user" onAuthenticated={afterRegistration}/>
      </div>
      <SocialLogin accountType="user" reference={reference}/>
    </div>
  </main>;
}

export function UserProfile({go}:{go:(page:Page)=>void}) {
 const [phoneRevision,setPhoneRevision]=useState(0);
 const [profile,setProfile]=useState({name:"",email:"",phone:"",address:""}),[ready,setReady]=useState(false),[loading,setLoading]=useState(true),[busy,setBusy]=useState(false),[error,setError]=useState(""),[notice,setNotice]=useState("");
 useEffect(()=>{let active=true;void Promise.all([currentAccount(),api<{profile:typeof profile}>("/user/profile")]).then(([user,data])=>{if(user.role!=="user")throw Error("หน้านี้สำหรับสมาชิกผู้ใช้งาน");return data}).then(data=>{if(active){setProfile(data.profile);setReady(true)}}).catch(e=>{if(active)setError(e.message)}).finally(()=>{if(active)setLoading(false)});return()=>{active=false}},[]);
 return <PortalShell role="User" page="user-profile" go={go}><h1>{uiText("ข้อมูลบัญชี")}</h1>{error&&<p role="alert">{uiText(error)}</p>}{notice&&<p role="status">{uiText(notice)}</p>}{loading?<p role="status">{uiText("กำลังโหลดข้อมูล…")}</p>:!ready?<button className="primary-button" onClick={()=>go("login")}>{uiText("เข้าสู่ระบบ")}</button>:<form className="portal-form merchant-panel" onSubmit={async e=>{e.preventDefault();setBusy(true);setError("");setNotice("");try{await currentAccount();const phone=profile.phone.trim()?normalizeProfileOtpPhone(profile.phone):"";if(phone===null)throw Error("เบอร์โทรไม่ถูกต้อง เช่น 0812345678 หรือ +66812345678");const saved=await api<{profile:typeof profile}>("/user/profile",{name:profile.name,phone,address:profile.address});setProfile(saved.profile);setPhoneRevision(n=>n+1);setNotice("บันทึกข้อมูลบัญชีแล้ว")}catch(e){if(e instanceof ApiError&&e.status===401){setReady(false);setProfile({name:"",email:"",phone:"",address:""});setError("การเข้าสู่ระบบหมดอายุ กรุณาเข้าสู่ระบบอีกครั้ง")}else setError(e instanceof Error?e.message:"บันทึกไม่สำเร็จ")}finally{setBusy(false)}}}>
 <label>{uiText("ชื่อ-นามสกุล")}<input required maxLength={200} value={profile.name} onChange={e=>setProfile({...profile,name:e.target.value})}/></label><label>{uiText("อีเมล")}<input type="email" value={profile.email} readOnly/></label><label>{uiText("เบอร์โทร")}<input type="tel" maxLength={25} onBlur={()=>{const normalized=normalizeProfileOtpPhone(profile.phone);if(normalized)setProfile(v=>({...v,phone:normalized}));}} value={profile.phone} onChange={e=>setProfile({...profile,phone:e.target.value})}/></label><label>{uiText("ที่อยู่")}<textarea maxLength={1000} value={profile.address} onChange={e=>setProfile({...profile,address:e.target.value})}/></label><button className="primary-button" disabled={busy} type="submit">{busy?uiText("กำลังบันทึก…"):uiText("บันทึกข้อมูล")}</button></form>}{ready&&<PhoneVerification refreshVersion={phoneRevision} onVerified={async()=>{const data=await api<{profile:typeof profile}>("/user/profile");setProfile(data.profile);}}/>}{ready&&<section className="merchant-panel"><h2>{uiText("ยืนยันอีเมลสำหรับเข้าสู่ระบบ")}</h2><p>{uiText("ยืนยันช่องทางเพิ่มเติมด้วย OTP เพื่อเข้าสู่บัญชีเดิมได้ทั้งอีเมลและเบอร์โทร")}</p><OtpLogin accountType="user" purpose="link_identity" fixedChannel="email" onAuthenticated={async()=>{const data=await api<{profile:typeof profile}>("/user/profile");setProfile(data.profile);setNotice("ยืนยันช่องทางเข้าสู่ระบบแล้ว");}}/></section>}{ready&&<><SocialLogin linking accountType="user"/><AccountSecurity onSignedOut={()=>go("login")}/><AccountPrivacy/></>}</PortalShell>
}
