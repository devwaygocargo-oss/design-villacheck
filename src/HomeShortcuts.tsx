import {useId, useRef, useState, type FormEvent, type ReactNode} from "react";
import Icon from "./Icon";
import {qrReference} from "./qrReference";
import type {Page} from "./prototype";
import {useUiLanguage} from "./uiLanguage";

type Props = {
  go: (page: Page, item?: string) => void;
  onSearch: (query: string, province: string) => void;
  searchVisible: boolean;
  children?: ReactNode;
};

export default function HomeShortcuts({go, onSearch, searchVisible, children}: Props) {
  const {locale} = useUiLanguage();
  const en = locale === "en";
  const fieldId = useId();
  const input = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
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
      onSearch(value, "");
    }
  }

  return <div className="home-intro">
    <h1>{en ? "Check your pool villa " : "เช็กพูลวิลล่า"}<span>{en ? "before you pay" : "ก่อนโอนมัดจำ"}</span></h1>
    <p className="home-lead">{en
      ? "Check who owns the property and compare the payment details you received with its VillaCheck profile."
      : "ดูผลยืนยันเจ้าของที่พัก แล้วเทียบเลขบัญชีกับข้อมูลที่ผู้รับจองส่งให้คุณ"}</p>
    {searchVisible && <>
      <form className="home-lookup" role="search" onSubmit={submit}>
        <label htmlFor={fieldId}>{en ? "Property name, VillaCheck link or QR code" : "ชื่อที่พัก ลิงก์ VillaCheck หรือรหัส QR"}</label>
        <div className="home-lookup-field">
          <Icon name="search" size={21}/>
          <input id={fieldId} type="search" ref={input} value={query} maxLength={1000} autoComplete="off" enterKeyHint="search"
            aria-invalid={invalidLink || undefined} aria-describedby={invalidLink ? fieldId + "-error" : undefined}
            placeholder={en ? "Type a name or paste a link" : "พิมพ์ชื่อที่พัก หรือวางลิงก์ที่ได้รับ"}
            onChange={event => {setQuery(event.target.value); setInvalidLink(false);}}/>
          <button className="home-search-submit" type="submit">{en ? "Search" : "ค้นหา"}</button>
        </div>
        {invalidLink && <p className="home-field-error" role="alert" id={fieldId + "-error"}>{en
          ? "This link or code could not be read. Copy the full VillaCheck link or scan the original QR image."
          : "อ่านลิงก์หรือรหัสนี้ไม่ได้ ลองคัดลอกลิงก์ VillaCheck ให้ครบ หรือสแกนจากรูป QR ต้นฉบับ"}</p>}
      </form>
      <div className="home-quick-actions">
        <a href="/#page=scan"><Icon name="scan"/>{en ? "Scan a QR image" : "สแกนจากรูป QR"}</a>
        <a href="/#page=user-precheck"><Icon name="card"/>{en ? "Compare account or phone" : "เทียบเลขบัญชีหรือเบอร์โทร"}</a>
      </div>
    </>}
    {children}
  </div>;
}
