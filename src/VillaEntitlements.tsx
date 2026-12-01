import VillaTrialInfo from "./VillaTrialInfo";
import {useWorkspacePermissions} from "./PortalShell";
import {uiText} from "./uiLanguage";
import {localeTag} from "./uiLanguage";
import type { MerchantVilla } from "./merchantStore"
import { billingLabel,type PackagePlan } from "./packagePlans"
import type { Page } from "./prototype"
const qrLabels:Record<string,string>={ACTIVE:"ใช้งานได้",EXPIRED:"หมดอายุ",SUSPENDED:"ระงับ",INACTIVE:"ปิดใช้งาน",PENDING:"รอเปิดใช้งาน"}
export default function VillaEntitlements({villa,plan,error,go}:{villa:MerchantVilla;plan?:PackagePlan;error:string;go:(page:Page,item?:string)=>void}){
 const finance=useWorkspacePermissions().includes("payments.review");
 const pending=villa.status!=="approved"
 return <section className="villa-entitlements" aria-label={uiText(`สิทธิ์รายที่พัก ${villa.name}`)} data-package-id={villa.packageId}>
  <h3>{uiText("สิทธิ์แพ็กเกจของที่พักนี้")}</h3><VillaTrialInfo trial={villa.freeTrial}/>
  <dl className="subscription-detail-grid">
   <div><dt>{uiText("แพ็กเกจปัจจุบัน")}</dt><dd>{villa.package}{plan&&!villa.freeTrial&&<small>{uiText("฿")}{(plan.amount/100).toLocaleString(localeTag())} / {billingLabel(plan.billingCycle)}{uiText(" / ที่พัก · ยังไม่รวม VAT")}</small>}</dd></div>
   <div><dt>{uiText("สถานะ QR")}</dt><dd><span className={`subscription-status status-${villa.qrStatus.toLowerCase()}`}>{qrLabels[villa.qrStatus]||villa.qrStatus}</span></dd></div>
   <div><dt>{uiText("วันหมดอายุ")}</dt><dd>{villa.trialUnlimited?uiText("Basic Verify · ยังไม่มีวันสิ้นสุดที่ยืนยัน"):villa.expires?new Date(villa.expires).toLocaleDateString(localeTag(),{day:"numeric",month:"short",year:"numeric",timeZone:"Asia/Bangkok"}):uiText("ยังไม่เปิดสิทธิ์")}</dd></div>
   {finance&&<div><dt>{uiText("การชำระเงิน")}</dt><dd>{villa.paymentPending?uiText("มีรายการรอชำระ / ตรวจสลิป"):uiText("ไม่มีรายการรอชำระ")}</dd></div>}
   <div><dt>{uiText("ระดับที่ตรวจแล้ว")}</dt><dd>{villa.verificationLevel||uiText("ยังไม่ตรวจ")}</dd></div>
   <div><dt>{uiText("ยืนยันเจ้าของบ้าน")}</dt><dd>{villa.packageId==="basic"?uiText("Basic Verify ไม่ต้องยืนยันเจ้าของบ้าน"):uiText("ตรวจใบหน้าและทะเบียนบ้านในหน้ารายละเอียดที่พัก · การซื้อแพ็กเกจไม่ถือว่ายืนยันแล้ว")}</dd></div>
  </dl>
  <p>{pending?uiText("ที่พักนี้ยังรอการอนุมัติ ข้อมูลสิทธิ์ด้านล่างเป็นสิทธิ์ตามแพ็กเกจ ยังไม่ถือว่าเปิดเผยแพร่แล้ว"):uiText("สิทธิ์ที่ซื้อขึ้นอยู่กับการยืนยันชำระ วันหมดอายุ และสถานะแพ็กเกจ การอนุมัติที่พักและการยืนยันเจ้าของบ้านเป็นคนละขั้นตอน")}</p>
  {plan?<details><summary>{uiText("ดูสิทธิ์ที่รวมใน ")}{plan.name} ({plan.features.length}{uiText(" รายการ)")}</summary>{!plan.isActive&&<p>{uiText("แพ็กเกจนี้ถูกปิดใช้งานในระบบ")}</p>}<ul className="villa-entitlement-features">{plan.features.map((feature,i)=><li key={i}><span aria-hidden="true">✓</span> {uiText(feature)}</li>)}</ul></details>:<p>{error?uiText("โหลดรายละเอียดสิทธิ์ไม่สำเร็จ กรุณาลองโหลดหน้าใหม่"):uiText("กำลังโหลดรายละเอียดสิทธิ์…")}</p>}
  <div className="subscription-actions">{finance&&<button type="button" onClick={()=>go("admin-payments")}>{uiText("ตรวจการชำระเงิน")}</button>}{villa.packageId!=="basic"&&<button type="button" onClick={()=>go("admin-villa-page",villa.id)}>{uiText("ตรวจยืนยันเจ้าของบ้าน")}</button>}{!pending&&villa.qr&&<button type="button" onClick={()=>go("admin-verify",villa.qr)}>{uiText("ดูรายละเอียด")}</button>}</div>
 </section>
}
