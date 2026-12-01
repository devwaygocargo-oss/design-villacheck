import type {PublicVillaFacts} from "../server/public-villa-facts";
import {useState} from "react";
import {provinceName} from "../server/thai-provinces.mjs";
import type {Page} from "./prototype";
import PropertyDetails,{type Details} from "./PropertyDetails";
import PropertyMedia from "./PropertyMedia";
import PropertyTrust,{type TrustSummary} from "./PropertyTrust";
import Reviews from "./Reviews";
import {propertyName} from "./propertyNames";
import {useUiLanguage} from "./uiLanguage";

export type VerificationVilla = Pick<PublicVillaFacts,"province"> & Partial<Omit<PublicVillaFacts,"province">> & {
  name: string; nameEn?: string; villaId?: string; merchantName:string;
  photoUrl:string; demoImage?:boolean; propertyDetails?:Details|null;
  trustSummary?:TrustSummary; valid:boolean; locked:boolean; qrStatus:string; viewerRole?:string;
  verificationLevel:string; premiumBanner:boolean; basicVerificationNotice?:string|null; trialUnlimited?:boolean;
  ownerVerificationRequired?:boolean; ownerVerification?:{status:string;reviewedAt:string;method:string}|null;
  reviewedAt?:string|null; expires:string; photoUploadedAt?:string|null; photoTakenAt?:string|null; photoReviewedAt?:string|null;
  bankName?:string; accountName?:string; accountNumber?:string; phone?:string;
};

type Props={villa:VerificationVilla|null;loading:boolean;error:string;reference:string;go:(page:Page,item?:string)=>void;onBack:()=>void;onRetry:()=>void;preview?:boolean};

