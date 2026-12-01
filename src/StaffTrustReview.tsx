import {useCallback, useEffect, useId, useRef, useState} from "react";
import {api, ApiError} from "./api";
import {useReleaseConfiguration} from "./BusinessReadiness";
import Icon from "./Icon";
import OwnerVerification from "./OwnerVerification";
import {useWorkspacePermissions} from "./PortalShell";
import PropertyTrust, {type TrustSummary} from "./PropertyTrust";
import RegistryBankVerification from "./RegistryBankVerification";
import type {Page} from "./prototype";
import {propertyName} from "./propertyNames";
import {onPublicVillaRefresh} from "./publicVillaRefresh";
import {publicVillaHref} from "./qrReference";
import {provinceName} from "../server/thai-provinces.mjs";
import {useUiLanguage} from "./uiLanguage";

type Property = {id:string; qr:string; name:string; nameEn?:string; province:string; isDemo?:boolean};
type PublicCheck = {valid:boolean; qr:string; trustSummary?:TrustSummary; ownerVerificationRequired?:boolean};
type Go = (page: Page, item?: string) => void;
type Panel = "owner" | "bank";

function TrustCase({villa,go}: {villa:Property;go:Go}) {
  const {locale} = useUiLanguage(), en = locale === "en";
  const {config} = useReleaseConfiguration();
  const permissions = useWorkspacePermissions();
  const [snapshot,setSnapshot] = useState<PublicCheck | null>(null);
  const [issue,setIssue] = useState<"unavailable" | "network" | null>(null);
  const [loading,setLoading] = useState(true), [revision, setRevision] = useState(0);
  const [panel,setPanel] = useState<Panel | null>(null);
  const panelId = useId(), evidence = useRef<HTMLDivElement>(null);
  const refresh = useCallback(() => setRevision(value => value + 1), []);
  useEffect(() => {
    window.addEventListener("focus",refresh);
    return () => window.removeEventListener("focus",refresh);
  }, [refresh]);
  useEffect(() => {
    let live = true;
    const request = new AbortController();
    const timeout = window.setTimeout(() => request.abort(),15000);
    setLoading(true);
    void api<PublicCheck>("/public/qr/" + encodeURIComponent(villa.qr),undefined,{signal:request.signal}).then(value => {
      if (!live) return;
      if (!value.valid || !value.trustSummary) {setSnapshot(null); setPanel(null); setIssue("unavailable"); return;}
      setSnapshot(value); setIssue(null);
    }).catch(error => {
      if (!live) return;
      if (error instanceof ApiError && [403,404].includes(error.status)) {setSnapshot(null); setPanel(null); setIssue("unavailable");}
      else setIssue("network");
    }).finally(() => {window.clearTimeout(timeout); if (live) setLoading(false);});
    return () => {live=false; window.clearTimeout(timeout); request.abort();};
  }, [villa.qr,revision]);
  useEffect(() => {
    if (!panel || !evidence.current) return;
    evidence.current.focus({preventScroll:true});
    evidence.current.scrollIntoView({block:"nearest",behavior:window.matchMedia("(prefers-reduced-motion: reduce)").matches?"instant":"smooth"});
  }, [panel]);

  const canReviewBank = permissions.includes("bank.manage");
  const canReviewOwner = permissions.includes("kyc.review") && config?.ownerEvidence?.staff.read !== false && snapshot?.ownerVerificationRequired === true;
  const toggle = (field: Panel, label: string) => <button className="ops-text-button" type="button"
    aria-controls={panel===field?panelId:undefined} aria-expanded={panel===field} onClick={()=>setPanel(active=>active===field?null:field)}>
    {label}<Icon name={panel===field?"chevron-down":"chevron-right"} size={16}/>
  </button>;
  function action(field:keyof TrustSummary) {
    if (field==="qr") return permissions.includes("villas.manage") && <button type="button" className="ops-text-button" onClick={()=>go("admin-qr",villa.id)}>
      {en?"Open QR registry":"เปิดทะเบียน QR"}<Icon name="arrow" size={15}/></button>;
    if (field==="bank") return canReviewBank ? toggle("bank",en?"Review receiving account evidence":"ตรวจหลักฐานบัญชีรับเงิน")
      : <span>{en?"The finance team reviews bank evidence.":"ฝ่ายการเงินเป็นผู้ตรวจหลักฐานบัญชี"}</span>;
    if (snapshot?.ownerVerificationRequired===false) return <span>{en?"Basic Verify includes the initial property document check.":"แพ็กเกจ Basic Verify ใช้ผลตรวจเอกสารที่พักเบื้องต้น"}</span>;
    return canReviewOwner ? toggle("owner",en?"Review owner evidence":"ตรวจหลักฐานเจ้าของ")
      : <span>{en?"Owner evidence is reviewed by authorized document staff.":"เจ้าหน้าที่ตรวจเอกสารเป็นผู้พิจารณาหลักฐานเจ้าของ"}</span>;
  }

  return <>
    <section className="ops-owner-panel staff-trust-results" aria-label={en?"Published checks for the selected property":"สถานะที่เผยแพร่ของที่พักที่เลือก"}>
      <div className="staff-trust-case-heading"><div><h2>{propertyName(villa,locale)}</h2><p><Icon name="pin" size={14}/>{provinceName(villa.province,locale)}</p></div>
        <a href={publicVillaHref(villa.qr,villa.nameEn||villa.name)} target="_blank" rel="noopener noreferrer">{en?"View public profile":"ดูหน้าโปรไฟล์สาธารณะ"}<Icon name="arrow-up-right" size={16}/></a>
      </div>
      {issue ? <div className="staff-trust-notice" role="alert"><p>{issue==="unavailable"?(en?"This QR currently has no published record.":"ขณะนี้ QR นี้ไม่มีผลที่เผยแพร่ในทะเบียน"):(en?"Could not read the latest public result.":"โหลดผลที่เผยแพร่ล่าสุดไม่สำเร็จ")}</p>
        <button type="button" className="outline-button" onClick={refresh} disabled={loading}>{en?"Try again":"ลองอีกครั้ง"}</button></div>
        : snapshot?.trustSummary ? <PropertyTrust summary={snapshot.trustSummary} action={action}/>
        : <p role="status">{en?"Loading published checks…":"กำลังโหลดผลตรวจก่อนโอน…"}</p>}
    </section>
    {snapshot && ((panel==="bank" && canReviewBank) || (panel==="owner" && canReviewOwner)) &&
      <div className="staff-trust-evidence" id={panelId} ref={evidence} tabIndex={-1} role="region"
        aria-label={panel==="bank"?(en?"Receiving account evidence":"หลักฐานบัญชีรับเงินของที่พัก"):(en?"Owner evidence":"หลักฐานเจ้าของที่พัก")}>
        {panel==="bank"?<RegistryBankVerification villaId={villa.id} onSaved={refresh}/>:<OwnerVerification admin villaId={villa.id} onSaved={refresh}/>}
      </div>}
  </>;
}

