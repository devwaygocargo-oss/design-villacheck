import {useEffect, useState} from "react";
import {api} from "./api";
import {CmsBlocks, useCms, usePresentation} from "./cms";
import HomeBanner from "./HomeBanner";
import HomeNews from "./HomeNews";
import HomeShortcuts from "./HomeShortcuts";
import HomeVillaShowcase from "./HomeVillaShowcase";
import Icon, {type IconName} from "./Icon";
import ProvinceExplorer from "./ProvinceExplorer";
import {onPublicVillaRefresh} from "./publicVillaRefresh";
import type {PublicDirectoryVilla} from "./propertyFacts";
import type {Page} from "./prototype";
import {useUiLanguage} from "./uiLanguage";

type HomeProps = {go: (page: Page, item?: string) => void; onSearch: (query: string, province: string) => void};
type RegistryState = {villas: PublicDirectoryVilla[]; status: "loading" | "ready" | "error"};
const emptyRegistry: RegistryState = {villas: [], status: "loading"};

function HomeMasthead({intro, showcase, provinces, go, onSearch}: HomeProps & {intro: boolean; showcase: boolean; provinces: boolean}) {
  const {home} = useCms();
  const {showcaseLimit} = usePresentation();
  const {locale} = useUiLanguage();
  const [registry, setRegistry] = useState<RegistryState>(emptyRegistry);
  const [attempt, setAttempt] = useState(0);
  const [usingLookup, setUsingLookup] = useState(false);

  useEffect(() => {
    if (!showcase) return;
    let active = true;
    let sequence = 0;
    const load = () => {
      const request = ++sequence;
      void api<{villas: PublicDirectoryVilla[]}>(`/public/villas?limit=${showcaseLimit}`).then(({villas}) => {
        if (active && request === sequence) setRegistry({villas, status: "ready"});
      }).catch(() => {
        if (active && request === sequence) setRegistry({villas: [], status: "error"});
      });
    };
    load();
    const unsubscribe = onPublicVillaRefresh(load);
    return () => {active = false; unsubscribe();};
  }, [showcase, showcaseLimit, attempt]);

  const hasIntro = intro && home.discovery?.visible !== false;
  const provinceLinks = provinces && (!showcase || registry.status !== "loading")
    ? <ProvinceExplorer completeSample={showcase && registry.status === "ready" && registry.villas.length < showcaseLimit ? registry.villas : undefined}/>
    : null;
  if (!hasIntro && !showcase && !provinces) return null;

  const hasSearch = hasIntro && home.discovery?.searchVisible !== false;
  return <div className="home-masthead">
    {hasIntro || showcase ? <HomeVillaShowcase {...registry} intro={hasIntro} showRegistry={showcase}
      interval={home.slideIntervalMs} usingLookup={usingLookup}
      onRetry={() => {setRegistry(emptyRegistry); setAttempt(value => value + 1);}}/>
      : <h1 className="home-sr-only">{locale === "en" ? "VillaCheck property registry" : "ทะเบียนที่พัก VillaCheck"}</h1>}
    <div className="container home-tools" onFocusCapture={() => setUsingLookup(true)}
      onBlurCapture={event => {if (!event.currentTarget.contains(event.relatedTarget)) setUsingLookup(false);}}>
      {hasSearch && <HomeShortcuts go={go} onSearch={onSearch}/>}
      {(showcase || provinces) && <div className="home-browse-row">
        {provinceLinks}
        {showcase && <a className="home-directory-link" href="/search">{locale === "en" ? "All properties" : "ดูทุกที่พัก"}<Icon name="arrow" size={16}/></a>}
      </div>}
    </div>
  </div>;
}

