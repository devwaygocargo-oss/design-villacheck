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

export default function PropertyTrust({summary, variant="full", action}: {
  summary?:TrustSummary;
  variant?:"full"|"compact"|"overview";
  action?:(field:keyof TrustSummary)=>ReactNode;
}) {
  const {locale} = useUiLanguage();
  const en = locale === "en";
  const compact = variant === "compact";
  const overview = variant === "overview";
  const heading = en ? "Verification before payment" : "ผลตรวจก่อนโอน";
  const count = fields.filter(key => summary?.[key]?.status === "VERIFIED").length;
  const coverage = en ? count + " of 3 verified" : "ยืนยันแล้ว " + count + " จาก 3";
  return <section className={"property-trust" + (variant === "full" ? "" : " property-trust-" + variant)} aria-label={heading}>
    <div className="property-trust-head">{compact ? <strong>{en?"Checks":"ผลตรวจ"}</strong> : <h2>{heading}</h2>}
      <span>{overview && !summary ? (en?"No recorded checks":"ยังไม่มีผลตรวจ") : coverage}</span></div>
    <ul>{(overview ? (["qr","bank","owner"] as const) : fields).map(key => {
      const record=summary?.[key], status=record?.status ?? "NO_DATA";
      const timestamp=!overview && record?.checkedAt ? new Date(record.checkedAt) : null;
      const hasDate=timestamp && Number.isFinite(timestamp.getTime());
      const label=key==="qr" && status==="VERIFIED" ? (en?"Active":"ใช้งานได้")
        : overview && status==="REGISTERED" ? (en?"Awaiting verification":"รอยืนยัน")
        : states[locale][status];
      return <li key={key} data-trust-field={key} data-state={status}>
        <span className="property-trust-label">{names[locale][key]}</span><span className="property-trust-state">{label}</span>
        {hasDate ? <time dateTime={record!.checkedAt!}>{en?"Checked":"ตรวจเมื่อ"} {timestamp.toLocaleDateString(en?"en-GB":"th-TH",{timeZone:"Asia/Bangkok",day:"numeric",month:"short",year:"numeric"})}</time> : variant === "full" && <small>{en?"No check date on record":"ยังไม่มีวันที่ตรวจ"}</small>}
        {action && <div className="trust-row-action">{action(key)}</div>}
      </li>;
    })}</ul>
  </section>;
}