export default function StaffTrustReview({item, go}: {item:string; go:Go}) {
  const {locale} = useUiLanguage(), en = locale === "en";
  const [rows,setRows] = useState<Property[] | null>(null), [failed,setFailed] = useState(false), [attempt,setAttempt] = useState(0);
  useEffect(() => {
    let live=true, sequence=0;
    const load=()=>{
      const current=++sequence;
      void api<{villas:Property[]}>("/public/villas?view=selector").then(({villas})=>{
        if (live && current===sequence) {setRows(villas); setFailed(false);}
      }).catch(()=>{if(live && current===sequence)setFailed(true);});
    };
    load();
    const unsubscribe=onPublicVillaRefresh(load);
    return ()=>{live=false;unsubscribe();};
  },[attempt]);
  const selected=rows?.find(row=>row.id===item);
  return <div className="staff-trust-workspace">
    <div className="portal-head"><div><h1>{en?"Pre-payment checks":"ผลตรวจก่อนโอน"}</h1>
      <p>{en?"Select a published property to see the guest’s result and open the evidence behind each check.":"เลือกที่พักที่เผยแพร่แล้ว เพื่อดูผลเดียวกับที่ผู้จองเห็นและเปิดตรวจหลักฐานแต่ละเรื่อง"}</p></div></div>
    <div className="staff-trust-picker">
      {failed&&<div role="alert">{en?"Could not update the registry.":"อัปเดตทะเบียนที่พักไม่สำเร็จ"} <button type="button" className="ops-text-button" onClick={()=>setAttempt(n=>n+1)}>{en?"Try again":"ลองอีกครั้ง"}</button></div>}
      {rows===null?(!failed&&<p role="status">{en?"Loading the registry…":"กำลังโหลดทะเบียนที่พัก…"}</p>):
        rows.length?<label>{en?"Published property":"ที่พักในทะเบียน"}<select value={selected?.id??""} onChange={e=>go("admin-property-trust",e.target.value)}>
          <option value="">{en?"Select a property":"เลือกที่พัก"}</option>{rows.map(row=><option value={row.id} key={row.id}>{propertyName(row,locale)} · {provinceName(row.province,locale)}{row.isDemo?(en?" · Demo":" · สาธิต"):""}</option>)}
        </select></label>:<p role="status">{en?"No properties are currently published.":"ยังไม่มีที่พักที่เผยแพร่ในทะเบียน"}</p>}
      <button type="button" className="ops-text-button" onClick={()=>go("admin-pending-villas")}>{en?"Property approval queue":"คิวอนุมัติที่พัก"}<Icon name="arrow" size={15}/></button>
    </div>
    {selected ? <TrustCase key={selected.id+":"+selected.qr} villa={selected} go={go}/> :
      !failed && rows && item && <p className="ops-empty-line" role="status">{en?"The selected property is no longer in the public registry.":"ที่พักที่เลือกไม่ได้อยู่ในรายการเผยแพร่ขณะนี้"}</p>}
  </div>;
}
