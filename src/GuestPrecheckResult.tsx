import {useEffect, useId, useRef, useState} from "react";
import type {CheckProperty} from "./PropertySearchSelect";
import type {Page} from "./prototype";
import {publicVillaHref} from "./qrReference";
import {useUiLanguage} from "./uiLanguage";

export type CheckKind = "account" | "phone";
export type GuestProperty = CheckProperty & {isDemo?:boolean};
export type Comparison = {outcome: "MATCH" | "MISMATCH" | "NO_DATA"; kind: CheckKind; property: GuestProperty; ending: string; at: number};
type IconName = "back" | "close" | "property" | "shield" | "check" | "alert" | "minus" | "clock" | "flag" | "file";
const paths: Record<IconName,string> = {
  back: "M15 5l-7 7 7 7", close: "m6 6 12 12M18 6 6 18",
  property: "m3 10 9-7 9 7M5 9v11h14V9M10 20v-6h4v6",
  shield: "m12 3 8 3v6c0 5-8 9-8 9s-8-4-8-9V6l8-3Zm-3 9 2 2 4-5",
  check: "m5 12 4 4L19 6", alert: "m12 3 10 17H2L12 3Zm0 6v4m0 3v.1",
  minus: "M5 12h14", clock: "M12 8v5l3 2M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0Z",
  flag: "M5 21V4m0 1h14l-3 4 3 4H5", file: "M6 3h9l4 4v14H6V3Zm8 1v4h4M9 13h7m-7 4h5",
};
export function CheckIcon({name}: {name: IconName}) {
  return <svg className="guest-check-icon" aria-hidden="true" focusable="false" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d={paths[name]}/></svg>;
}

