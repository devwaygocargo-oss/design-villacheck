import {useState} from "react";
import {provinceName} from "../server/thai-provinces.mjs";
import Icon from "./Icon";
import {propertyName} from "./propertyNames";
import type {PublicDirectoryVilla} from "./propertyFacts";
import {publicVillaHref} from "./qrReference";
import {useUiLanguage} from "./uiLanguage";

type Props = {
  villas: PublicDirectoryVilla[];
  status: "loading" | "ready" | "error";
  onRetry: () => void;
};

function PropertyPhoto({villa}: {villa: PublicDirectoryVilla}) {
  const {locale} = useUiLanguage();
  const [failed, setFailed] = useState(false);
  const actualPhoto = !villa.demoImage && /^\/api\/public\/(?:villa-photo|property-media-file)\/[a-f\d-]{36}$/i.test(villa.photoUrl);
  if (actualPhoto && !failed) {
    return <img src={villa.photoUrl} alt="" width={720} height={440} fetchPriority="high" onError={() => setFailed(true)}/>;
  }
  return <span className="home-photo-placeholder"><Icon name="home" size={42}/>{locale === "en" ? "No public photo" : "ยังไม่มีภาพเผยแพร่"}</span>;
}

function cardSummary(villa: PublicDirectoryVilla, en: boolean) {
  if (villa.isDemo) return en ? "Demo property" : "ข้อมูลสาธิต";
  const summary = villa.trustSummary;
  if (!summary) return en ? "View verification details" : "เปิดดูผลตรวจของที่พัก";
  const bank = summary.bank?.status;
  const accountLabel = bank === "VERIFIED" ? (en ? "Account verified" : "บัญชียืนยันแล้ว")
    : bank === "REGISTERED" || bank === "PENDING" ? (en ? "Account awaiting verification" : "บัญชีรอยืนยัน")
    : bank === "INACTIVE" ? (en ? "Account inactive" : "บัญชีใช้ไม่ได้")
    : (en ? "No account evidence" : "ยังไม่มีข้อมูลบัญชี");
  return summary.qr?.status === "VERIFIED"
    ? (en ? "QR active" : "QR ใช้งานได้") + " · " + accountLabel
    : accountLabel;
}

export default function HomeVillaShowcase({villas, status, onRetry}: Props) {
  const {locale} = useUiLanguage();
  const en = locale === "en";
  const [selected, setSelected] = useState("");
  const index = Math.max(0, villas.findIndex(villa => villa.id === selected));
  const villa = villas[index];
  const name = villa && propertyName(villa, locale);
  const select = (offset: number) => setSelected(villas[(index + offset + villas.length) % villas.length].id);

  return <section className="home-showcase" aria-labelledby="home-showcase-title">
    <div className="home-gallery-heading">
      <h2 id="home-showcase-title"><a href="/search">{en ? "Property registry" : "ที่พักในทะเบียน"}<Icon name="arrow-up-right" size={16}/></a></h2>
      {villas.length > 1 && <div className="home-gallery-controls">
        <span aria-hidden="true">{index + 1}<i>/</i>{villas.length}</span>
        <button type="button" aria-label={en ? "Previous property" : "ที่พักก่อนหน้า"} onClick={() => select(-1)}><Icon name="chevron-left" size={17}/></button>
        <button type="button" aria-label={en ? "Next property" : "ที่พักถัดไป"} onClick={() => select(1)}><Icon name="chevron-right" size={17}/></button>
      </div>}
    </div>
    {villa ? <div aria-live="polite" aria-atomic="true">
      <a className="home-property-card" href={publicVillaHref(villa.qr, villa.nameEn || villa.name)}>
        <div className="home-property-photo">
          <PropertyPhoto key={villa.id + villa.photoUrl} villa={villa}/>
          {villa.province && <span className="home-property-place"><Icon name="pin" size={15}/>{provinceName(villa.province, locale)}</span>}
        </div>
        <div className="home-property-caption">
          <div><h3>{name}</h3><span>{cardSummary(villa, en)}</span></div>
          <span className="home-sr-only">{en ? "Open property profile" : "เปิดโปรไฟล์ที่พัก"}</span>
          <span className="home-photo-arrow" aria-hidden="true"><Icon name="arrow-up-right" size={21}/></span>
        </div>
      </a>
    </div> : <div className="home-gallery-empty" role="status" aria-busy={status === "loading"}>
      <Icon name="home" size={38}/>
      {status === "loading" ? (en ? "Loading properties…" : "กำลังโหลดที่พัก…") : status === "error"
        ? <><span>{en ? "The registry could not be loaded." : "โหลดทะเบียนที่พักไม่ได้"}</span><button type="button" className="home-text-link" onClick={onRetry}>{en ? "Try again" : "ลองโหลดอีกครั้ง"}</button></>
        : <span>{en ? "No properties are currently published." : "ยังไม่มีที่พักเผยแพร่ในทะเบียน"}</span>}
    </div>}
  </section>;
}
