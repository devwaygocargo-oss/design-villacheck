import {uiText,getLocale} from "./uiLanguage";
import {provinceName} from "../server/thai-provinces.mjs";
import { useCms,useCopy } from "./cms";
import usePublishedProvinces from "./usePublishedProvinces";

function Pin() { return <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="M20 10c0 5-8 11-8 11S4 15 4 10a8 8 0 1 1 16 0Z" /><circle cx="12" cy="10" r="2.5" /></svg>; }

export default function ProvinceExplorer({ onSearch }: { onSearch: (query: string, province: string) => void }) {
  const t=useCopy(),provinces=usePublishedProvinces();
  const {home}=useCms();const section=home.sections.find(s=>s.id==="provinces");
  const description=section?.description && !/(?:แผนที่|\bmap\b)/i.test(section.description)
    ? uiText(section.description)
    : uiText("เลือกจังหวัดเพื่อดูที่พักในทะเบียน VillaCheck");
  return (
    <section className="section province-section">
      <div className="container">
        <div className="province-copy">
          <span className="kicker">{t("home.provinceKicker")}</span>
          <h2 style={{whiteSpace:"pre-line"}}>{uiText(section?.title||uiText("เริ่มจากจุดหมาย\nที่คุณกำลังจะไป"))}</h2>
          <p role={provinces.length?undefined:"status"}>{provinces.length?description:uiText("ยังไม่มีที่พักที่พร้อมแสดงในขณะนี้")}</p>
          <div className="province-chips">
            {provinces.map(province => (
              <button type="button" key={province} onClick={() => onSearch("", province)}>
                <Pin />{provinceName(province,getLocale())}
              </button>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
