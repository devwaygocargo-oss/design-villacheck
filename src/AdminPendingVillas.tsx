import {uiText,useUiLanguage} from "./uiLanguage";
import PendingVilla from "./PendingVillaReview";
import { useCallback, useEffect, useRef, useState } from "react";
import { api, currentAccount, ApiError } from "./api";
import { PortalShell, type Page } from "./prototype";
import type { MerchantVilla, Store } from "./merchantStore";
import Icon from "./Icon";
import OwnerVerification from "./OwnerVerification";
import VillaPagination from "./VillaPagination";
import { usePackages } from "./packagePlans";
import {useSuccessToast} from "./FeedbackToast";

function queueSelection() {
  const params=new URLSearchParams(typeof window==="undefined"?"":window.location.hash.slice(1));
  const document=params.get("doc")||"";
  return {villa:params.get("item")||"",document,propertyQueue:params.get("page")==="admin-pending-villas"||Boolean(document)};
}

export default function AdminPendingVillas({go,ownerVerification=false}:{go:(page:Page,item?:string)=>void;ownerVerification?:boolean}) {
  const {locale}=useUiLanguage();
  const notifySuccess=useSuccessToast();
  const copy=(th:string,en:string)=>locale==="en"?en:th;
  const [permissions,setPermissions]=useState<string[]>([]);
  const {plans,error:packageError}=usePackages(permissions.includes("packages.configure"));
  const [query,setQuery]=useState(""),[selection,setSelection]=useState(queueSelection);
  const [documentBusy,setDocumentBusy]=useState(false);
  const [villas,setVillas]=useState<MerchantVilla[]>([]);
  const [queueStatus,setQueueStatus]=useState<"loading"|"ready"|"error">("loading");
  const [attempt,setAttempt]=useState(0);
  const [busy,setBusy]=useState(false),[message,setMessage]=useState("");
  const working=useRef(false),documentWorking=useRef(false);
  const searchInput=useRef<HTMLInputElement>(null);
  const [mediaRevision,setMediaRevision]=useState(0);
  const locked=busy||documentBusy;
  // Earlier links to the owner route could also select a property document.
  const showOwnerVerification=ownerVerification&&!selection.propertyQueue;
  const search=query.trim().toLocaleLowerCase();
  const visible=villas.filter(v=>[v.name,v.nameEn,v.province,v.merchant,v.email,v.qr,v.package,v.packageId].some(value=>typeof value==="string"&&value.toLocaleLowerCase().includes(search)));
  const selectedVilla=queueStatus==="ready"?(selection.villa?visible.find(v=>v.id===selection.villa):visible[0]):undefined;
  const handleDocumentBusy=useCallback((value:boolean)=>{
    documentWorking.current=value;
    setDocumentBusy(value);
  },[]);
  const changeSelection=(villa:string,document="")=>{
    setSelection({villa,document,propertyQueue:true});
    const url=new URL(window.location.href),params=new URLSearchParams(url.hash.slice(1));
    if(!["admin-pending-villas","admin-owner-verification"].includes(params.get("page")||""))return;
    if(!document)params.set("page","admin-pending-villas");
    if(villa)params.set("item",villa);else params.delete("item");
    if(document)params.set("doc",document);else params.delete("doc");
    url.hash=params.toString();
    window.history.replaceState(window.history.state,"",url);
  };
  useEffect(()=>{
    const restore=()=>{setQuery("");setMessage("");setSelection(queueSelection());};
    window.addEventListener("hashchange",restore);window.addEventListener("popstate",restore);
    window.addEventListener("app-navigation",restore);
    return()=>{
      window.removeEventListener("hashchange",restore);window.removeEventListener("popstate",restore);
      window.removeEventListener("app-navigation",restore);
    };
  },[]);
  useEffect(()=>{
    if(showOwnerVerification){setQueueStatus("loading");setVillas([]);setPermissions([]);return;}
    let active=true,fetching=false;
    const available=()=>active&&!working.current&&!documentWorking.current;
    const load=async()=>{
      if(fetching||!available())return;
      fetching=true;
      try{
        const [state,account]=await Promise.all([api<Store>("/state"),currentAccount()]);
        if(available()){
          setPermissions(account.role==="admin"?account.businessPermissions??[]:[]);
          setVillas(state.villas.filter(v=>!v.archived&&v.status==="pending"));
          setQueueStatus("ready");
        }
      }catch(e){
        if(!available())return;
        setPermissions([]);
        setVillas([]);
        setQueueStatus("error");
        if(e instanceof ApiError&&e.status===401)go("admin-login");
      }finally{fetching=false;}
    };
    void load();const timer=window.setInterval(()=>void load(),10000);return()=>{active=false;clearInterval(timer);};
  },[attempt,mediaRevision,showOwnerVerification]);
  function filterQueue(value:string){
    setQuery(value);
    setMessage("");
    changeSelection("");
  }
  const review=async(villa:MerchantVilla,status:string,reason:string,level:string)=>{
    if(working.current)return;
    if(["changes","rejected"].includes(status)&&!reason.trim()){setMessage("กรุณาระบุเหตุผลขอแก้ไขหรือไม่อนุมัติ");return;}
    working.current=true;setBusy(true);setMessage("");
    try{await currentAccount();const result=await api<{villas:MerchantVilla[]}>(`/villas/${villa.id}/review`,{status,reason,verificationLevel:level,expectedReviewId:villa.reviewRequest?.id??null});
      const remaining=result.villas.filter(v=>!v.archived&&v.status==="pending");
      if(!remaining.some(v=>v.id===villa.id)){const index=visible.findIndex(v=>v.id===villa.id),next=visible[index+1]||visible[index-1];changeSelection(next?.id||"");}
      setVillas(remaining);
      if(status==="approved")notifySuccess(copy("อนุมัติ "+villa.name+" แล้ว",villa.name+" approved."));
      if(status==="changes")notifySuccess(copy("ส่ง "+villa.name+" กลับให้แก้ไขแล้ว","Changes requested for "+villa.name+"."));
      if(status==="rejected")notifySuccess(copy("บันทึกผลไม่อนุมัติ "+villa.name+" แล้ว","Rejection recorded for "+villa.name+"."));
    }catch(e){setMessage(e instanceof Error?e.message:"บันทึกผลตรวจสอบไม่สำเร็จ");}
    finally{working.current=false;setBusy(false);}
  };
  return <PortalShell role="Admin" page={showOwnerVerification?"admin-owner-verification":"admin-pending-villas"} go={go}>
    <div className="portal-head pending-queue-heading">
      <div>
        <h1>{showOwnerVerification?copy("ตรวจยืนยันเจ้าของที่พัก","Review owner verification"):copy("ที่พักรอตรวจสอบ","Properties awaiting review")}</h1>
        {showOwnerVerification&&<p>{copy("ตรวจหลักฐานยืนยันเจ้าของสำหรับที่พักที่อนุมัติแล้ว","Review owner identity evidence for approved properties.")}</p>}
      </div>
    </div>
    <nav className="pending-queue-nav" aria-label={copy("คิวตรวจสอบที่พัก","Property review queues")}>
      <button type="button" className="outline-button" aria-current={showOwnerVerification?undefined:"page"} disabled={locked}
        onClick={()=>{if(showOwnerVerification)go("admin-pending-villas");}}>
        <Icon name="book" size={18}/>{copy("เอกสารที่พัก","Property documents")}
      </button>
      <button type="button" className="outline-button" aria-current={showOwnerVerification?"page":undefined} disabled={locked}
        onClick={()=>{if(!showOwnerVerification)go("admin-owner-verification");}}>
        <Icon name="identity" size={18}/>{copy("ยืนยันเจ้าของที่พัก","Owner verification")}
      </button>
    </nav>
    {showOwnerVerification?<section id="owner-verification-review">
      <details className="pending-review-help">
        <summary>{copy("เกณฑ์การยืนยันเจ้าของที่พัก","Owner verification criteria")}</summary>
        <p>{copy(
          "Basic Verify ไม่ต้องยืนยันเจ้าของบ้าน ส่วนแพ็กเกจ 1,990 ขึ้นไปตรวจหลักฐานเมื่อที่พักผ่านอนุมัติและแพ็กเกจยังใช้งานอยู่",
          "Basic Verify does not require owner identity verification. For packages from THB 1,990, review owner evidence once the property is approved and its package is active.",
        )}</p>
      </details>
      <OwnerVerification admin paginate/>
    </section>:<section id="pending-villa-review" aria-label={uiText("รายการ Villa รออนุมัติ")} aria-busy={queueStatus==="loading"}>
      <div className="pending-queue-picker">
        <div className="pending-queue-picker-heading">
          <h2>{copy("คิวตรวจเอกสารที่พัก","Document review queue")}</h2>
          {queueStatus==="ready"&&<p role="status">
            <span aria-hidden="true">{copy(`แสดง ${visible.length}/${villas.length}`,`Shown ${visible.length}/${villas.length}`)}</span>
            <span className="pending-queue-sr">{copy(
              `รออนุมัติ ${villas.length} รายการ · แสดง ${visible.length} รายการ`,
              `${villas.length} awaiting review · ${visible.length} shown`,
            )}</span>
          </p>}
        </div>
        <div className="pending-queue-filter">
          <label className="pending-villa-search">{uiText("ค้นหา Villa / Merchant / แพ็กเกจ")}
            <input className="standalone-field" ref={searchInput} type="search" disabled={locked||queueStatus!=="ready"} value={query} onChange={e=>filterQueue(e.target.value)} placeholder={uiText("ชื่อที่พัก จังหวัด หรือแพ็กเกจ")}/>
          </label>
          {query&&<button type="button" className="outline-button" disabled={locked||queueStatus!=="ready"} onClick={()=>{filterQueue("");searchInput.current?.focus();}}>
            <Icon name="close" size={16}/>{copy("ล้างตัวกรอง","Clear filter")}
          </button>}
        </div>
        {selectedVilla&&<VillaPagination compact items={visible} selectedId={selectedVilla.id} onSelect={id=>{setMessage("");changeSelection(id)}} disabled={locked} label={uiText("รายการ Villa รออนุมัติ")}/>}
      </div>
      {queueStatus==="loading"&&<p role="status">{copy("กำลังโหลดรายการ…","Loading cases…")}</p>}
      {queueStatus==="error"&&<div className="pending-queue-state">
        <p role="alert">{copy("โหลดคิวตรวจเอกสารไม่สำเร็จ","The document review queue could not be loaded.")}</p>
        <button type="button" className="outline-button" disabled={locked} onClick={()=>{setQueueStatus("loading");setAttempt(value=>value+1);}}>
          {copy("ลองโหลดอีกครั้ง","Retry loading")}
        </button>
      </div>}
      {queueStatus==="ready"&&!visible.length&&<p className="pending-queue-state" role="status">{search
        ?copy("ไม่พบที่พักที่ตรงกับการค้นหา","No properties match your search.")
        :copy("ไม่มีที่พักรอตรวจสอบ","There are no properties awaiting review.")}</p>}
      {queueStatus==="ready"&&selection.villa&&!selectedVilla&&visible.length>0&&<div className="pending-queue-state" role="status">
        <p>{copy("ที่พักที่เลือกไม่ได้อยู่ในคิวรอตรวจแล้ว","This property is no longer in the pending queue.")}</p>
        <button type="button" className="outline-button" disabled={locked} onClick={()=>changeSelection("")}>{copy("ดูงานค้างที่เหลือ","View remaining work")}</button>
      </div>}
      {message&&!selectedVilla&&<p role="alert" className="form-message">{uiText(message)}</p>}
      {selectedVilla&&<PendingVilla key={`${selectedVilla.id}:${selectedVilla.reviewRequest?.id||"legacy"}`} villa={selectedVilla} busy={locked} onReview={review} plan={plans.find(p=>p.id===selectedVilla.packageId)} packageError={packageError} go={go} feedback={message}
        canSeePayments={permissions.includes("payments.review")} documentId={selection.document} onDocumentSelect={id=>changeSelection(selectedVilla.id,id)} onDocumentBusy={handleDocumentBusy} onMediaChanged={()=>setMediaRevision(value=>value+1)}/>}
      <div className="pending-queue-secondary">
        <details className="pending-review-help">
          <summary>{copy("วิธีตรวจเอกสารที่พัก","How to review property documents")}</summary>
          <p>{copy("เลือกที่พัก ตรวจเอกสารและรูปปก แล้วบันทึกผลของที่พักทั้งหลัง","Choose a property, review its documents and cover photo, then record the property decision.")}</p>
        </details>
        <a className="ops-text-button pending-queue-approved" href={locked?undefined:"/admin#page=admin-approved-villas"} aria-disabled={locked||undefined}
          onClick={event=>{
            if(locked){event.preventDefault();return;}
            if(!event.metaKey&&!event.ctrlKey&&!event.altKey&&!event.shiftKey){event.preventDefault();go("admin-approved-villas");}
          }}>
          {uiText("ดู Villa ที่อนุมัติแล้ว")}<Icon name="chevron-right" size={16}/>
        </a>
      </div>
    </section>}
  </PortalShell>;
}
