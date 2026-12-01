import {useCallback, useEffect, useId, useRef, useState} from 'react';
import {useUiLanguage} from './uiLanguage';
import type {Page} from './prototype';
import Icon from './Icon';
import './merchant-overview.css';

type Category='action'|'waiting';
type Item={id:string;kind:string;state:Category;villaId:string|null;villaName:string;villaNameEn:string;documentName:string;reason:string;updatedAt:string|null};
export type MerchantActionSummary={items:Item[];counts:Record<Category,number>};
type RefreshState={phase:'idle'|'loading'|'error';previous?:MerchantActionSummary};

const copy={
 th:{
  title:'การแจ้งเตือนและสิ่งที่ต้องทำ',description:'เลือกดูคำขอที่ต้องแก้ไข หรือติดตามรายการที่ส่งให้ทีมตรวจสอบ',
  action:'ต้องดำเนินการ',waiting:'รอตรวจสอบ',group:'เลือกประเภทงาน',loading:'กำลังโหลดการแจ้งเตือน…',updating:'กำลังอัปเดตรายการ…',
  error:'โหลดการแจ้งเตือนไม่สำเร็จ',stale:'อัปเดตไม่สำเร็จ กำลังแสดงรายการที่โหลดไว้ก่อนหน้า',
  incomplete:'ยังโหลดรายละเอียดของรายการในกลุ่มนี้ได้ไม่ครบ',retry:'ลองอีกครั้ง',refresh:'อัปเดตการแจ้งเตือน',
  clear:'ไม่มีรายการค้างในขณะนี้',clearDetail:'คำขอเอกสารและผลการตรวจสอบจะแสดงที่นี่',
  noAction:'ไม่มีงานที่ต้องดำเนินการ',noWaiting:'ไม่มีรายการรอตรวจสอบ',waitingDetail:'ทีมงานกำลังตรวจเอกสารที่ส่งแล้ว ยังไม่ต้องส่งซ้ำ',
  reason:'ข้อความจากทีมตรวจสอบ',noReason:'ทีมตรวจสอบยังไม่ได้ระบุเหตุผล',
  open:'ดูรายละเอียดและเอกสาร',profile:'ตรวจสอบข้อมูลและเอกสารบัญชี',properties:'ไปที่ที่พักของฉัน',
  kinds:{property_changes:'ขอข้อมูลหรือเอกสารที่พักเพิ่มเติม',property_rejected:'ที่พักยังไม่ผ่านการอนุมัติ',property_pending:'ข้อมูลที่พักอยู่ระหว่างตรวจสอบ',document_changes:'ต้องแก้ไขหรือส่งเอกสารเพิ่มเติม',document_rejected:'เอกสารยังไม่ผ่านการตรวจสอบ',owner_changes:'ขอหลักฐานยืนยันเจ้าของเพิ่มเติม',owner_rejected:'หลักฐานยืนยันเจ้าของยังไม่ผ่าน',owner_pending:'หลักฐานยืนยันเจ้าของอยู่ระหว่างตรวจสอบ',registration_changes:'ขอข้อมูลสมัครผู้ประกอบการเพิ่มเติม',registration_rejected:'เอกสารสมัครผู้ประกอบการยังไม่ผ่าน',registration_pending:'ข้อมูลสมัครผู้ประกอบการอยู่ระหว่างตรวจสอบ'},
 },
 en:{
  title:'Notifications and next steps',description:'Review requests that need changes or follow up on items submitted for review.',
  action:'Action required',waiting:'Awaiting review',group:'Choose a work category',loading:'Loading notifications…',updating:'Updating notifications…',
  error:'Unable to load notifications.',stale:'Refresh failed. The last loaded items are still shown.',
  incomplete:'Details for this category could not be loaded in full.',retry:'Try again',refresh:'Refresh notifications',
  clear:'You have no outstanding items',clearDetail:'Document requests and review updates will appear here.',
  noAction:'No action is required',noWaiting:'No items are awaiting review',waitingDetail:'The team is reviewing your submission. You do not need to send it again.',
  reason:'Message from the review team',noReason:'The review team has not provided a reason.',
  open:'View details and documents',profile:'Review account details and documents',properties:'Go to my properties',
  kinds:{property_changes:'More property details or documents requested',property_rejected:'Property not approved',property_pending:'Property information is under review',document_changes:'Document corrections or additional evidence requested',document_rejected:'Document not accepted',owner_changes:'More ownership verification evidence requested',owner_rejected:'Ownership verification evidence not accepted',owner_pending:'Ownership verification is under review',registration_changes:'More Merchant registration details requested',registration_rejected:'Merchant registration documents not accepted',registration_pending:'Merchant registration is under review'},
 },
};

