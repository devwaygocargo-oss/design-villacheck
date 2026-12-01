import type {ReactNode} from "react";
import {useUiLanguage} from "./uiLanguage";
import "./property-trust.css";

export type TrustRecord = {status: "VERIFIED" | "PENDING" | "REGISTERED" | "NO_DATA" | "INACTIVE"; checkedAt: string | null};
export type TrustSummary = {qr: TrustRecord; owner: TrustRecord; bank: TrustRecord};
const fields = ["qr","owner","bank"] as const;
const names = {th:{qr:"QR ที่พัก",owner:"เจ้าของที่พัก",bank:"บัญชีรับเงิน"},en:{qr:"Property QR",owner:"Property owner",bank:"Receiving account"}};
const states = {
  th:{VERIFIED:"ยืนยันแล้ว",PENDING:"รอตรวจ",REGISTERED:"ลงทะเบียนแล้ว · รอยืนยัน",NO_DATA:"ไม่มีข้อมูล",INACTIVE:"ใช้ไม่ได้"},
  en:{VERIFIED:"Verified",PENDING:"Pending review",REGISTERED:"On file · awaiting verification",NO_DATA:"No evidence",INACTIVE:"Inactive"},
};

export default function PropertyTrust({summary, compact=false, action}: {summary?:TrustSummary; compact?:boolean; action?:(field:keyof TrustSummary)=>ReactNode}) {
  const {locale} = useUiLanguage();
  const en = locale === "en";
  const count = fields.filter(key => summary?.[key]?.status === "VERIFIED").length;
  return <section className={`property-trust${compact ? " property-trust-compact" : ""}`} aria-label={en?"Verification before payment":"ผลตรวจก่อนโอน"}>
    <div className="property-trust-head">{compact ? <strong>{en?"Checks":"ผลตรวจ"}</strong> : <h2>{en?"Verification before payment":"ผลตรวจก่อนโอน"}</h2>}
      <span>{en?`${count} of 3 verified`:`ยืนยันแล้ว ${count} จาก 3`}</span></div>
    <ul>{fields.map(key => {
      const record=summary?.[key], status=record?.status ?? "NO_DATA";
      const timestamp=record?.checkedAt ? new Date(record.checkedAt) : null;
      const hasDate=timestamp && Number.isFinite(timestamp.getTime());
      const label=key==="qr" && status==="VERIFIED" ? (en?"Active":"ใช้งานได้") : states[locale][status];
      return <li key={key} data-trust-field={key} data-state={status}>
        <span className="property-trust-label">{names[locale][key]}</span><span className="property-trust-state">{label}</span>
        {hasDate ? <time dateTime={record!.checkedAt!}>{en?"Checked":"ตรวจเมื่อ"} {timestamp.toLocaleDateString(en?"en-GB":"th-TH",{timeZone:"Asia/Bangkok",day:"numeric",month:"short",year:"numeric"})}</time> : !compact && <small>{en?"No check date on record":"ยังไม่มีวันที่ตรวจ"}</small>}
        {action && <div className="trust-row-action">{action(key)}</div>}
      </li>;
    })}</ul>
  </section>;
}
