"use client";
import {localeTag,useUiLanguage} from "./uiLanguage";
import Phase2Payment,{type Phase2Checkout} from "./Phase2Payment";
import {useEffect,useState} from "react";

export type Phase2Order={id:string;villaId:string;packageId:string;totalSatang:number;status:string;companyStatus?:string;companyRevision?:number;providerReference:string;createdAt:string;updatedAt?:string;listSatang:number;vatSatang:number;vatMode:string;vatBasisPoints:number;billingCycle:string;netSatang:number;vatRoundingPolicy:string;billingDays:number;policyRevision:number;provider:string;currency:string};
type Detail={checkout:Phase2Checkout|null;order:Phase2Order;events:{id?:string;at:string;status?:string;amountSatang?:number;currency?:string}[];grant:{id:string;billingStartsAt?:string;startsAt:string;endsAt:string;state:string}|null};
const date=(v:string)=>new Intl.DateTimeFormat(localeTag(),{timeZone:"Asia/Bangkok",dateStyle:"medium",timeStyle:"short"}).format(new Date(v));
const money=(n:number)=>new Intl.NumberFormat(localeTag(),{style:"currency",currency:"THB"}).format(n/100);

export default function Phase2Orders({orders,villas,canAdmin,busy,request,simulate,updated}:{orders:Phase2Order[];villas:{id:string;name:string}[];canAdmin:boolean;busy:boolean;request:<T>(path:string,data?:unknown)=>Promise<T>;updated:()=>void;simulate:(id:string,status:string)=>void}){
 const {locale}=useUiLanguage(),t=(th:string,en:string)=>locale==="en"?en:th;
 const [query,setQuery]=useState(""),[status,setStatus]=useState(""),[selected,setSelected]=useState(""),[detail,setDetail]=useState<Detail|null>(null),[error,setError]=useState(""),[loading,setLoading]=useState(false);
 useEffect(()=>{setSelected("");setDetail(null);setQuery("");setStatus("");},[request]);
 useEffect(()=>{
  let active=true;setDetail(null);setError("");if(!selected){setLoading(false);return;}
  setLoading(true);void request<Detail>("/phase2/orders?orderId="+encodeURIComponent(selected)).then(r=>{if(active)setDetail(r);}).catch(e=>{if(active)setError(e instanceof Error?e.message:"โหลดรายการไม่สำเร็จ");}).finally(()=>{if(active)setLoading(false);});
  return()=>{active=false;};
 },[selected,request,orders]);
 const term=query.trim().toLowerCase(),name=(id:string)=>villas.find(v=>v.id===id)?.name||id;
 const filtered=orders.filter(o=>(!status||o.status===status)&&(!term||[o.id,o.providerReference,o.packageId,o.villaId,name(o.villaId)].some(v=>v?.toLowerCase().includes(term)))).sort((a,b)=>b.createdAt.localeCompare(a.createdAt)||a.id.localeCompare(b.id));
 return <section aria-label={t("คำสั่งซื้อและกระทบยอด","Orders and reconciliation")}><h2>{t("คำสั่งซื้อและกระทบยอด","Orders")}</h2>
  <label>{t("ค้นหาคำสั่งซื้อ","Search orders")}<input type="search" value={query} onChange={e=>setQuery(e.target.value)} placeholder={t("เลขคำสั่งซื้อ เลขอ้างอิง ที่พัก หรือแพ็กเกจ","Order number, reference, property or package")}/></label>
  <label>{t("สถานะคำสั่งซื้อ","Order status")}<select value={status} onChange={e=>setStatus(e.target.value)}><option value="">{t("ทุกสถานะ","All statuses")}</option>{["pending","succeeded","cancelled","failed"].map(s=><option key={s} value={s}>{s}</option>)}</select></label>
  <p aria-live="polite">{t("พบ","Showing")} {filtered.length} {t("จาก","of")} {orders.length} {t("รายการ","orders")}</p>
  {filtered.length===0&&<p>{t("ไม่พบคำสั่งซื้อตามเงื่อนไข","No orders match your filters.")}</p>}
  {filtered.map(o=><article key={o.id} data-phase2-order={o.id}><h3>{name(o.villaId)} — {o.packageId}</h3><p>{o.id}<br/>{money(o.totalSatang)} — {o.status} / {o.companyStatus||t("ประวัติเดิม","Historical record")}<br/>{t("สร้าง","Created")} {date(o.createdAt)}</p><button type="button" aria-expanded={selected===o.id} disabled={busy} onClick={()=>setSelected(selected===o.id?"":o.id)}>{t("รายละเอียด","Details")}</button>
   {selected===o.id&&<div>{loading&&<p role="status">{t("กำลังโหลดรายละเอียด","Loading order details…")}</p>}{error&&<p role="alert">{error}</p>}{detail&&<>
    <p>{t("ผู้ให้บริการ:","Provider:")} {detail.order.provider}<br/>{t("เลขอ้างอิง:","Reference:")} {detail.order.providerReference}<br/>{t("สกุลเงิน:","Currency:")} {detail.order.currency}<br/>{t("ราคาแพ็กเกจ:","Package price:")} {money(detail.order.listSatang)}<br/>VAT: {money(detail.order.vatSatang)} ({detail.order.vatMode}, {detail.order.vatBasisPoints/100}%)<br/>{t("ยอดรวม:","Total:")} {money(detail.order.totalSatang)}<br/>{t("รอบเดือนตามเงื่อนไขที่ยืนยัน:","Confirmed billing period:")} {detail.order.billingDays} {t("วัน · กติกาฉบับ","days · Policy revision")} {detail.order.policyRevision}</p>
    {detail.checkout&&<Phase2Payment key={o.id} orderId={o.id} amount={o.totalSatang} canPay={!canAdmin&&o.provider==="OMISE_TEST"&&o.status==="pending"} checkout={detail.checkout} request={request} updated={updated}/>}
    <h4>{t("ผลเปิดสิทธิ์","Granted period")}</h4>{detail.grant?<p>{detail.grant.state}<br/>{t("เริ่มใช้ฟีเจอร์","Feature access starts")} {date(detail.grant.startsAt)}<br/>{detail.grant.billingStartsAt&&<>{t("เริ่มรอบบิล","Billing starts")} {date(detail.grant.billingStartsAt)}<br/></>}{t("สิ้นสุด","Ends")} {date(detail.grant.endsAt)}<br/>{t("เลขสิทธิ์:","Entitlement ID:")} {detail.grant.id}</p>:<p>{t("ยังไม่เปิดสิทธิ์จากคำสั่งซื้อนี้","This order has not granted access yet.")}</p>}
    <h4>{t("ประวัติผลชำระทดสอบ","Sandbox events")}</h4>{detail.events.length===0?<p>{t("ยังไม่ได้รับผลชำระ","No payment result received.")}</p>:<ol>{detail.events.map((e,i)=><li key={e.id||i}>{date(e.at)} — {e.status||t("บันทึกเดิมไม่ระบุสถานะ","Status unavailable for this historical record")}{e.amountSatang!==undefined&&<> · {money(e.amountSatang)}</>}</li>)}</ol>}
   </>}</div>}
   {canAdmin&&o.companyStatus==='PENDING_REVIEW'&&<div><p>{t("ตรวจหลักฐานก่อนอนุมัติ เริ่มสิทธิ์30วันจากเวลาที่บริษัทอนุมัติ","Check the evidence before approval. The 30-day entitlement starts when the company approves.")}</p>{(['APPROVED','REJECTED'] as const).map(decision=><button key={decision} disabled={busy||loading||decision==='APPROVED'&&o.status!=='succeeded'} onClick={()=>{setLoading(true);setError('');void request('/phase2/company-decisions',{orderId:o.id,decision,revision:o.companyRevision,reason:decision==='APPROVED'?'ตรวจยอดและอนุมัติแพ็กเกจ':'ไม่อนุมัติแพ็กเกจ'}).then(updated).catch(e=>setError(e instanceof Error?e.message:'บันทึกไม่สำเร็จ')).finally(()=>setLoading(false));}}>{decision==='APPROVED'?t("บริษัทอนุมัติ","Approve"):t("บริษัทปฏิเสธ","Reject")}</button>)}{error&&selected!==o.id&&<p role="alert">{error}</p>}</div>}
   {canAdmin&&o.provider==="LOCAL_SIMULATOR"&&o.status==="pending"&&["pending","succeeded","cancelled","failed"].map(s=><button key={s} type="button" disabled={busy} onClick={()=>simulate(o.id,s)}>{t("จำลองผล","Simulate")} {s}</button>)}
  </article>)}
 </section>;
}
