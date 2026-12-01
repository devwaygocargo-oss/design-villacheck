"use client";

import {useSyncExternalStore} from "react";

type Variant = "private" | "public";
type Locale = "th" | "en";
type Props = {
  variant?: Variant;
  title?: string;
  description?: string;
  initial?: boolean;
} & ({state?: "loading"; onRetry?: never} | {state: "error"; onRetry?: () => void});

const messages = {
  th: {
    private: {loading:"กำลังตรวจสอบสิทธิ์เข้าถึง",error:"เปิดพื้นที่บัญชีไม่ได้"},
    public: {loading:"กำลังโหลดข้อมูลที่พัก",error:"โหลดข้อมูลที่พักไม่สำเร็จ"},
    retry:"ลองอีกครั้ง", navigation:"เมนูหลัก", search:"ค้นหาที่พัก", qr:"ตรวจสอบ QR", privacy:"นโยบายความเป็นส่วนตัว",
    heading:"VillaCheck — ตรวจสอบข้อมูลที่พักก่อนโอนเงิน",
    summary:"ค้นหาที่พัก ตรวจสอบสถานะ QR และเปรียบเทียบข้อมูลบัญชีก่อนชำระเงิน ผลการตรวจสอบไม่ใช่การรับประกันการจองหรือการชำระเงิน",
    noScript:"เปิด JavaScript เพื่อใช้งาน VillaCheck",
  },
  en: {
    private: {loading:"Checking your access",error:"Unable to open your account area"},
    public: {loading:"Loading property information",error:"Unable to load property information"},
    retry:"Try again", navigation:"Main navigation", search:"Search properties", qr:"Check a QR code", privacy:"Privacy policy",
    heading:"VillaCheck — Check a property before transferring money",
    summary:"Find the property, check its QR status and compare account details before paying. Checks do not guarantee a booking or payment.",
    noScript:"Enable JavaScript to use VillaCheck.",
  },
};

// Match the application's preference without loading the main translation tables in the initial shell.
function readLocale(): Locale {
  try {
    const stored=window.localStorage.getItem("villacheck:locale");
    if(stored==="th"||stored==="en")return stored;
  } catch { /* The document language is available if storage is disabled. */ }
  return document.documentElement.lang==="en"?"en":"th";
}
function subscribeLocale(notify:()=>void) {
  const observer=new MutationObserver(notify);
  observer.observe(document.documentElement,{attributes:true,attributeFilter:["lang"]});
  window.addEventListener("storage",notify);
  return ()=>{observer.disconnect();window.removeEventListener("storage",notify);};
}
const serverLocale=():Locale=>"th";

export function routeFeedbackVariant(pathname: string | null | undefined, hash=""): Variant {
  if(!pathname||/^\/(?:admin|merchant|owner|dashboard|staff|phase2|login)(?:\/|$)/.test(pathname))return "private";
  const page=new URLSearchParams(hash.replace(/^#/,"")).get("page")||"";
  if(page==="owner-guide"||page==="user-precheck")return "public";
  return /^(?:admin-|owner-|user-|package-)/.test(page)||page==="business-owner-workspace"||page==="login"?"private":"public";
}

export default function RouteFeedback(props: Props) {
  const {variant="private",state="loading",title,description,initial=false}=props;
  const locale=useSyncExternalStore(subscribeLocale,readLocale,serverLocale);
  const copy=messages[locale],message=title??copy[variant][state];
  const Root=initial?"main":"section";
  const brand=<img className="vc-feedback-brand" src="/brand/villacheck-horizontal.png" alt="VillaCheck" width="1244" height="250"/>;
  return <Root className="vc-route-feedback" data-villacheck-loading={state==="loading"?"":undefined} data-variant={variant} data-state={state} data-initial={initial||undefined} lang={locale}>
    {initial&&<h1 className="vc-feedback-sr">{variant==="public"?copy.heading:"VillaCheck"}</h1>}
    {initial&&variant==="public"&&<p className="vc-feedback-sr">{copy.summary}</p>}
    <p className="vc-feedback-sr" role="status" aria-live="polite" aria-atomic="true">{message}{description&&" "+description}</p>
    <div className="vc-feedback-surface">
      {initial&&variant==="public"&&<div className="vc-feedback-public-bar">
        {brand}
        <nav className="vc-feedback-navigation" aria-label={copy.navigation}>
          <a href="/search">{copy.search}</a><a href="/#page=scan">{copy.qr}</a><a href="/#page=privacy">{copy.privacy}</a>
        </nav>
      </div>}
      <div className="vc-feedback-indicator" aria-busy={state==="loading"}>
      {variant==="private"&&brand}
      <div className="vc-feedback-message" aria-hidden="true">
        {state==="loading"&&variant==="private"&&<span className="vc-feedback-ring"/>}
        <span>{message}</span>
      </div>
      {description&&<p className="vc-feedback-description" aria-hidden="true">{description}</p>}
      {state==="loading"&&variant==="public"&&<div className="vc-feedback-skeleton" aria-hidden="true">
        <span className="vc-feedback-title-line"/>
        <div className="vc-feedback-rows">{[0,1,2].map(row=><div className="vc-feedback-row" key={row}>
          <span className="vc-feedback-thumbnail"/><div><span/><span/></div>
        </div>)}</div>
      </div>}
      {props.state==="error"&&props.onRetry&&<button type="button" className="vc-feedback-retry" onClick={props.onRetry}>{copy.retry}</button>}
      </div>
    </div>
    {initial&&<noscript><p className="vc-feedback-noscript">{copy.noScript}</p></noscript>}
  </Root>;
}
