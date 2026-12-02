import type {PublicVillaFacts} from "../server/public-villa-facts";
import type {BookingContact} from "../server/booking-contact";
import RouteFeedback from "./RouteFeedback";
import Icon from "./Icon";
import {useEffect, useId, useRef, useState} from "react";
import {provinceName} from "../server/thai-provinces.mjs";
import type {Page} from "./prototype";
import PropertyDetails, {type Details} from "./PropertyDetails";
import PropertyMedia from "./PropertyMedia";
import PropertyTrust, {type TrustSummary} from "./PropertyTrust";
import Reviews from "./Reviews";
import {propertyName} from "./propertyNames";
import {useUiLanguage} from "./uiLanguage";
import {sharePublicLink} from "./sharePublicLink";
import {useSuccessToast} from "./FeedbackToast";

export type VerificationVilla = Pick<PublicVillaFacts,"province"> & Partial<Omit<PublicVillaFacts,"province">> & {
  name: string; nameEn?: string; villaId?: string; merchantName?:string;
  photoUrl:string; demoImage?:boolean; propertyDetails?:Details|null;
  trustSummary?:TrustSummary; valid:boolean; locked:boolean; qrStatus:string; viewerRole?:string;
  verificationLevel:string; premiumBanner:boolean; basicVerificationNotice?:string|null; trialUnlimited?:boolean;
  ownerVerificationRequired?:boolean; ownerVerification?:{status:string;reviewedAt:string;method:string}|null;
  reviewedAt?:string|null; expires:string; photoUploadedAt?:string|null; photoTakenAt?:string|null; photoReviewedAt?:string|null;
  maskedPhone?:string|null; maskedBankAccount?:string|null;
  bookingContact?:BookingContact;
  bankName?:string; accountName?:string; accountNumber?:string; phone?:string;
};

type Props={villa:VerificationVilla|null;loading:boolean;error:string;reference:string;go:(page:Page,item?:string)=>void;onBack:()=>void;onRetry:()=>void;preview?:boolean};

const icons = {
  back:<path d="M20 12H4m7-7-7 7 7 7"/>,
  pin:<><path d="M12 21s7-6.4 7-12a7 7 0 0 0-14 0c0 5.6 7 12 7 12Z"/><circle cx="12" cy="9" r="2.3"/></>,
  guestCapacity:<><circle cx="9" cy="8" r="3.2"/><path d="M2 20c0-3.8 3.2-6 7-6s7 2.2 7 6m0-15a3.3 3.3 0 0 1 0 6m2 3c2.4.8 4 2.7 4 5"/></>,
  bedrooms:<><path d="M3 18V6m0 7h18v5m0-5v-1a3 3 0 0 0-3-3h-7v4"/><circle cx="7" cy="10" r="1.7"/></>,
  bathrooms:<><path d="M4 12h16v3a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4zm2 7-1 2m13-2 1 2M6 12V5a2 2 0 0 1 4 0v1"/></>,
  map:<><path d="m3 6 6-3 6 3 6-3v15l-6 3-6-3-6 3zm6-3v15m6-12v15"/></>,
  share:<><path d="M12 15V3m-4 4 4-4 4 4M5 11v8h14v-8"/></>,
  card:<><rect x="2.5" y="4.5" width="19" height="15" rx="2.5"/><path d="M3 9h18M6 15h4"/></>,
  shield:<><path d="m12 3 8 3v6c0 4.3-4.7 7.8-8 9-3.3-1.2-8-4.7-8-9V6z"/><path d="m8.8 12 2.2 2.3 4.4-4.6"/></>,
  close:<path d="m6 6 12 12M18 6 6 18"/>,
};
function ProfileIcon({name}: {name:keyof typeof icons}) {
  return <svg className="vc-profile-icon" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">{icons[name]}</svg>;
}
function validDate(value?:string|null):value is string {
  return Boolean(value && Number.isFinite(Date.parse(value)));
}

