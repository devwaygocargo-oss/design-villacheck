import {uiText,useUiLanguage} from "./uiLanguage";
import PendingVilla from "./PendingVillaReview";
import { useEffect, useRef, useState } from "react";
import { api, currentAccount, ApiError } from "./api";
import { PortalShell, type Page } from "./prototype";
import type { MerchantVilla, Store } from "./merchantStore";
import OwnerVerification from "./OwnerVerification";
import VillaPagination from "./VillaPagination";
import { usePackages } from "./packagePlans";

function queueSelection() {
  const params=new URLSearchParams(typeof window==="undefined"?"":window.location.hash.slice(1));
  return {villa:params.get("item")||"",document:params.get("doc")||""};
}

export default function AdminPendingVillas({go}:{go:(page:Page,item?:string)=>void}) {
  const {locale}=useUiLanguage();
  const [permissions,setPermissions]=useState<string[]>([]);
  const {plans,error:packageError}=usePackages(permissions.includes("packages.configure"));
  const [query,setQuery]=useState(""),[selection,setSelection]=useState(queueSelection);
  const [documentBusy,setDocumentBusy]=useState(false);
  const [villas,setVillas]=useState<MerchantVilla[]>([]);
  const [loading,setLoading]=useState(true),[busy,setBusy]=useState(false),[message,setMessage]=useState("");
  const working=useRef(false);
  const [mediaRevision,setMediaRevision]=useState(0);
  const search=query.trim().toLocaleLowerCase();
  const visible=villas.filter(v=>[v.name,v.nameEn,v.province,v.merchant,v.email,v.qr,v.package,v.packageId].some(value=>typeof value==="string"&&value.toLocaleLowerCase().includes(search)));
  const selectedVilla=selection.villa?visible.find(v=>v.id===selection.villa):visible[0];
  const changeSelection=(villa:string,document="")=>{
    setSelection({villa,document});
    const url=new URL(window.location.href),params=new URLSearchParams(url.hash.slice(1));
    if(!["admin-pending-villas","admin-owner-verification"].includes(params.get("page")||""))return;
    if(villa)params.set("item",villa);else params.delete("item");
    if(document)params.set("doc",document);else params.delete("doc");
    url.hash=params.toString();
    window.history.replaceState(window.history.state,"",url);
  };
  useEffect(()=>{
    const restore=()=>{setQuery("");setMessage("");setSelection(queueSelection());};
    window.addEventListener("hashchange",restore);window.addEventListener("popstate",restore);
    return()=>{window.removeEventListener("hashchange",restore);window.removeEventListener("popstate",restore);};
  },[]);
  useEffect(()=>{
    let active=true,fetching=false;
    const load=async()=>{if(fetching||working.current)return;fetching=true;try{
      const [state,account]=await Promise.all([api<Store>("/state"),currentAccount()]);
      if(active&&!working.current){setPermissions(account.role==="admin"?account.businessPermissions??[]:[]);setVillas(state.villas.filter(v=>!v.archived&&v.status==="pending"));}
    }catch(e){if(active){setPermissions([]);if(e instanceof ApiError&&e.status===401)go("admin-login");else setMessage(e instanceof Error?e.message:"โหลดรายการไม่สำเร็จ");}}
    finally{fetching=false;if(active)setLoading(false);}};
    void load();const timer=window.setInterval(()=>void load(),10000);return()=>{active=false;clearInterval(timer);};
  },[mediaRevision]);
  const review=async(villa:MerchantVilla,status:string,reason:string,level:string)=>{
    if(working.current)return;
    if(["changes","rejected"].includes(status)&&!reason.trim()){setMessage("กรุณาระบุเหตุผลขอแก้ไขหรือไม่อนุมัติ");return;}
    working.current=true;setBusy(true);setMessage("");
    try{await currentAccount();const result=await api<{villas:MerchantVilla[]}>(`/villas/${villa.id}/review`,{status,reason,verificationLevel:level,expectedReviewId:villa.reviewRequest?.id??null});
      const remaining=result.villas.filter(v=>!v.archived&&v.status==="pending");
      if(!remaining.some(v=>v.id===villa.id)){const index=visible.findIndex(v=>v.id===villa.id),next=visible[index+1]||visible[index-1];changeSelection(next?.id||"");}
      setVillas(remaining);setMessage(status==="approved"?`อนุมัติ ${villa.name} แล้ว`:`บันทึกผลตรวจสอบ ${villa.name} แล้ว`);
    }catch(e){setMessage(e instanceof Error?e.message:"บันทึกผลตรวจสอบไม่สำเร็จ");}
    finally{working.current=false;setBusy(false);}
  };
  return <PortalShell role="Admin" page="admin-pending-villas" go={go}><div className="portal-head"><div><h1>{locale==="en"?"Properties awaiting review":"ที่พักรอตรวจสอบ"}</h1><p>{locale==="en"?"Select a property and review its files one at a time. Record the property decision after reviewing the evidence.":"เลือกที่พักแล้วตรวจเอกสารทีละฉบับ เมื่อพิจารณาหลักฐานครบแล้วจึงบันทึกผลของที่พักทั้งหลัง"}</p></div><button className="outline-button" onClick={()=>go("admin-approved-villas")}>{uiText("ดู Villa ที่อนุมัติแล้ว")}</button></div>
    <details className="merchant-panel pending-review-help"><summary>{locale==="en"?"Review criteria and owner verification":"เกณฑ์การตรวจและยืนยันเจ้าของบ้าน"}</summary><p>{uiText("Basic Verify ไม่ต้องยืนยันเจ้าของบ้าน ส่วนแพ็กเกจ 1,990 ขึ้นไปตรวจหลักฐานเจ้าของบ้านในหน้านี้ เมื่อ Villa ผ่านอนุมัติและมีแพ็กเกจที่ใช้งานอยู่")}</p><div className="button-row"><button type="button" onClick={()=>document.getElementById("pending-villa-review")?.scrollIntoView({behavior:"smooth"})}>{uiText("รายการ Villa รออนุมัติ")}</button><button type="button" onClick={()=>document.getElementById("owner-verification-review")?.scrollIntoView({behavior:"smooth"})}>{uiText("ตรวจยืนยันเจ้าของบ้าน · 1,990 ขึ้นไป")}</button></div></details>
    <section id="pending-villa-review" aria-label={uiText("รายการ Villa รออนุมัติ")}>
    <h2>{locale==="en"?"Document review queue":"คิวตรวจเอกสารที่พัก"}</h2>
    <label className="pending-villa-search">{uiText("ค้นหา Villa / Merchant / แพ็กเกจ")}<input type="search" disabled={busy||documentBusy} value={query} onChange={e=>{setQuery(e.target.value);setMessage("");changeSelection("")}} placeholder={uiText("ชื่อที่พัก จังหวัด หรือแพ็กเกจ")}/></label>
    {message&&!selectedVilla&&<p role="status" className="form-message">{uiText(message)}</p>}
    <p role="status">{loading?uiText("กำลังโหลดรายการ…"):uiText(`รออนุมัติ ${villas.length} รายการ · แสดง ${visible.length} รายการ`)}</p>
    {!loading&&!visible.length&&<section className="merchant-panel">{search?uiText("ไม่พบ Villa ที่ตรงกับการค้นหา"):uiText("ไม่มี Villa รออนุมัติ")}</section>}
    {!loading&&selection.villa&&!selectedVilla&&<div className="form-message" role="status"><p>{locale==="en"?"This property is no longer in the pending queue.":"ที่พักที่เลือกไม่ได้อยู่ในคิวรอตรวจแล้ว"}</p><button type="button" onClick={()=>changeSelection("")}>{locale==="en"?"View remaining work":"ดูงานค้างที่เหลือ"}</button></div>}
    {selectedVilla&&<VillaPagination items={visible} selectedId={selectedVilla.id} onSelect={id=>{setMessage("");changeSelection(id)}} disabled={busy||documentBusy} label={uiText("รายการ Villa รออนุมัติ")}/>}
    {selectedVilla&&<PendingVilla key={`${selectedVilla.id}:${selectedVilla.reviewRequest?.id||"legacy"}`} villa={selectedVilla} busy={busy||documentBusy} onReview={review} plan={plans.find(p=>p.id===selectedVilla.packageId)} packageError={packageError} go={go} feedback={message}
      canSeePayments={permissions.includes("payments.review")} documentId={selection.document} onDocumentSelect={id=>changeSelection(selectedVilla.id,id)} onDocumentBusy={setDocumentBusy} onMediaChanged={()=>setMediaRevision(value=>value+1)}/>}
    </section>
    <div id="owner-verification-review"><OwnerVerification admin paginate/></div>
  </PortalShell>;
}
