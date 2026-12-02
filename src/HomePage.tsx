import {useEffect, useId, useState} from "react";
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
import usePublishedProvinces from "./usePublishedProvinces";

type HomeProps = {go: (page: Page, item?: string) => void; onSearch: (query: string, province: string) => void};
type RegistryState = {villas: PublicDirectoryVilla[]; status: "loading" | "ready" | "error"};
const emptyRegistry: RegistryState = {villas: [], status: "loading"};
const noProvinces: readonly PublicDirectoryVilla[] = [];

function useHomeRegistry(enabled: boolean, limit: number) {
  const [registry, setRegistry] = useState<RegistryState>(emptyRegistry);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!enabled) return;
    let active = true;
    let sequence = 0;
    const load = () => {
      const request = ++sequence;
      void api<{villas: PublicDirectoryVilla[]}>(`/public/villas?limit=${limit}`).then(({villas}) => {
        if (active && request === sequence) setRegistry({villas, status: "ready"});
      }).catch(() => {
        if (active && request === sequence) setRegistry({villas: [], status: "error"});
      });
    };
    load();
    const unsubscribe = onPublicVillaRefresh(load);
    return () => {active = false; unsubscribe();};
  }, [enabled, limit, attempt]);
  return {...registry, onRetry: () => {setRegistry(emptyRegistry); setAttempt(value => value + 1);}};
}

function HomeMasthead({go, onSearch, search, guide, provinces, searchId, onLookupFocus}: HomeProps & {
  search: boolean; guide: boolean; provinces: readonly string[]; searchId: string; onLookupFocus: (focused: boolean) => void;
}) {
  const en = useUiLanguage().locale === "en";
  return <section className="home-masthead" aria-labelledby="home-title">
    <div className={`home-hero${search ? " has-search" : ""}`}>
      <span className="home-nav-marker" aria-hidden="true"/>
      <picture className="home-hero-image" aria-hidden="true">
        <source media="(max-width: 760px)" srcSet="/home/resort-journal-small.webp"/>
        <img src="/home/resort-journal.webp" alt="" width={1672} height={941} fetchPriority="high"/>
      </picture>
      <div className="container home-hero-inner">
        <h1 id="home-title">{en ? "Know your pool villa" : "รู้จักพูลวิลล่า"}<span>{en ? "before you pay" : "ก่อนวางมัดจำ"}</span></h1>
        <p>{en ? "Check the property and its official booking channel, then compare the payee before you transfer."
          : "เช็กข้อมูลที่พักและช่องทางรับจอง แล้วเทียบชื่อผู้รับเงินก่อนโอนมัดจำ"}</p>
        <div className="home-hero-actions">
          {search ? <button type="button" className="home-hero-find" onClick={() => document.getElementById(searchId)?.focus()}>
            {en ? "Search the registry" : "ค้นหาในทะเบียน"}<Icon name="search" size={17}/>
          </button> : <a className="home-hero-find" href="/search">{en ? "Search the registry" : "ค้นหาในทะเบียน"}<Icon name="search" size={17}/></a>}
          {guide && <button type="button" className="home-text-link" onClick={() => document.getElementById("how")?.scrollIntoView()}>
            {en ? "How to check" : "วิธีเช็กก่อนโอน"}<Icon name="arrow" size={17}/>
          </button>}
        </div>
        <small className="home-hero-credit">{en ? "Illustrative image" : "ภาพประกอบแนวคิด"}</small>
      </div>
    </div>
    {search && <div className="container home-tools" onFocusCapture={() => onLookupFocus(true)}
      onBlurCapture={event => {if (!event.currentTarget.contains(event.relatedTarget)) onLookupFocus(false);}}>
      <HomeShortcuts go={go} onSearch={onSearch} provinces={provinces} searchId={searchId}/>
    </div>}
  </section>;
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
    <img className="home-guide-photo" src="/home/resort-interior.webp" alt="" width={760} height={570} loading="lazy"/>
    <div className="home-guide-intro">
      <h2 id="home-guide-title">{how ? (en ? "Three checks before you book" : "ก่อนจอง ลองเช็กให้ครบ") : (en ? "Read your verification results" : "อ่านผลตรวจของที่พัก")}</h2>
      <p>{en ? "Open the property profile and compare its details with the information you received from the booking contact." : "เปิดโปรไฟล์ที่พัก แล้วเทียบข้อมูลกับข้อความที่ผู้รับจองส่งให้คุณ"}</p>
      {qr && <a className="home-text-link" href="/#page=verification-standard">{en ? "Verification standards" : "อ่านเกณฑ์การตรวจสอบ"}<Icon name="arrow" size={17}/></a>}
    </div>
    <div className="home-checks">{checks.map(check => {
      const label = <><span className="home-check-icon"><Icon name={check.icon} size={25}/></span><span className="home-check-label"><strong>{check.title}</strong><span>{check.summary}</span></span></>;
      return qr ? <details key={check.icon} className="home-check"><summary>{label}<Icon name="chevron-down" size={19}/></summary><p>{check.detail}</p></details>
        : <div className="home-check" key={check.icon}><div className="home-check-static">{label}</div></div>;
    })}</div>
  </div></section>;
}