export default function PublicPropertyProfile({villa,loading,error,reference,go,onBack,onRetry,preview=false}:Props) {
  const {locale}=useUiLanguage(), en=locale==="en";
  const text=(th:string,english:string)=>en?english:th;
  const notifySuccess=useSuccessToast();
  const [copyLink,setCopyLink]=useState("");
  const [sheetOpen,setSheetOpen]=useState(false);
  const sheet=useRef<HTMLDialogElement>(null),sheetButton=useRef<HTMLButtonElement>(null),sheetId=useId();
  const contactHeading=useRef<HTMLHeadingElement>(null);
  const ready=Boolean(villa?.name && villa.valid && !loading && !error);
  useEffect(()=>{setCopyLink("");setSheetOpen(false);},[reference,ready]);
  useEffect(()=>{
    if(!sheetOpen||!sheet.current)return;
    const dialog=sheet.current,wide=window.matchMedia("(min-width: 761px)");
    const resize=()=>{if(wide.matches&&dialog.open)dialog.close();};
    if(!dialog.open)dialog.showModal();
    wide.addEventListener("change",resize);
    return ()=>wide.removeEventListener("change",resize);
  },[sheetOpen]);
  const visit=(page:Page,item?:string)=>{if(sheet.current?.open)sheet.current.close();go(page,item);};
  const compare=()=>visit("user-precheck",reference);
  const name=villa?propertyName(villa,locale):"";
  const alternate=en?villa?.name:villa?.nameEn;
  const province=villa?.province?provinceName(villa.province,locale):"";
  const dateLabel=(value:string)=>new Date(value).toLocaleDateString(en?"en-GB":"th-TH",{day:"numeric",month:"short",year:"numeric",timeZone:"Asia/Bangkok"});
  async function share() {
    const url=new URL(window.location.href);
    url.searchParams.delete("from");
    setCopyLink("");
    const outcome=await sharePublicLink(url.href,name);
    if(outcome==="copied")notifySuccess(text("คัดลอกลิงก์แล้ว","Link copied"));
    if(outcome==="manual")setCopyLink(url.href);
  }
  const facts=(["guestCapacity","bedrooms","bathrooms"] as const).flatMap(key=>{
    const value=villa?.[key]===undefined?villa?.propertyDetails?.[key]:villa[key];
    if(value==null)return [];
    const units=en?(value===1?{guestCapacity:"guest",bedrooms:"bedroom",bathrooms:"bathroom"}:{guestCapacity:"guests",bedrooms:"bedrooms",bathrooms:"bathrooms"}):{guestCapacity:"คน",bedrooms:"ห้องนอน",bathrooms:"ห้องน้ำ"};
    return [{key,label:(key==="guestCapacity"?text("สูงสุด ","Up to "):"")+value+" "+units[key]}];
  });
  const summary=villa?.trustSummary;
  const verified=summary?[summary.qr,summary.bank,summary.owner].filter(item=>item?.status==="VERIFIED").length:null;
  const total=verified===null?text("ยังไม่มีผลตรวจ","No recorded checks"):text(`ยืนยันแล้ว ${verified} จาก 3`,`${verified} of 3 verified`);
  const bank=summary?.bank?.status;
  const qrCheckedAt=summary?.qr?.checkedAt;
  const sameReview=validDate(villa?.reviewedAt)&&validDate(qrCheckedAt)&&Date.parse(villa.reviewedAt)===Date.parse(qrCheckedAt);
  const events=[
    {label:text("ตรวจบัญชีรับเงิน","Receiving account reviewed"),date:bank==="VERIFIED"?summary?.bank?.checkedAt:null},
    {label:text("ตรวจยืนยันเจ้าของที่พัก","Property owner verified"),date:summary?.owner?.status==="VERIFIED"?summary.owner.checkedAt:null},
    {label:sameReview?text("ตรวจข้อมูลที่พักและสถานะ QR","Property information and QR reviewed"):text("ตรวจข้อมูลที่พัก","Property information reviewed"),date:villa?.reviewedAt},
    {label:text("ตรวจสถานะ QR ที่พัก","Property QR reviewed"),date:sameReview?null:qrCheckedAt},
    {label:text("ทีมตรวจรูปภาพ","Property photos reviewed"),date:villa?.photoReviewedAt},
    {label:text("อัปโหลดรูปภาพ","Photos uploaded"),date:villa?.photoUploadedAt},
    {label:text("วันที่ถ่ายภาพ","Photos taken"),date:villa?.photoTakenAt},
  ].filter((entry):entry is {label:string;date:string}=>validDate(entry.date)).sort((a,b)=>Date.parse(b.date)-Date.parse(a.date));
  const qrEntry=typeof window!=="undefined"&&new URLSearchParams(window.location.hash.slice(1)).get("page")==="verify";
  const official=ready&&!preview&&qrEntry&&summary?.qr?.status==="VERIFIED";
  const hasBankEvidence=bank==="VERIFIED"||bank==="REGISTERED"||bank==="PENDING"||Boolean(villa?.maskedBankAccount);
  const hidden=text("ปกปิด","Hidden"),unavailable=text("ไม่มีข้อมูลเปิดเผย","No public information");
  const contact=ready ? villa?.bookingContact : undefined;
  const proof=(inSheet=false)=> <div className="vc-proof-frame" data-coverage={verified===3?"full":verified?"partial":"none"}>
    {summary?<PropertyTrust summary={summary}/>:<section className="vc-no-summary"><h2>{text("ผลตรวจก่อนโอน","Verification before payment")}</h2><p>{total}</p></section>}
    {ready&&inSheet&&<button type="button" className="primary-button vc-profile-compare" onClick={compare}><ProfileIcon name="card"/>{text("เทียบเลขบัญชีที่ได้รับ","Compare the account number")}</button>}
    <div className="vc-proof-links"><button type="button" onClick={()=>visit("verification-standard")}>{text("ผลตรวจหมายถึงอะไร","What the checks mean")}</button>
      {ready&&<button type="button" onClick={()=>visit("villa-report",reference)}>{text("แจ้งปัญหาเกี่ยวกับที่พักนี้","Report a problem with this property")}</button>}</div>
    {ready&&<p className="vc-proof-note"><ProfileIcon name="shield"/>{text("เทียบเลขบัญชีที่ได้รับกับทะเบียนก่อนโอน การจองและชำระเงินติดต่อที่พักโดยตรง","Compare the account number before transferring. Book and pay directly with the property.")}</p>}
    {reference&&<p className="vc-proof-ref">{text("รหัสอ้างอิง","Reference")} <bdi>{reference}</bdi></p>}
    {validDate(villa?.expires)&&<p className="vc-proof-ref">{text("วันสิ้นสุดสถานะปัจจุบัน","Current status expires")} <time dateTime={villa.expires}>{dateLabel(villa.expires)}</time></p>}
  </div>;

  return <main className="page-bg vc-property-page" data-qr-entry={qrEntry||undefined}>
    <div className="container merchant-verification vc-property-profile">
      {official&&<p className="vc-official-qr"><ProfileIcon name="shield"/><span>{text("QR ทางการของ VillaCheck","Official VillaCheck QR")}{validDate(villa?.expires)&&<> · {text("ใช้งานได้ถึง","Valid through")} <time dateTime={villa.expires}>{dateLabel(villa.expires)}</time></>}</span></p>}
      <nav className="vc-profile-crumb" aria-label={text("เส้นทางหน้าโปรไฟล์","Property navigation")}>
        <button type="button" className="vc-property-path" onClick={onBack}><ProfileIcon name="back"/>{text("กลับไปผลค้นหา","Back to search results")}</button>
        {ready&&<span>{text("ทะเบียนที่พัก","Property registry")}{province&&" / "+province}</span>}
      </nav>
      <header className="vc-property-heading">
        <h1>{loading?text("โปรไฟล์ที่พัก","Property profile"):ready?name:!error&&villa?text("QR นี้ยังใช้ตรวจที่พักไม่ได้","This property QR is inactive"):text("เปิดข้อมูลที่พักไม่ได้","Property details unavailable")}</h1>
        {ready&&alternate&&alternate!==name&&<p className="vc-profile-alternate">{alternate}</p>}
        {ready&&(province||facts.length>0)&&<ul className="vc-profile-facts" aria-label={text("ข้อมูลที่พัก","Property facts")}>
          {province&&<li><ProfileIcon name="pin"/>{province}</li>}{facts.map(f=><li key={f.key}><ProfileIcon name={f.key}/>{f.label}</li>)}
        </ul>}
      </header>
      {ready&&<div className="vc-property-overview">
        <PropertyTrust variant="overview" summary={summary}/>
        <button type="button" className="primary-button vc-overview-compare" onClick={compare}>
          <ProfileIcon name="card"/>{text("เทียบเลขบัญชีที่ได้รับ","Compare the account number")}
        </button>
      </div>}
      {ready&&villa&&<div className="vc-property-actions">
          {contact&&<button type="button" onClick={()=>{
            contactHeading.current?.focus({preventScroll:true});
            contactHeading.current?.scrollIntoView({block:"start",behavior:window.matchMedia("(prefers-reduced-motion: reduce)").matches?"instant":"smooth"});
          }}><Icon name="phone" size={17}/>{text("ติดต่อที่พัก","Contact property")}</button>}
          <a href={`https://www.google.com/maps/search/?${new URLSearchParams({api:"1",query:`${villa.name} ${villa.province}`})}`} target="_blank" rel="noopener noreferrer"><ProfileIcon name="map"/>{text("แผนที่","Map")}</a>
          <button type="button" disabled={preview} onClick={()=>void share()}><ProfileIcon name="share"/>{text("แชร์","Share")}</button>
          {copyLink&&<div className="vc-profile-copy">
            <label>{text("คัดลอกลิงก์ที่พัก","Copy property link")}
              <input type="url" readOnly value={copyLink} onFocus={event=>event.currentTarget.select()}/>
            </label>
            <p role="status">{text("คัดลอกอัตโนมัติไม่ได้ คุณคัดลอกลิงก์จากช่องนี้ได้","Automatic copying is unavailable. You can copy the link from this field.")}</p>
          </div>}
        </div>}
      {loading&&<div className="vc-data-wait"><RouteFeedback variant="public" title={text("กำลังโหลดข้อมูลที่พัก…","Loading property details…")}/></div>}
      {error&&<section role="alert"><p>{text("ตรวจสอบลิงก์หรือ QR ที่ได้รับ แล้วลองเปิดข้อมูลอีกครั้ง","Check the property link or QR and try again.")}</p><button className="outline-button" onClick={onRetry}>{text("ลองอีกครั้ง","Try again")}</button></section>}
      {ready&&villa&&<div className="vc-profile-gallery" onClick={event=>{
        if(event.detail===0&&(event.target as Element).closest(".villa-photo-thumbnails button")) {
          event.currentTarget.querySelector<HTMLElement>(".villa-photo-slider")?.focus({preventScroll:true});
        }
      }}><PropertyMedia key={reference} qr={reference} mode="public" fallbackCover={villa.photoUrl}/></div>}
      {!loading&&!error&&villa&&<div className="vc-property-layout">
        <aside className="vc-property-proof">{proof()}</aside>
        {ready?<div className="vc-property-main">
          {villa.propertyDetails&&<PropertyDetails details={villa.propertyDetails} showCounts={false}/>}
          {villa.basicVerificationNotice&&<p className="verification-reminder">{villa.basicVerificationNotice}</p>}
          <section className="vc-profile-section"><h2>{text("ประวัติการตรวจ","Review history")}</h2>
            {events.length?<ol className="vc-profile-timeline">{events.map(event=><li key={event.label}><strong>{event.label}</strong><time dateTime={event.date}>{dateLabel(event.date)}</time></li>)}</ol>
              :<p>{text("ยังไม่มีวันที่ตรวจที่เผยแพร่","No review dates have been published.")}</p>}
          </section>
          <section className="vc-profile-section vc-payment-information"><h2 ref={contactHeading} tabIndex={-1} className="vc-contact-heading">{text("ช่องทางติดต่อและบัญชีรับเงิน","Contact and receiving account")}</h2>
            <p>{contact ? text("ใช้ช่องทางที่ที่พักระบุในทะเบียนเพื่อยืนยันผู้รับจอง แล้วเทียบเลขบัญชีก่อนโอน","Confirm your booking through the property's registered contact and compare the account before you pay.")
              : text("ตรวจข้อมูลบัญชีที่ได้รับจากผู้รับจองผ่านการเทียบกับทะเบียน","Compare the account details you received with this property's registry record.")}</p>
            <dl className="vc-profile-masked">
              {contact?.operator&&<div><dt>{text("ผู้ประกอบการ / ผู้ติดต่อที่พัก","Property operator or contact")}</dt><dd>{contact.operator}</dd></div>}
              <div><dt>{text("เบอร์ติดต่อที่พัก","Property phone")}</dt><dd>{contact?.phone ? <a className="vc-booking-channel" href={`tel:${contact.phone.replace(/[^\d+]/g,"")}`}>{contact.phone}</a> : !contact&&villa.maskedPhone?hidden:unavailable}</dd></div>
              {contact?.email&&<div><dt>{text("อีเมลติดต่อที่พัก","Property email")}</dt><dd><a className="vc-booking-channel" href={`mailto:${encodeURIComponent(contact.email).replace(/%40/i,"@")}`}>{contact.email}</a></dd></div>}
              <div><dt>{text("บัญชีรับเงิน","Receiving account")}</dt><dd>{hasBankEvidence?hidden:unavailable}</dd></div>
              <div><dt>{text("ชื่อบัญชี","Account holder")}</dt><dd>{hasBankEvidence?hidden:unavailable}</dd></div>
            </dl>
          </section>
          <Reviews key={reference} qr={reference} mode="public"/>
        </div>:<p>{text("ขอ QR ปัจจุบันจากที่พัก หรือค้นหาชื่อที่พักในทะเบียน","Ask the property for its current QR or look it up by name in the directory.")}</p>}
      </div>}
    </div>
    {ready&&<div className="vc-property-mobile-action">
      <button ref={sheetButton} type="button" className="vc-mobile-status" aria-haspopup="dialog" aria-expanded={sheetOpen} aria-controls={sheetOpen?sheetId:undefined}
        aria-label={text("ดูผลตรวจก่อนโอน","View verification results")+" · "+total} onClick={()=>setSheetOpen(true)}>
        <strong>{text("ดูผลตรวจ","View checks")}</strong><small>{total}</small>
      </button><button type="button" className="primary-button" onClick={compare}>{text("เทียบเลขบัญชี","Compare account")}</button>
    </div>}
    {sheetOpen&&ready&&<dialog id={sheetId} ref={sheet} className="vc-profile-sheet" aria-label={text("ผลตรวจก่อนโอน","Verification before payment")}
      onClick={e=>{if(e.target===e.currentTarget)sheet.current?.close();}} onClose={()=>{setSheetOpen(false);sheetButton.current?.focus({preventScroll:true});}}>
      <div className="vc-sheet-content"><button type="button" className="vc-sheet-close" aria-label={text("ปิดผลตรวจ","Close verification")} onClick={()=>sheet.current?.close()}><ProfileIcon name="close"/></button>{proof(true)}</div>
    </dialog>}
  </main>;
}