export default function MerchantOverview({go,summary,onRefresh}:{
 go:(page:Page,item?:string)=>void;summary?:MerchantActionSummary;onRefresh:()=>Promise<void>;
}) {
 const {locale}=useUiLanguage(), t=copy[locale], panelId=useId();
 const [choice,setChoice]=useState<Category|null>(null);
 const [request,setRequest]=useState<RefreshState>({phase:'idle'});
 const inFlight=useRef(false);
 const refresh=useCallback(async()=>{
  if(inFlight.current)return;
  inFlight.current=true;
  setRequest(last=>({phase:'loading',previous:summary??last.previous}));
  try { await onRefresh();setRequest({phase:'idle'}); }
  catch { setRequest(last=>({phase:'error',previous:last.previous})); }
  finally { inFlight.current=false; }
 },[onRefresh,summary]);
 useEffect(()=>{
  const listener=()=>{void refresh();};
  window.addEventListener('focus',listener);
  return ()=>window.removeEventListener('focus',listener);
 },[refresh]);

 const visible=summary??request.previous;
 const selected=choice??(visible&&visible.counts.action===0&&visible.counts.waiting>0?'waiting':'action');
 const items=visible?.items.filter(item=>item.state===selected)??[];
 const loading=request.phase==='loading';
 const empty=visible?.counts.action===0&&visible.counts.waiting===0&&visible.items.length===0;
 const retry=<button type="button" className="outline-button" disabled={loading} onClick={()=>void refresh()}>{t.retry}</button>;

 return <section className="merchant-overview" aria-labelledby="merchant-notifications-title">
  <div className="merchant-overview-heading"><div><h2 id="merchant-notifications-title">{t.title}</h2><p>{t.description}</p></div>
   <button type="button" className="outline-button" disabled={loading} onClick={()=>void refresh()}>{t.refresh}</button>
  </div>
  {loading&&<p className="merchant-overview-feedback" role="status">{visible?t.updating:t.loading}</p>}
  {(request.phase==='error'||(!visible&&!loading))&&<div className="merchant-overview-feedback merchant-overview-error" role="alert">
    <p>{visible?t.stale:t.error}</p>{retry}
  </div>}
  {visible&&<>
    <div className="merchant-overview-counts" role="group" aria-label={t.group}>
      {(['action','waiting'] as const).map(category=><button key={category} id={panelId+'-'+category} type="button" aria-pressed={selected===category}
        aria-controls={panelId} onClick={()=>setChoice(category)}>
        <Icon name={category==='action'?'files':'clock'} size={19}/><span>{t[category]}</span><strong>{visible.counts[category]}</strong>
      </button>)}
    </div>
    <div id={panelId} role="region" aria-labelledby={panelId+'-'+selected} aria-busy={loading}>
      {items.length>0?<>
        {selected==='waiting'&&<p className="merchant-overview-explainer">{t.waitingDetail}</p>}
        <ul className="merchant-action-list" aria-label={t[selected]}>{items.map(item=><li key={item.id} className={`merchant-action-item merchant-action-${item.state}`}>
          <div className="merchant-action-heading"><h3>{t.kinds[item.kind as keyof typeof t.kinds]||t.title}</h3><span className="merchant-action-state">{t[item.state]}</span></div>
          {(item.villaName||item.villaNameEn)&&<p className="merchant-action-property">{locale==='en'?item.villaNameEn||item.villaName:item.villaName||item.villaNameEn}</p>}
          {item.documentName&&<p className="merchant-action-document">{item.documentName}</p>}
          {item.state==='action'&&<div className="merchant-action-reason">{item.reason?.trim()?<><strong>{t.reason}</strong><p>{item.reason}</p></>:<p>{t.noReason}</p>}</div>}
          <button type="button" className={item.state==='action'?'primary-button':'outline-button'}
            onClick={()=>go(item.villaId?'owner-villa-detail':'owner-profile',item.villaId||undefined)}>
            {item.villaId?t.open:t.profile}<Icon name="chevron-right" size={16}/>
          </button>
        </li>)}</ul>
      </>:visible.counts[selected]>0?<div className="merchant-overview-feedback" role="status"><p>{t.incomplete}</p>{retry}</div>
        :<div className="merchant-overview-empty" role="status">
          <h3>{empty?t.clear:selected==='action'?t.noAction:t.noWaiting}</h3>{empty&&<p>{t.clearDetail}</p>}
        </div>}
    </div>
  </>}
  <button type="button" className="text-button" onClick={()=>go('owner-villas')}>{t.properties}<Icon name="arrow" size={16}/></button>
 </section>;
}
