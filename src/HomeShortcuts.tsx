import {useId, useRef, useState, type FormEvent} from "react";
import {provinceName} from "../server/thai-provinces.mjs";
import Icon from "./Icon";
import {qrReference} from "./qrReference";
import type {Page} from "./prototype";
import {useUiLanguage} from "./uiLanguage";

type Props = {
  go: (page: Page, item?: string) => void;
  onSearch: (query: string, province: string) => void;
  provinces: readonly string[];
  searchId: string;
};

export default function HomeShortcuts({go, onSearch, provinces, searchId}: Props) {
  const {locale} = useUiLanguage();
  const en = locale === "en";
  const fieldId = useId();
  const input = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const [province, setProvince] = useState("");
  const [invalidLink, setInvalidLink] = useState(false);

  function submit(event: FormEvent) {
    event.preventDefault();
    const value = query.trim();
    const link = /^(?:www\.|villacheckth\.com\/)/i.test(value) ? "https://" + value : value;
    const qr = qrReference(link);
    if (qr) {
      go("verify", qr);
    } else if (/^(?:[a-z][\w+.-]*:\/\/|www\.|villacheckth\.com\/|VC-)/i.test(value)) {
      setInvalidLink(true);
      input.current?.focus();
    } else if (/^\+?[\d\s()-]{6,}$/.test(value) && value.replace(/\D/g, "").length >= 6) {
      // Account and phone numbers belong in the comparison form, away from search URLs.
      go("user-precheck");
    } else {
      onSearch(value, provinces.includes(province) ? province : "");
    }
  }

  return <div className="home-control-panel">
      <form className="home-lookup" role="search" onSubmit={submit}>
        <div className="home-lookup-field">
          <label htmlFor={searchId}>{en ? "Property name, link or QR code" : "ชื่อที่พัก ลิงก์ หรือรหัส QR"}</label>
          <div><Icon name="search" size={19}/>
          <input id={searchId} type="search" ref={input} value={query} maxLength={1000} autoComplete="off" enterKeyHint="search"
            aria-invalid={invalidLink || undefined} aria-describedby={invalidLink ? fieldId + "-error" : undefined}
            placeholder={en ? "Enter a name or paste a link" : "พิมพ์ชื่อหรือวางลิงก์"}
            onChange={event => {setQuery(event.target.value); setInvalidLink(false);}}/>
          </div>
        </div>
        {provinces.length > 0 && <div className="home-lookup-province">
          <label htmlFor={fieldId + "-province"}>{en ? "Province" : "จังหวัด"}</label>
          <div><Icon name="pin" size={17}/>
            <select id={fieldId + "-province"} value={provinces.includes(province) ? province : ""} onChange={event => setProvince(event.target.value)}>
              <option value="">{en ? "All provinces" : "ทุกจังหวัด"}</option>
              {provinces.map(name => <option key={name} value={name}>{provinceName(name, locale)}</option>)}
            </select>
          </div>
        </div>}
        <button className="home-search-submit" type="submit"><Icon name="search" size={17}/>{en ? "Search" : "ค้นหา"}</button>
        {invalidLink && <p className="home-field-error" role="alert" id={fieldId + "-error"}>{en
          ? "This link or code could not be read. Copy the full VillaCheck link or scan the original QR image."
          : "อ่านลิงก์หรือรหัสนี้ไม่ได้ ลองคัดลอกลิงก์ VillaCheck ให้ครบ หรือสแกนจากรูป QR ต้นฉบับ"}</p>}
      </form>
      <nav className="home-quick-actions" aria-label={en ? "Check a QR image or receiving details" : "ตรวจรูป QR หรือข้อมูลผู้รับเงิน"}>
        <a href="/#page=scan"><span className="home-route-icon"><Icon name="scan" size={23}/></span><span>{en ? "Scan a QR image" : "สแกนจากรูป QR"}</span><Icon name="chevron-right" size={15}/></a>
        <a href="/#page=user-precheck"><span className="home-route-icon"><Icon name="card" size={23}/></span><span>{en ? "Compare account or phone" : "เทียบเลขบัญชีหรือเบอร์โทร"}</span><Icon name="chevron-right" size={15}/></a>
      </nav>
  </div>;
}