type Check = {icon: IconName; title: string; summary: string; detail: string};
function PaymentGuide({how, qr}: {how: boolean; qr: boolean}) {
  const en = useUiLanguage().locale === "en";
  const checks: Check[] = en ? [
    {icon: "scan", title: "Property QR", summary: "Match the property name and province to the place you plan to book.", detail: "An active QR opens a VillaCheck record. The owner and receiving account each have a separate verification status."},
    {icon: "identity", title: "Property owner", summary: "See whether the owner's documents have been verified.", detail: "If the record is pending or has no evidence, ask for the property’s official contact channel before confirming the booking."},
    {icon: "card", title: "Receiving account", summary: "Compare the account number and read the payee name in your banking app.", detail: "An account on file may still be awaiting verification. If the numbers or payee names differ, pause the transfer and contact the property through its official channel."},
  ] : [
    {icon: "scan", title: "QR ของที่พัก", summary: "ชื่อและจังหวัดในโปรไฟล์ตรงกับที่พักที่จะจองหรือเปล่า", detail: "สถานะ “ใช้งานได้” บอกว่ารหัสนี้เปิดทะเบียนของที่พักได้ ส่วนเจ้าของและบัญชีรับเงินมีผลตรวจแยกกัน"},
    {icon: "identity", title: "ตัวตนเจ้าของ", summary: "ดูว่าเอกสารของเจ้าของผ่านการยืนยันแล้วหรือยัง", detail: "ถ้าขึ้นว่า “รอตรวจ” หรือ “ไม่มีข้อมูล” ให้ขอช่องทางติดต่อทางการของที่พักเพื่อยืนยันผู้รับจอง"},
    {icon: "card", title: "บัญชีรับเงิน", summary: "เทียบเลขบัญชีที่ได้รับ แล้วอ่านชื่อผู้รับเงินในแอปธนาคาร", detail: "บัญชีที่ลงทะเบียนไว้อาจยังรอยืนยัน หากเลขบัญชีหรือชื่อผู้รับเงินไม่ตรง ให้พักการโอนแล้วติดต่อที่พักผ่านช่องทางทางการ"},
  ];

  return <section id="how" className="home-guide" aria-labelledby="home-guide-title"><div className="container home-guide-grid">
    <div className="home-guide-intro">
      <h2 id="home-guide-title">{how ? (en ? "Three checks before you pay" : "ก่อนโอน เช็กให้ครบ 3 จุด") : (en ? "Read your verification results" : "อ่านผลตรวจของที่พัก")}</h2>
      <p>{en ? "Each check has its own result. Confirm your booking and payment details directly with the property." : "แต่ละจุดมีผลตรวจแยกกัน ส่วนการยืนยันการจองและช่องทางชำระเงิน ให้ติดต่อที่พักโดยตรง"}</p>
      {qr && <a className="home-text-link" href="/#page=verification-standard">{en ? "Verification standards" : "อ่านเกณฑ์การตรวจสอบ"}<Icon name="arrow" size={17}/></a>}
    </div>
    <div className="home-checks">{checks.map(check => {
      const label = <><span className="home-check-icon"><Icon name={check.icon} size={25}/></span><span className="home-check-label"><strong>{check.title}</strong><span>{check.summary}</span></span></>;
      return qr ? <details key={check.icon} className="home-check"><summary>{label}<Icon name="chevron-down" size={19}/></summary><p>{check.detail}</p></details>
        : <div className="home-check" key={check.icon}><div className="home-check-static">{label}</div></div>;
    })}</div>
  </div></section>;
}

function HomeOwner() {
  const en = useUiLanguage().locale === "en";
  return <section className="home-owner" aria-labelledby="home-owner-title"><div className="container home-owner-inner">
    <span className="home-owner-icon"><Icon name="key" size={33}/></span>
    <div><h2 id="home-owner-title">{en ? "List your property on VillaCheck" : "ลงทะเบียนที่พักกับ VillaCheck"}</h2>
      <p>{en ? "Submit documents for review and give guests a QR code to check your property before they pay." : "ส่งเอกสารให้ทีมตรวจ แล้วแชร์ QR ให้ลูกค้าเปิดโปรไฟล์ที่พักของคุณก่อนโอน"}</p></div>
    <a className="home-owner-action" href="/#page=owner-auth">{en ? "For property owners" : "เริ่มต้นสำหรับเจ้าของ"}<Icon name="arrow" size={18}/></a>
  </div></section>;
}

// Related CMS slots share one surface. The first visible slot sets that surface's position.
const surfaces: Record<string, string> = {
  hero: "masthead", showcase: "masthead", provinces: "masthead", how: "guide", qr: "guide",
  news: "news", merchant: "owner", custom: "custom",
};

export default function HomePage(props: HomeProps) {
  const {home} = useCms();
  const visible = new Set(home.sections.filter(section => section.visible).map(section => section.id));
  const order = [...new Set([...visible].map(id => surfaces[id]).filter(Boolean))];
  return <main className="vc-v2-home home-page">
    {order.map(surface => {
      switch (surface) {
        case "masthead": return <HomeMasthead key={surface} {...props} intro={visible.has("hero")} showcase={visible.has("showcase")} provinces={visible.has("provinces")}/>;
        case "guide": return <PaymentGuide key={surface} how={visible.has("how")} qr={visible.has("qr")}/>;
        case "news": return <HomeNews key={surface} go={props.go}/>;
        case "owner": return <HomeOwner key={surface}/>;
        case "custom": return <div className="container" key={surface}><CmsBlocks blocks={home.blocks}/></div>;
        default: return null;
      }
    })}
    <HomeBanner campaignsOnly/>
  </main>;
}