export default function GuestPrecheckResult({check,go,edit}: {
  check: Comparison; go: (page:Page,item?:string)=>void; edit: (kind:CheckKind)=>void;
}) {
  const {locale}=useUiLanguage(), en=locale==="en", t=(th:string,english:string)=>en?english:th;
  const {property,kind,outcome}=check, account=kind==="account", match=outcome==="MATCH", mismatch=outcome==="MISMATCH";
  const propertyName=en&&property.nameEn?property.nameEn:property.name;
  const name=property.isDemo?`${propertyName} (${t("ข้อมูลสาธิต","demo property")})`:propertyName;
  const nextKind=account?"phone":"account", id=useId(), heading=useRef<HTMLHeadingElement>(null);
  const [notice,setNotice]=useState<"copied"|"failed"|"saved"|null>(null),[copyLink,setCopyLink]=useState(""),[exporting,setExporting]=useState(false);
  useEffect(()=>{heading.current?.focus();},[]);
  const title=match?t("ตรงกับทะเบียน","Registry match"):mismatch?t("ไม่ตรงกับทะเบียน","Registry mismatch"):t("ยังเทียบไม่ได้","Unable to compare");
  const numberLabel=account?t("เลขบัญชีที่คุณกรอก","Account number you entered"):t("เบอร์โทรที่คุณกรอก","Phone number you entered");
  const description=match
    ? account?t(`เลขบัญชีที่คุณกรอกตรงกับข้อมูลของ ${name} ในทะเบียน VillaCheck`,`The account number you entered matches the VillaCheck record for ${name}.`):t(`เบอร์โทรที่คุณกรอกตรงกับข้อมูลของ ${name} ในทะเบียน VillaCheck`,`The phone number you entered matches the VillaCheck record for ${name}.`)
    : mismatch
      ? account?t(`เลขบัญชีที่คุณกรอกต่างจากข้อมูลของ ${name} ในทะเบียน VillaCheck`,`The account number you entered differs from the VillaCheck record for ${name}.`):t(`เบอร์โทรที่คุณกรอกต่างจากข้อมูลของ ${name} ในทะเบียน VillaCheck`,`The phone number you entered differs from the VillaCheck record for ${name}.`)
      : account?t(`ขณะนี้ทะเบียนไม่มีข้อมูลบัญชีรับเงินที่ใช้เปรียบเทียบได้สำหรับ ${name}`,`No comparable payment account record is available for ${name} right now.`):t(`ขณะนี้ทะเบียนไม่มีข้อมูลเบอร์โทรที่ใช้เปรียบเทียบได้สำหรับ ${name}`,`No comparable phone record is available for ${name} right now.`);
  const disclaimer=t("ผลนี้เป็นการเทียบตัวเลข ณ เวลาที่ตรวจ การจองและการชำระเงินไม่ได้รับการรับประกันจาก VillaCheck",
    "This result compares the numbers at the time of the check. VillaCheck does not guarantee bookings or payments.");
  async function saveImage(){
    if(exporting)return;setExporting(true);setNotice(null);
    try{
      const {downloadComparisonImage}=await import("./guestPrecheckReceipt");
      await downloadComparisonImage({description,numberLabel,ending:check.ending,at:check.at,locale,title,disclaimer});
      setNotice("saved");
    }catch{setNotice("failed");}finally{setExporting(false);}
  }
  async function shareProperty(){
    const url=new URL(publicVillaHref(property.qr,property.name),window.location.origin).href;
    setNotice(null);setCopyLink("");
    if(navigator.share){
      try{await navigator.share({title:name,url});return;}catch(e){if(e instanceof Error&&e.name==="AbortError")return;}
    }
    try{await navigator.clipboard.writeText(url);setNotice("copied");}
    catch{setCopyLink(url);}
  }
  return <section className={`guest-precheck guest-check-result guest-check-${outcome.toLowerCase()}`} aria-labelledby={id}>
    <header className="guest-check-top"><button className="guest-check-back" aria-label={t("กลับไปกรอกข้อมูล","Back to the comparison form")} onClick={()=>edit(kind)}><CheckIcon name="close"/></button><span>{t("ผลการเทียบ","Comparison result")}</span></header>
    <div className="guest-check-body">
      <div className="guest-result-intro">
        <span className="guest-result-symbol"><CheckIcon name={match?"check":mismatch?"alert":"minus"}/></span>
        <h1 tabIndex={-1} ref={heading} id={id}>{title}{mismatch&&<><br/>{t("อย่าเพิ่งโอน","Pause the transfer")}</>}</h1>
        <p>{description}</p>
      </div>
      {outcome!=="NO_DATA"&&<dl className="guest-check-number"><dt>{numberLabel}</dt><dd dir="ltr">•••• {check.ending}</dd></dl>}
      {match&&<aside className="guest-result-note"><CheckIcon name="clock"/><div><h2>{t("ควรรู้ก่อนโอน","Before paying")}</h2><p>{account
        ?t("การเทียบเลขอย่างเดียวไม่ยืนยันว่าเจ้าของบัญชีคือคนที่คุณกำลังคุยด้วย","A number match alone cannot confirm that the person messaging you owns the account.")
        :t("การเทียบเบอร์อย่างเดียวไม่ยืนยันว่าผู้ติดต่อมีสิทธิ์รับจองหรือรับเงิน","A phone match alone cannot confirm that the contact is authorised to take bookings or payments.")}</p></div></aside>}
      <section className="guest-result-list"><h2>{match?t("เช็กลิสต์ก่อนกดโอน","Before you transfer"):mismatch?t("ทำต่ออย่างไร","What to do next"):t("ทางเลือกของคุณ","Your next steps")}</h2>
        <ul>{(match?[
          t("ยืนยันชื่อผู้รับเงิน ยอดเงิน และวันเข้าพักกับที่พัก","Confirm the recipient name, amount and dates with the property."),
          t("ติดต่อผ่านช่องทางที่ตรวจสอบกับที่พักได้","Use a contact channel you can verify with the property."),
          t("เก็บรายละเอียดการจองและการสนทนาไว้","Keep the booking details and conversation."),
        ]:mismatch?[
          t("พักการชำระเงิน แล้วติดต่อที่พักผ่านช่องทางที่ตรวจสอบได้","Pause payment and contact the property through a channel you can verify."),
          t("ตรวจเลขที่ได้รับอีกครั้ง หากยังต่างกันให้แจ้งทีมงาน","Recheck the number you received. Report the discrepancy if it remains."),
        ]:[
          account?t("หากมีเบอร์โทรของที่พัก ลองเทียบเบอร์แทน","If you have the property’s phone number, compare it instead."):t("หากมีเลขบัญชีของที่พัก ลองเทียบเลขบัญชีแทน","If you have the property’s account number, compare it instead."),
          t("ขอช่องทางติดต่อและรายละเอียดการรับเงินจากที่พักก่อนชำระ","Confirm contact and payment details with the property before paying."),
        ]).map(line=><li key={line}><CheckIcon name={match?"check":"minus"}/><span>{line}</span></li>)}</ul>
      </section>
      <p className="guest-result-disclaimer">{disclaimer}</p>
    </div>
    <div className="guest-check-actions">
      {match?<><button type="button" className="guest-check-primary" onClick={()=>go("detail",property.qr)}>{t("เสร็จสิ้น · กลับหน้าที่พัก","Done · Back to property")}</button>
        <button type="button" className="guest-check-secondary" disabled={exporting} onClick={()=>void saveImage()}><CheckIcon name="file"/>{t("บันทึกผลเป็นรูปภาพ","Save result as an image")}</button></>
      :mismatch?<><button type="button" className="guest-check-primary" onClick={()=>go("villa-report",property.qr)}><CheckIcon name="flag"/>{t("แจ้งเบาะแสให้ทีมงาน","Report the discrepancy")}</button>
        <button type="button" className="guest-check-secondary" onClick={()=>go("detail",property.qr)}>{t("ดูข้อมูลติดต่อในหน้าที่พัก","View the property’s contact details")}</button></>
      :<><button type="button" className="guest-check-primary" onClick={()=>edit(nextKind)}>{account?t("เทียบด้วยเบอร์โทรแทน","Compare a phone number instead"):t("เทียบด้วยเลขบัญชีแทน","Compare an account number instead")}</button>
        <button type="button" className="guest-check-secondary" onClick={()=>void shareProperty()}>{t("ส่งลิงก์หน้าที่พัก","Share the property link")}</button></>}
      {copyLink&&<label className="guest-check-copy">{t("คัดลอกลิงก์นี้เพื่อส่งให้ที่พัก","Copy this link to share with the property")}<input className="standalone-field" readOnly value={copyLink} onFocus={e=>e.currentTarget.select()}/></label>}
      {notice&&<p role="status">{notice==="copied"?t("คัดลอกลิงก์หน้าที่พักแล้ว","Property link copied."):notice==="saved"?t("เตรียมรูปผลการเทียบให้ดาวน์โหลดแล้ว","Your result image is ready to download."):t("บันทึกรูปไม่ได้ กรุณาลองอีกครั้ง","Unable to save the image. Please try again.")}</p>}
      <button type="button" className="guest-check-link" onClick={()=>go("login","precheck:"+property.qr)}>{t("เข้าสู่ระบบเพื่อตรวจอีกครั้งและเก็บประวัติ","Sign in to check again and save your history")}</button>
    </div>
  </section>;
}
