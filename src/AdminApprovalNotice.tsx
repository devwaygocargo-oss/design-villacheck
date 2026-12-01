import {useEffect, useState} from "react";
import {api} from "./api";
import Icon from "./Icon";
import type {MerchantVilla} from "./merchantStore";
import type {Page} from "./prototype";
import {formatDate} from "./locale";
import {useUiLanguage} from "./uiLanguage";
import {provinceName} from "../server/thai-provinces.mjs";

type Notice = {id:string; type:string; result:string; createdAt:string; status:string};

export default function StaffOverview({villas, finance, showNotifications, go}: {
  villas: MerchantVilla[]; finance:boolean; showNotifications:boolean; go:(page:Page,item?:string)=>void;
}) {
  const {locale} = useUiLanguage();
  const en = locale === "en";
  const [open, setOpen] = useState(false), [attempt, setAttempt] = useState(0);
  const [notices, setNotices] = useState<Notice[] | null>(null), [error, setError] = useState(false);
  useEffect(() => {
    if (!showNotifications || !open) return;
    let active = true;
    setError(false);
    void api<{notifications:Notice[]}>("/admin/owner-notifications").then(data => {
      if (active) setNotices(data.notifications);
    }).catch(() => {if(active) setError(true);});
    return () => {active = false;};
  }, [open, attempt, showNotifications]);

  const pending = villas.filter(villa => villa.status === "pending");
  const count = (value:number) => value.toLocaleString(en ? "en-GB" : "th-TH");
  return <div className="ops-overview">
    <div className="ops-desk">
      <section className="ops-inbox" aria-labelledby="ops-queue-title">
        <div className="ops-section-title"><span className="ops-section-symbol"><Icon name="files" size={22}/></span>
          <h2 id="ops-queue-title">{en ? "Properties awaiting review" : "ที่พักที่รอตรวจเอกสาร"}</h2><span className="ops-count">{count(pending.length)}</span></div>
        {pending.length ? <ul className="ops-inbox-list">{pending.slice(0,3).map(villa =>
          <li key={villa.id}><button type="button" onClick={() => go("admin-pending-villas", villa.id)}>
            <div><strong>{en && villa.nameEn ? villa.nameEn : villa.name}</strong>
              <small>{[provinceName(villa.province, locale), villa.merchant].filter(Boolean).join(" · ")}</small></div>
            <Icon name="chevron-right" size={17}/>
          </button></li>
        )}</ul> : <p className="ops-empty-line"><Icon name="check" size={18}/>{en ? "No properties are waiting for review." : "ตอนนี้ไม่มีที่พักค้างในคิว"}</p>}
        <button className="primary-button ops-primary" type="button" onClick={() => go("admin-pending-villas")}>{en ? "Open document queue" : "เปิดคิวตรวจเอกสาร"}<Icon name="arrow" size={16}/></button>
      </section>
      <section className="ops-registry-summary" aria-labelledby="ops-registry-title">
        <h2 id="ops-registry-title">{en ? "Property registry" : "สถานะทะเบียนที่พัก"}</h2>
        <dl><div><dt>{en ? "Properties on record" : "ที่พักในทะเบียน"}</dt><dd>{count(villas.length)}</dd></div>
          <div><dt>{en ? "Active QR codes" : "QR ที่ใช้งานได้"}</dt><dd>{count(villas.filter(villa => villa.qrStatus === "ACTIVE").length)}</dd></div>
          {finance && <div><dt>{en ? "Properties awaiting payment" : "ที่พักที่รอชำระเงิน"}</dt><dd>{count(villas.filter(villa => villa.paymentPending).length)}</dd></div>}
        </dl>
        <button className="ops-text-button" type="button" onClick={() => go("admin-villas")}>{en ? "View property registry" : "ดูทะเบียนที่พักทั้งหมด"}<Icon name="arrow" size={15}/></button>
      </section>
    </div>
    {showNotifications && <details className="ops-disclosure admin-approval-notice" onToggle={event => setOpen(event.currentTarget.open)}>
      <summary><Icon name="mail" size={18}/>{en ? "Company owner notification log" : "บันทึกการแจ้งเจ้าของกิจการ"}<Icon name="chevron-down" size={16}/></summary>
      <div className="ops-disclosure-body">{error ? <div role="alert"><p>{en ? "Could not load notifications." : "โหลดบันทึกการแจ้งไม่สำเร็จ"}</p><button type="button" onClick={() => setAttempt(n => n + 1)}>{en ? "Try again" : "ลองอีกครั้ง"}</button></div>
        : notices === null ? <p role="status">{en ? "Loading notifications…" : "กำลังโหลดบันทึก…"}</p> : notices.length ? <>
          <p>{en ? "Recorded in the system. External delivery depends on the owner's channel settings." : "รายการนี้บันทึกในระบบ การส่งภายนอกขึ้นอยู่กับการตั้งค่าช่องทางเจ้าของกิจการ"}</p>
          <ul>{notices.slice(0,10).map(notice => <li key={notice.id}>{notice.type} · {notice.result} · {formatDate(notice.createdAt, {dateStyle:"medium", timeStyle:"short"})}</li>)}</ul>
        </> : <p>{en ? "No notifications recorded." : "ยังไม่มีบันทึกการแจ้ง"}</p>}</div>
    </details>}
  </div>;
}
