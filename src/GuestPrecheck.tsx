import {useEffect,useRef,useState,type FormEvent} from "react";
import {markPublicAction} from "./publicMetrics";
import {api,ApiError} from "./api";
import PropertySearchSelect,{type CheckProperty} from "./PropertySearchSelect";
import {useUiLanguage} from "./uiLanguage";
import type {Page} from "./prototype";
import "./guest-precheck.css";

type Outcome="MATCH"|"MISMATCH"|"NO_DATA";
export default function GuestPrecheck({item,go}:{item?:string;go:(page:Page,item?:string)=>void}){
 const {locale}=useUiLanguage();
 const t=(th:string,en:string)=>locale==="en"?en:th;
 const [properties,setProperties]=useState<CheckProperty[]>([]);
 const [qr,setQr]=useState(item||""),[kind,setKind]=useState<"account"|"phone">("account"),[value,setValue]=useState("");
 const [result,setResult]=useState<Outcome|null>(null),[error,setError]=useState(""),[busy,setBusy]=useState(false);
 const [loadState,setLoadState]=useState<"loading"|"ready"|"error">("loading"),[attempt,setAttempt]=useState(0);
 const seq=useRef(0);
 useEffect(()=>{
  let active=true;setLoadState("loading");setResult(null);setError("");setValue("");setBusy(false);
  void api<{villas:CheckProperty[]}>("/public/villas?view=selector").then(({villas})=>{
   if(active){setProperties(villas);setQr(item&&villas.some(v=>v.qr===item)?item:"");setLoadState("ready");}
  }).catch(()=>{if(active)setLoadState("error");});
  return ()=>{active=false;seq.current++;};
 },[item,attempt]);
 const reset=()=>{seq.current++;setBusy(false);setError("");setResult(null);};
 async function compare(event:FormEvent){
  event.preventDefault();if(!qr||!value.trim()||busy)return;
  const id=++seq.current;setBusy(true);setError("");setResult(null);
  try{
   const reply=await api<{result:Outcome}>("/public/precheck",{qr,kind,value});
   if(id===seq.current){setValue("");setResult(reply.result);markPublicAction("view_result");}
  }catch(e){if(id===seq.current)setError(e instanceof ApiError&&e.status===429?t("ครบจำนวนครั้งที่ตรวจได้ต่อวันแล้ว","Daily check limit reached"):t("ตรวจไม่สำเร็จ โปรดตรวจรูปแบบข้อมูลแล้วลองอีกครั้ง","Check the number format and try again."));}
  finally{if(id===seq.current)setBusy(false);}
 }
 return <main className="container"><section className="merchant-panel registry-precheck guest-precheck">
  <h1>{t("เช็กก่อนโอน","Check before paying")}</h1><p>{t("เลือกที่พัก แล้วเทียบเลขบัญชีหรือเบอร์ที่ได้รับกับข้อมูลในทะเบียน","Choose a property and compare the account or phone number you received with its registry.")}</p>
  {loadState==="error"?<p role="alert">{t("โหลดรายชื่อที่พักไม่สำเร็จ","Unable to load properties")} <button onClick={()=>setAttempt(v=>v+1)}>{t("ลองอีกครั้ง","Retry")}</button></p>:
  <form className="portal-form" onSubmit={compare}>
   <PropertySearchSelect properties={properties} value={qr} required standaloneField disabled={loadState!=="ready"} onChange={p=>{reset();setQr(p?.qr||"");setValue("");}}/>
   <label>{t("ข้อมูลที่จะเทียบ","What to check")}<select value={kind} onChange={e=>{reset();setKind(e.target.value==="phone"?"phone":"account");setValue("");}}><option value="account">{t("เลขบัญชีรับเงิน","Bank account number")}</option><option value="phone">{t("เบอร์โทรศัพท์","Phone number")}</option></select></label>
   <label>{kind==="phone"?t("เบอร์โทรที่ได้รับ","Phone number you received"):t("เลขบัญชีที่ได้รับ","Account number you received")}<input className="standalone-field" value={value} required maxLength={40} inputMode="tel" autoComplete="off" onChange={e=>{reset();setValue(e.target.value);}}/></label>
   <small>{t("ใช้ข้อมูลเพื่อเปรียบเทียบครั้งนี้เท่านั้น","Your input is used only for this comparison.")}</small>
   <button className="primary-button" disabled={!qr||!value.trim()||busy}>{busy?t("กำลังตรวจ…","Checking…"):t("ตรวจข้อมูล","Compare")}</button>
  </form>}
  {error&&<p role="alert">{error}</p>}
  {result&&<div className="merchant-panel" role="status"><h2>{result==="MATCH"?t("ตรงกับทะเบียน","Registry match"):result==="MISMATCH"?t("ไม่ตรงกับทะเบียน","Registry mismatch"):t("ยังไม่มีข้อมูลสำหรับเปรียบเทียบ","No registry data available")}</h2>
   <p>{result==="MATCH"?t("ตรวจสอบตัวตนเจ้าของและช่องทางจองก่อนตัดสินใจโอน","Also verify the owner and booking channel before paying."):t("อย่าเพิ่งโอน ติดต่อที่พักผ่านช่องทางที่ยืนยันได้ก่อน","Hold the transfer and contact the property through a verified channel.")}</p>
   <button onClick={()=>go("villa-report",qr)}>{t("แจ้งปัญหา","Report a problem")}</button> <button onClick={()=>go("login","precheck:"+qr)}>{t("เข้าสู่ระบบเพื่อตรวจและบันทึกประวัติ","Sign in to check and save your history")}</button>
  </div>}
 </section></main>;
}
