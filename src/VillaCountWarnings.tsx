import type {VillaFactWarning} from "../server/public-villa-facts";
import {useUiLanguage} from "./uiLanguage";

export default function VillaCountWarnings({warnings}: {warnings: readonly VillaFactWarning[]}) {
  const {locale}=useUiLanguage(), en=locale==="en";
  if (!warnings.length) return null;
  const labels=en?{guestCapacity:"Guest capacity",bedrooms:"Bedrooms",bathrooms:"Bathrooms"}:{guestCapacity:"จำนวนผู้เข้าพัก",bedrooms:"ห้องนอน",bathrooms:"ห้องน้ำ"};
  return <section className="villa-fact-warnings" aria-live="polite">
    <h3>{en?"Check these details before saving":"ตรวจข้อมูลที่ต่างกันก่อนบันทึก"}</h3>
    <ul>{warnings.map(warning=><li key={warning.field+warning.source}>
      <strong>{labels[warning.field]}</strong> · {en?"Entered":"ช่องข้อมูล"} {warning.structuredValue} · {warning.source==="description"?(en?"Description":"คำอธิบาย"):(en?"Existing villa record":"ทะเบียนเดิม")} {warning.conflictingValue}
    </li>)}</ul>
  </section>;
}
