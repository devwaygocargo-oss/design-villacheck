import {useEffect, useId, useRef, useState, type FormEvent} from "react";
import {api,ApiError} from "./api";
import GuestPrecheckResult,{CheckIcon,type CheckKind,type Comparison,type GuestProperty} from "./GuestPrecheckResult";
import {markPublicAction} from "./publicMetrics";
import PropertySearchSelect from "./PropertySearchSelect";
import {useUiLanguage} from "./uiLanguage";
import type {Page} from "./prototype";
import "./guest-precheck.css";

type Issue="format"|"limit"|"service"|"unavailable";
function normalizedNumber(kind:CheckKind,value:string){
  return kind==="account"?value.normalize("NFKC").replace(/[ -]/g,""):value.replace(/[\s()-]/g,"").replace(/^\+66/,"0");
}
function formatAccount(value:string){
  const digits=normalizedNumber("account",value);
  return /^\d{10}$/.test(digits)?`${digits.slice(0,3)}-${digits[3]}-${digits.slice(4,9)}-${digits[9]}`:value;
}

export default function GuestPrecheck({item,go}:{item?:string;go:(page:Page,item?:string)=>void}){
  const {locale}=useUiLanguage(), en=locale==="en", t=(th:string,english:string)=>en?english:th;
  const id=useId(), numberInput=useRef<HTMLInputElement>(null), picker=useRef<HTMLDivElement>(null);
  const pending=useRef<AbortController|null>(null);
  const [properties,setProperties]=useState<GuestProperty[]>([]), [qr,setQr]=useState("");
  const [kind,setKind]=useState<CheckKind>("account"), [value,setValue]=useState("");
  const [loadState,setLoadState]=useState<"loading"|"ready"|"error">("loading"), [attempt,setAttempt]=useState(0);
  const [result,setResult]=useState<Comparison|null>(null),[issue,setIssue]=useState<Issue|null>(null),[busy,setBusy]=useState(false);

  useEffect(()=>{
    const controller=new AbortController();
    setLoadState("loading");setProperties([]);setQr("");setResult(null);setValue("");setIssue(null);setBusy(false);
    void api<{villas:GuestProperty[]}>("/public/villas?view=selector",undefined,{signal:controller.signal}).then(({villas})=>{
      if(controller.signal.aborted)return;
      setProperties(villas);setQr(item&&villas.some(p=>p.qr===item)?item:"");setLoadState("ready");
    }).catch(()=>{if(!controller.signal.aborted)setLoadState("error");});
    return()=>{controller.abort();pending.current?.abort();pending.current=null;};
  },[item,attempt]);

  const selected=properties.find(p=>p.qr===qr),account=kind==="account";
  const selectedName=selected&&(en&&selected.nameEn?selected.nameEn:selected.name);
  function resetComparison(){
    pending.current?.abort();pending.current=null;setBusy(false);setIssue(null);setResult(null);
  }
  function edit(selectedKind:CheckKind){
    resetComparison();setKind(selectedKind);setValue("");
    requestAnimationFrame(()=>numberInput.current?.focus());
  }
  function changeProperty(){
    resetComparison();setValue("");setQr("");
    requestAnimationFrame(()=>picker.current?.querySelector<HTMLInputElement>("input")?.focus());
  }
  async function compare(event:FormEvent){
    event.preventDefault();
    if(!selected||pending.current)return;
    const digits=normalizedNumber(kind,value);
    if(!(account?/^\d{6,30}$/:/^0\d{8,9}$/).test(digits)){
      setIssue("format");numberInput.current?.focus();return;
    }
    const request=new AbortController();
    pending.current=request;setBusy(true);setIssue(null);
    try{
      const reply=await api<{result:Comparison["outcome"]}>("/public/precheck",{qr:selected.qr,kind,value},{signal:request.signal});
      if(request.signal.aborted)return;
      if(!["MATCH","MISMATCH","NO_DATA"].includes(reply.result)){setIssue("service");return;}
      setValue("");
      setResult({outcome:reply.result,kind,property:selected,ending:digits.slice(-2),at:Date.now()});
      markPublicAction("view_result");
    }catch(e){
      if(request.signal.aborted)return;
      const status=e instanceof ApiError?e.status:0;
      if(status===429){setValue("");setIssue("limit");}
      else if(status===400){setIssue("format");numberInput.current?.focus();}
      else setIssue(status===403||status===404?"unavailable":"service");
    }finally{if(pending.current===request){pending.current=null;setBusy(false);}}
  }
  const inputLabel=account?t("เลขบัญชีที่ที่พักส่งให้คุณ","Account number the property sent you"):t("เบอร์โทรที่คุณได้รับ","Phone number you received");
  const formatHelp=account?t("กรอกตัวเลข 6–30 หลัก เว้นวรรคหรือใส่ขีดได้","Enter 6–30 digits. Spaces and hyphens are accepted."):
    t("กรอกเบอร์ไทย 9–10 หลักที่ขึ้นต้นด้วย 0 หรือใช้ +66 แทน 0","Enter a 9–10 digit Thai number beginning with 0, or replace the initial 0 with +66.");

  return <main className="guest-precheck-page">{result?<GuestPrecheckResult check={result} go={go} edit={edit}/>:
    <section className="guest-precheck guest-check-form" aria-labelledby={id+"-title"}>
      <header className="guest-check-top">
        <button className="guest-check-back" type="button" aria-label={selected?t("กลับหน้าที่พัก","Back to property"):t("กลับหน้าแรก","Back to home")}
          onClick={()=>selected?go("detail",selected.qr):go("home")}><CheckIcon name="back"/></button>
        <h1 id={id+"-title"}>{t("เช็กก่อนโอน","Check before paying")}</h1><span className="guest-check-step">{t("ขั้น 1/2","Step 1 of 2")}</span>
      </header>
      <div className="guest-check-body">
        {loadState==="loading"?<p className="guest-check-loading" role="status">{t("กำลังโหลดรายชื่อที่พัก…","Loading properties…")}</p>:
        loadState==="error"?<div className="guest-check-notice"><p role="alert">{t("โหลดรายชื่อที่พักไม่ได้ ตรวจการเชื่อมต่อแล้วลองอีกครั้ง","The property list could not be loaded. Check your connection and try again.")}</p><button type="button" className="guest-check-primary" onClick={()=>setAttempt(n=>n+1)}>{t("ลองโหลดอีกครั้ง","Retry loading properties")}</button></div>:
        !properties.length?<div className="guest-check-notice"><h2>{t("ยังไม่มีที่พักให้เลือก","No properties available to select")}</h2><p>{t("หากมี QR จากที่พัก ลองเปิดดูข้อมูลล่าสุดก่อนชำระเงิน","If the property sent a VillaCheck QR, open it to check its latest record before paying.")}</p><button type="button" className="guest-check-primary" onClick={()=>go("scan")}>{t("ตรวจจาก QR","Check a QR code")}</button></div>:
        <form onSubmit={compare} noValidate>
          {selected?<div className="guest-check-property">
            <span className="guest-property-icon"><CheckIcon name="property"/></span>
            <div><strong>{selectedName}</strong><small>{[selected.province,selected.isDemo?t("ข้อมูลสาธิต","Demo property"):""].filter(Boolean).join(" · ")}</small></div>
            <button className="guest-check-link" type="button" onClick={changeProperty}>{t("เปลี่ยนที่พัก","Change property")}</button>
          </div>:<div ref={picker} className="guest-property-picker">
            {item&&!properties.some(p=>p.qr===item)&&<p role="status">{t("ไม่พบรหัสเดิมในรายชื่อปัจจุบัน ลองค้นหาด้วยชื่อที่พัก","The previous reference is not in the current list. Search by property name.")}</p>}
            <PropertySearchSelect properties={properties} value={qr} required standaloneField onChange={property=>{
              resetComparison();setQr(property?.qr||"");setValue("");
              if(property)requestAnimationFrame(()=>numberInput.current?.focus());
            }}/>
            <button type="button" className="guest-check-link" onClick={()=>go("scan")}>{t("มี QR ของที่พัก? สแกนแทน","Have a property QR? Scan it instead")}</button>
          </div>}
          <fieldset className="guest-check-kind">
            <legend>{t("ข้อมูลที่จะเทียบ","What to compare")}</legend>
            {(["account","phone"] as const).map(k=><label key={k}>
              <input type="radio" name={id+"-kind"} checked={kind===k} onChange={()=>{resetComparison();setKind(k);setValue("");}}/>
              <span>{k==="account"?t("เลขบัญชีธนาคาร","Bank account"):t("เบอร์โทรศัพท์","Phone number")}</span>
            </label>)}
          </fieldset>
          <label className="guest-number-label" htmlFor={id+"-value"}>{inputLabel}</label>
          <input ref={numberInput} id={id+"-value"} className="guest-number-input standalone-field" type={account?"text":"tel"} inputMode={account?"numeric":"tel"}
            autoComplete="off" spellCheck={false} maxLength={40} value={value} required aria-invalid={issue==="format"||undefined}
            aria-describedby={id+"-format "+id+"-privacy"} onChange={e=>{resetComparison();setValue(e.target.value);}} onBlur={()=>{if(account)setValue(formatAccount);}}/>
          <p className={issue==="format"?"guest-format guest-invalid":"guest-format"} id={id+"-format"} role={issue==="format"?"alert":undefined}>
            {issue==="format" && t("รูปแบบไม่ถูกต้อง · ","Invalid format · ")}{formatHelp}
          </p>
          <p className="guest-check-privacy" id={id+"-privacy"}><CheckIcon name="shield"/>{t("ใช้เลขนี้เทียบครั้งเดียว ระบบไม่บันทึกเลขที่กรอกหรือเปิดเผยเลขเต็มจากทะเบียน","The number is used for this comparison only. Your entry is not stored and the registry’s full number is never shown.")}</p>
          {issue&&issue!=="format"&&<div className="guest-error-panel" role="alert">
            <p>{issue==="limit"?t("ครบจำนวนครั้งที่ตรวจได้ในรอบ 24 ชั่วโมงแล้ว กรุณาลองใหม่ภายหลัง","The 24-hour guest check limit has been reached. Please try again later."):
              issue==="unavailable"?t("ขณะนี้ยังใช้บริการเทียบเลขไม่ได้ คุณยังเปิดดูข้อมูลหน้าที่พักได้","Number comparison is unavailable right now. You can still view the property record."):
              t("ยังไม่ได้รับผลการเทียบ ตรวจการเชื่อมต่อแล้วกดลองอีกครั้ง","No comparison result was received. Check your connection and try again.")}</p>
            {selected&&<button className="guest-check-link" type="button" onClick={()=>go("detail",selected.qr)}>{t("ดูหน้าที่พัก","View property")}</button>}
          </div>}
          <button className="guest-check-primary" type="submit" disabled={!selected||!value.trim()||busy}>{busy?t("กำลังเทียบข้อมูล…","Comparing…"):t("เทียบกับทะเบียน","Compare with the registry")}</button>
        </form>}
      </div>
    </section>}</main>;
}