export default function PublicPropertyProfile({villa,loading,error,reference,go,onBack,onRetry,preview=false}:Props) {
  const {locale}=useUiLanguage(), en=locale==="en";
  const [shareMessage,setShareMessage]=useState("");
  const text=(th:string,english:string)=>en?english:th;
  const compare=()=>go("user-precheck",reference);
  const name=villa ? propertyName(villa,locale) : "";
  const dateLabel=(value:string)=>new Date(value).toLocaleDateString(en?"en-GB":"th-TH",{day:"numeric",month:"short",year:"numeric",timeZone:"Asia/Bangkok"});
  async function share() {
    const url=new URL(window.location.href);
    url.searchParams.delete("from");
    try {
      if (navigator.share) { await navigator.share({title:name,url:url.href}); return; }
      await navigator.clipboard.writeText(url.href);
      setShareMessage(text("คัดลอกลิงก์แล้ว","Link copied"));
    } catch (failure) {
      if (!(failure instanceof DOMException && failure.name==="AbortError")) setShareMessage(text("คัดลอกลิงก์จากแถบที่อยู่ได้","Copy the link from the address bar"));
    }
  }
  const ready=Boolean(villa?.name && villa.valid);
  const counts = (["guestCapacity","bedrooms","bathrooms"] as const).flatMap(key=>{
    const value=villa?.[key]===undefined?villa?.propertyDetails?.[key]:villa[key];
    if(value==null)return [];
    const english=value===1?{guestCapacity:"guest",bedrooms:"bedroom",bathrooms:"bathroom"}:{guestCapacity:"guests",bedrooms:"bedrooms",bathrooms:"bathrooms"};
    const units=en?english:{guestCapacity:"คน",bedrooms:"ห้องนอน",bathrooms:"ห้องน้ำ"};
    return [value+" "+units[key]];
  });
  const events = [
    [text("ตรวจข้อมูลที่พัก","Property information reviewed"),villa?.reviewedAt],
    [text("ทีมตรวจรูปภาพ","Property photos reviewed"),villa?.photoReviewedAt],
    [text("อัปโหลดรูปภาพ","Photos uploaded"),villa?.photoUploadedAt],
    [text("วันที่ถ่ายภาพ","Photos taken"),villa?.photoTakenAt],
    [text("วันสิ้นสุดสถานะปัจจุบัน","Current status expires"),villa?.expires],
  ].filter((entry):entry is [string,string]=>Boolean(entry[1]) && Number.isFinite(Date.parse(entry[1]!)));
  return <main className="page-bg vc-property-page">
    <div className="container merchant-verification vc-property-profile">
      <button type="button" className="text-button vc-property-path" onClick={onBack}>← {text("กลับไปผลค้นหา","Back to search results")}</button>
      <header className="vc-property-heading">
        <h1>{loading?text("กำลังโหลดที่พัก…","Loading property…"):ready?name:!error && villa?text("QR นี้ยังใช้ตรวจที่พักไม่ได้","This property QR is inactive"):text("เปิดข้อมูลที่พักไม่ได้","Property details unavailable")}</h1>
        {ready && villa && <><p>{[en?villa.name:villa.nameEn,provinceName(villa.province,locale)].filter(value=>value && value!==name).join(" · ")}</p>
          {counts.length>0&&<p>{counts.join(" · ")}</p>}
          <div className="vc-property-actions"><a href={`https://www.google.com/maps/search/?${new URLSearchParams({api:"1",query:`${villa.name} ${villa.province}`})}`} target="_blank" rel="noopener noreferrer">{text("ดูที่ตั้งบนแผนที่","View map")}</a>
          <button type="button" disabled={preview} onClick={()=>void share()}>{text("แชร์หน้าที่พัก","Share property")}</button>{shareMessage&&<span role="status">{shareMessage}</span>}</div></>}
      </header>
      {error && <section role="alert"><p>{text("ตรวจสอบลิงก์หรือ QR ที่ได้รับ แล้วลองเปิดข้อมูลอีกครั้ง","Check the property link or QR and try again.")}</p><button className="outline-button" onClick={onRetry}>{text("ลองอีกครั้ง","Try again")}</button></section>}
      {!loading && !error && villa && <div className="vc-property-layout">
        <aside className="vc-property-proof"><PropertyTrust summary={villa.trustSummary}/>
          {ready&&<button className="primary-button" onClick={compare}>{text("เทียบเลขบัญชีที่ได้รับ","Compare the account number")}</button>}
          <button className="text-button" onClick={()=>go("verification-standard")}>{text("ผลตรวจแต่ละเรื่องหมายถึงอะไร","What each check means")}</button>
          {ready&&<button className="text-button" onClick={()=>go("villa-report",reference)}>{text("แจ้งปัญหาเกี่ยวกับที่พักนี้","Report a problem with this property")}</button>}
        </aside>
        {ready ? <div className="vc-property-main">
          <PropertyMedia qr={reference} mode="public" fallbackCover={villa.photoUrl}/>
          {villa.propertyDetails&&<PropertyDetails details={villa.propertyDetails} showCounts={false}/>}
          {villa.basicVerificationNotice&&<p className="verification-reminder">{villa.basicVerificationNotice}</p>}
          <details className="vc-property-dates"><summary>{text("วันที่ตรวจและรหัสอ้างอิง","Review dates and reference")}</summary>
            {events.map(([label,value])=><p key={label}>{label} · <time dateTime={value}>{dateLabel(value)}</time></p>)}
            <p>{text("รหัสอ้างอิง","Reference")} · {reference}</p>
          </details>
          <section className="vc-payment-information"><h2>{text("ข้อมูลติดต่อและบัญชีรับเงิน","Contact and receiving account")}</h2>
            <p>{text("เบอร์โทรและเลขบัญชีเต็มถูกปกปิด คุณสามารถเทียบเลขบัญชีที่ได้รับจากผู้ให้เช่ากับทะเบียนได้","Full phone and account numbers are hidden. You can compare the account number supplied by the host with the registry.")}</p>
          </section>
          <Reviews key={reference} qr={reference} mode="public"/>
        </div> : <p>{text("ขอ QR ปัจจุบันจากที่พัก หรือค้นหาชื่อที่พักในทะเบียน","Ask the property for its current QR or look it up by name in the directory.")}</p>}
      </div>}
    </div>
    {ready && !loading && !error && <div className="vc-property-mobile-action"><button className="primary-button" onClick={compare}>{text("เทียบเลขบัญชีที่ได้รับ","Compare the account number")}</button></div>}
  </main>;
}