function PaymentQuestions() {
  const en = useUiLanguage().locale === "en";
  const items = en ? [
    ["I received a QR image. What do I do?", "Open Scan QR and pick the image from your device. Match the property name and province to your booking."],
    ["What does an account on file mean?", "It means the account appears in the registry. Check its verification status and compare it to the payee shown by your bank."],
    ["What if the account details differ?", "Pause the transfer and confirm the details with the property through its official booking channel."],
    ["Does VillaCheck accept reservations?", "VillaCheck provides property information for you to check. Confirm the reservation, deposit and terms directly with the property."],
  ] : [
    ["มีรูป QR อยู่ในแชต ต้องทำอย่างไร", "เปิดเมนูตรวจ QR แล้วเลือกรูปจากเครื่อง จากนั้นเทียบชื่อและจังหวัดกับที่พักที่คุณจะจอง"],
    ["บัญชีลงทะเบียนแล้ว หมายถึงอะไร", "เลขบัญชีนี้มีอยู่ในทะเบียน ให้ดูสถานะการยืนยันและเทียบกับชื่อผู้รับเงินที่แอปธนาคารแสดง"],
    ["ถ้าเลขบัญชีที่ได้รับไม่ตรง ควรทำอย่างไร", "พักการโอนก่อน แล้วตรวจสอบกับที่พักผ่านช่องทางรับจองทางการ"],
    ["VillaCheck รับจองที่พักหรือไม่", "VillaCheck ให้ข้อมูลสำหรับตรวจสอบก่อนโอน ส่วนการจอง มัดจำ และเงื่อนไข ให้ยืนยันกับที่พักโดยตรง"],
  ];
  return <section className="container home-questions" aria-labelledby="home-questions-title">
    <h2 id="home-questions-title">{en ? "Questions before you pay" : "คำถามก่อนโอน"}</h2>
    <div>{items.map(([question, answer]) => <details key={question}><summary>{question}<Icon name="chevron-down" size={17}/></summary><p>{answer}</p></details>)}</div>
  </section>;
}

function HomeOwner() {
  const en = useUiLanguage().locale === "en";
  return <section className="home-owner" aria-labelledby="home-owner-title"><div className="container home-owner-inner">
    <span className="home-owner-icon"><Icon name="key" size={33}/></span>
    <div><h2 id="home-owner-title">{en ? "Create a profile for your property" : "เปิดโปรไฟล์ให้ที่พักของคุณ"}</h2>
      <p>{en ? "Submit documents for review and give guests a QR code to check your property before they pay." : "ส่งเอกสารให้ทีมตรวจ แล้วแชร์ QR ให้ลูกค้าเปิดโปรไฟล์ที่พักของคุณก่อนโอน"}</p></div>
    <div className="home-owner-links"><a className="home-owner-action" href="/#page=owner-auth">{en ? "For property owners" : "เริ่มต้นสำหรับเจ้าของ"}<Icon name="arrow" size={18}/></a>
      <a className="home-owner-guide" href="/#page=owner-guide">{en ? "Property owner guide" : "คู่มือเจ้าของที่พัก"}<Icon name="arrow" size={15}/></a></div>
  </div></section>;
}

// Related CMS slots share one surface. The first visible slot sets that surface's position.
const surfaces: Record<string, string> = {
  hero: "masthead", showcase: "registry", provinces: "registry", how: "guide", qr: "guide",
  news: "news", merchant: "owner", custom: "custom",
};

export default function HomePage(props: HomeProps) {
  const {home} = useCms();
  const {showcaseLimit} = usePresentation();
  const {locale} = useUiLanguage();
  const searchId = useId();
  const [usingLookup, setUsingLookup] = useState(false);
  const visible = new Set(home.sections.filter(section => section.visible).map(section => section.id));
  const intro = visible.has("hero") && home.discovery?.visible !== false;
  const showcase = visible.has("showcase");
  const registry = useHomeRegistry(showcase, showcaseLimit);
  const sample = !visible.has("provinces") || (showcase && registry.status === "loading") ? noProvinces
    : showcase && registry.status === "ready" && registry.villas.length < showcaseLimit ? registry.villas : undefined;
  const provinces = usePublishedProvinces(sample);
  const order = [...new Set([...visible].map(id => surfaces[id]).filter(Boolean))];
  if (visible.has("qr")) {
    const ownerIndex = order.indexOf("owner");
    order.splice(ownerIndex === -1 ? order.length : ownerIndex, 0, "questions");
  }
  return <main className="vc-v2-home home-page">
    {!intro && <h1 className="home-sr-only">{locale === "en" ? "VillaCheck property registry" : "ทะเบียนที่พัก VillaCheck"}</h1>}
    {order.map(surface => {
      switch (surface) {
        case "masthead": return intro && <HomeMasthead key={surface} {...props} search={home.discovery?.searchVisible !== false}
          guide={order.includes("guide")} provinces={provinces} searchId={searchId} onLookupFocus={setUsingLookup}/>;
        case "registry": return <div key={surface} className="container home-registry">
          {showcase && <HomeVillaShowcase {...registry} interval={home.slideIntervalMs} usingLookup={usingLookup}/>}
          {(showcase || provinces.length > 0) && <div className="home-browse-row">
            <ProvinceExplorer provinces={provinces}/>
            {showcase && <a className="home-directory-link" href="/search">{locale === "en" ? "All properties" : "ดูทุกที่พัก"}<Icon name="arrow" size={16}/></a>}
          </div>}
        </div>;
        case "guide": return <PaymentGuide key={surface} how={visible.has("how")} qr={visible.has("qr")}/>;
        case "news": return <HomeNews key={surface} go={props.go}/>;
        case "questions": return <PaymentQuestions key={surface}/>;
        case "owner": return <HomeOwner key={surface}/>;
        case "custom": return <div className="container" key={surface}><CmsBlocks blocks={home.blocks}/></div>;
        default: return null;
      }
    })}
    <HomeBanner campaignsOnly/>
  </main>;
}
