import useOAuthNavigation from "./useOAuthNavigation";
import {uiText,useUiLanguage} from "./uiLanguage";
import {useEffect,useState} from "react";
import {api,currentAccount} from "./api";
import {packageIntentKey} from "./packagePlans";
import AuthProviderIcon,{type AuthProvider,providerNames} from "./AuthProviderIcon";
import {oauthErrors} from "./authMessages";
import {publicLoginHash} from "../server/public-login-return.mjs";

const providerOrder:AuthProvider[]=["facebook","google","line"];
const verificationProviders=["google","line"] as const;
type ProviderConfig={oauth?:Partial<Record<AuthProvider,boolean>>;oauthExistingAccountsOnly?:boolean;oauthPublicUserRegistration?:boolean;oauthPublicMerchantRegistration?:boolean};

export default function SocialLogin({reference="",variant="default",accountType="user",linking=false}:{reference?:string;variant?:"default"|"stacked";accountType?:"user"|"merchant";linking?:boolean}) {
 const {locale}=useUiLanguage(),en=locale==="en";
 const [providers,setProviders]=useState({google:false,facebook:false,line:false}),[configError,setConfigError]=useState("");
 const [publicRegistration,setPublicRegistration]=useState(false),[publicMerchantRegistration,setPublicMerchantRegistration]=useState(false);
 const [existingOnly,setExistingOnly]=useState(false),[linkedProviders,setLinkedProviders]=useState<string[]|null>(null),[providerVerified,setProviderVerified]=useState(false);
 const [pendingProvider,setPendingProvider]=useState<AuthProvider|null>(null),[currentPassword,setCurrentPassword]=useState("");
 const {busy,error:connectionError,start}=useOAuthNavigation();
 const callbackError=new URLSearchParams(window.location.hash.slice(1)).get("oauth_error");
 const error=connectionError||configError||(linking&&callbackError?(oauthErrors[callbackError]||"OAuth ไม่สำเร็จ"):"");
 useEffect(()=>{let active=true;
  async function load(){
   let config:ProviderConfig;
   try{config=await api<ProviderConfig>("/config");}catch{if(active)setConfigError("ตรวจช่องทางเข้าสู่ระบบไม่สำเร็จ กรุณาลองใหม่");return;}
   if(!active)return;
   const enabled={google:config.oauth?.google===true,facebook:config.oauth?.facebook===true,line:config.oauth?.line===true};
   setProviders(enabled);setExistingOnly(config.oauthExistingAccountsOnly===true);
   setPublicRegistration(config.oauthPublicUserRegistration===true);setPublicMerchantRegistration(config.oauthPublicMerchantRegistration===true);
   if(!linking||!providerOrder.some(p=>enabled[p]))return;
   try{
    const status=await api<{providers:string[];providerVerificationReady:boolean}>("/auth/oauth/status");
    if(active){setLinkedProviders(status.providers);setProviderVerified(status.providerVerificationReady===true);}
   }catch{if(active)setConfigError("ตรวจช่องทางยืนยันบัญชีไม่สำเร็จ กรุณาโหลดหน้าใหม่");}
  }
  void load();
  return()=>{active=false;};
 },[linking]);
 const loginDestination=()=>{
  if(accountType==="user")return publicLoginHash(reference);
  try{
   if(sessionStorage.getItem("villacheck-merchant-return")==="owner-package")return "#page=owner-package";
   if(sessionStorage.getItem(packageIntentKey))return "#page=owner-information";
  }catch{/* The merchant dashboard is available without browser storage. */}
  return "#page=owner-dashboard";
 };
 const connect=(provider:AuthProvider,confirmed=false)=>{
  if(busy||!providers[provider]||linking&&(!linkedProviders||linkedProviders.includes(provider)))return;
  if(linking&&!providerVerified&&!confirmed){setPendingProvider(provider);setCurrentPassword("");setConfigError("");return;}
  const password=currentPassword;
  setConfigError("");setCurrentPassword("");
  void start(async signal=>{
   if(linking){await currentAccount();if(signal.aborted)throw new DOMException("Cancelled","AbortError");
    try{const result=await api<{authorizeUrl:string}>(`/auth/oauth/${provider}/link`,providerVerified?{}:{currentPassword:password},{signal});setPendingProvider(null);return result.authorizeUrl;}
    finally{setProviderVerified(false);}
   }
   return `/api/auth/oauth/${provider}/start?${new URLSearchParams({returnTo:loginDestination()})}`;
  });
 };
 const verifyProvider=(provider:"google"|"line")=>{
  if(busy||!providers[provider]||!linkedProviders?.includes(provider))return;setCurrentPassword("");setConfigError("");setPendingProvider(null);
  void start(async signal=>{await currentAccount();if(signal.aborted)throw new DOMException("Cancelled","AbortError");const result=await api<{authorizeUrl:string}>(`/auth/oauth/${provider}/reauth`,{},{signal});return result.authorizeUrl;});
 };
 const availableProviders=providerOrder.filter(provider=>providers[provider]);
 if (!availableProviders.length || linking&&linkedProviders===null) return error ? <p role="alert">{uiText(error)}</p> : null;
 const linked=availableProviders.filter(p=>linkedProviders?.includes(p));
 const connectable=linking?availableProviders.filter(p=>!linked.includes(p)):availableProviders;
 const proofOptions=verificationProviders.filter(p=>linked.includes(p));
 const acceptsRegistration=accountType==="user"?publicRegistration:publicMerchantRegistration;
 return <div aria-busy={busy} className={`social-login ${linking?"merchant-panel":""} ${variant==="stacked"?"login-social-stack":""}`}>
 {variant === "stacked" && <div className="login-divider"><span>{uiText("หรือ")}</span></div>}
 {linking?<h2>{en?"Connected sign-in methods":"ช่องทางเข้าสู่ระบบที่เชื่อมไว้"}</h2>:variant!=="stacked"&&<span>{existingOnly&&!acceptsRegistration?uiText("เข้าสู่ระบบบัญชีที่เชื่อมแล้วด้วย"):en?"Continue with a sign-in provider":"ดำเนินการต่อด้วยบัญชีที่เลือก"}</span>}
 {linking&&linked.length>0&&<p>{en?"Connected":"เชื่อมแล้ว"} · {linked.map(p=>providerNames[p]).join(", ")}</p>}
 {linking&&connectable.length>0&&proofOptions.length>0&&!providerVerified&&<section aria-label={uiText("ยืนยันด้วยบัญชีที่เชื่อมไว้")}><p>{uiText("หากยังไม่เคยตั้งรหัสผ่าน ให้ยืนยันด้วยบัญชีเดิมก่อน แล้วเลือกช่องทางที่ต้องการเชื่อมเพิ่ม")}</p><div>{proofOptions.map(p=><button type="button" key={p} disabled={busy} onClick={()=>verifyProvider(p)}>{uiText("ยืนยันบัญชีเดิมด้วย ")}{providerNames[p]}</button>)}</div></section>}
 {linking&&connectable.length>0&&providerVerified&&<p role="status">{uiText("ยืนยันบัญชีเดิมแล้ว เลือกช่องทางที่ต้องการเชื่อมภายใน 5 นาที ใช้การยืนยันได้หนึ่งครั้ง")}</p>}
 {connectable.length>0&&<div>{connectable.map(provider=><button type="button" key={provider} disabled={busy} className={`oauth-button ${provider}`} onClick={()=>connect(provider)}><span className="auth-provider-icon"><AuthProviderIcon provider={provider}/></span><span>{linking?uiText("เชื่อมบัญชี "):variant==="stacked"?uiText("ดำเนินการต่อด้วย "):""}{providerNames[provider]}</span></button>)}</div>}
 {connectable.length>0&&<p className="line-login-notice">{linking
  ? en?"Verify your existing account before adding another way to sign in.":"ยืนยันบัญชีเดิมก่อนเพิ่มช่องทางเข้าสู่ระบบ"
  : existingOnly&&!acceptsRegistration
    ? en?"Use a provider already linked to your account. New accounts cannot be created through these options.":"ใช้ช่องทางที่เชื่อมกับบัญชีเดิมไว้แล้ว ขณะนี้ยังไม่เปิดสมัครผ่านช่องทางเหล่านี้"
    : en?"With your permission, VillaCheck uses the name and email your provider shares. If the email already belongs to an account, sign in with your original method to link it.":"เมื่อคุณอนุญาต VillaCheck จะใช้ชื่อและอีเมลที่ผู้ให้บริการส่งมา หากอีเมลนี้มีบัญชีอยู่แล้ว ให้เข้าสู่ระบบด้วยวิธีเดิมก่อนเชื่อมบัญชี"}
 </p>}
 {pendingProvider&&!providerVerified&&<form className="portal-form oauth-link-confirmation" aria-label={uiText("ยืนยันตัวตนเพื่อเชื่อมบัญชี")} onSubmit={e=>{e.preventDefault();connect(pendingProvider,true);}}><label>{uiText("รหัสผ่านปัจจุบัน")}<input type="password" required autoComplete="current-password" maxLength={128} value={currentPassword} onChange={e=>setCurrentPassword(e.target.value)}/></label><button type="submit" disabled={busy||!currentPassword}>{uiText("ยืนยันด้วยรหัสผ่านและเชื่อมบัญชี")}</button><button type="button" disabled={busy} onClick={()=>{setPendingProvider(null);setCurrentPassword("");}}>{uiText("ยกเลิก")}</button></form>}
 {busy&&<p role="status">{uiText("กำลังเปิดหน้าล็อกอิน…")}</p>}
 {error&&<p role="alert">{uiText(error)}</p>}
 </div>;
}
