import type {PublicDirectoryVilla} from "./propertyFacts";
import {markPublicScreen} from "./publicMetrics";
import {trackQrScan} from "./qrScanTracking";
import dynamic from "next/dynamic";
import {decodeQrImage} from "./decodeQrImage";
import LocaleValidation from "./LocaleValidation";
import {BusinessReadinessProvider} from "./BusinessReadiness";
import {uiText,getLocale} from "./uiLanguage";
import {propertyCount} from "./propertyFacts";
import {propertyName} from "./propertyNames";
import PropertyTrust from "./PropertyTrust";
import {normalizeProvince,provinceName} from "../server/thai-provinces.mjs";
import {publishedProvinces} from "./publishedProvinces";
import {localeTag} from "./uiLanguage";
import {translateMenu} from "./menuLanguage";
import LanguageSwitcher,{usePublicLanguage} from "./publicLanguage";
import HomeMarketingImage from "./HomeMarketingImage";
import DemoPhoto from "./DemoPhoto"
import {onPublicVillaRefresh} from "./publicVillaRefresh";
import {useCopy,usePresentation} from "./cms";
import HomeLogoLink from "./HomeLogoLink";
import HomeVillaShowcase from "./HomeVillaShowcase";
import FooterAd from "./FooterAd";
import HomeNews from "./HomeNews";
import {publicNavigation} from "../server/cms-home-config.mjs";
import HomeShortcuts from "./HomeShortcuts";
import {publicVillaHref, qrReference as parseQrReference} from "./qrReference";
import {propertySearchHref, readPropertySearch, safePropertySearchReturn, type PropertySearch} from "./public-search";
import HomeBanner from "./HomeBanner";
import DemoNotice from "./DemoNotice";
import { CmsProvider, CmsBlocks, CmsHomeLayout, useCms } from "./cms";
import type { Account } from "./merchantStore";
import { api, ApiError, currentAccount, logout } from "./api";
import ProvinceExplorer from "./ProvinceExplorer";
import { usePageNavigation } from "./navigation";
import { useEffect, useRef, useState } from "react";
import type { BrowserQRCodeReader, IScannerControls } from "@zxing/browser";
import { PortalShell, LoginPage, OwnerPackageAuth, OwnerRegistration, PublicInfoPage, PublicReportPage, PublicReportSuccess, type Page, type UserReport, UserPages } from "./prototype";

const routeLoading = () => <p className="container" role="status">{uiText("กำลังโหลด…")}</p>;
const AdminAccess = dynamic(() => import("./AdminAccess"), { loading: routeLoading });
const AdminAccounts = dynamic(() => import("./AdminAccounts"), { loading: routeLoading });
const AdminApprovedVillas = dynamic(() => import("./AdminApprovedVillas"), { loading: routeLoading });
const AdminArchivedVillas = dynamic(() => import("./AdminArchivedVillas"), { loading: routeLoading });
const AdminAuditLog = dynamic(() => import("./AdminAuditLog"), { loading: routeLoading });
const AdminBusiness = dynamic(() => import("./AdminBusiness"), { loading: routeLoading });
const AdminCms = dynamic(() => import("./AdminCms"), { loading: routeLoading });
const AdminLogin = dynamic(() => import("./AdminLogin"), { loading: routeLoading });
const AdminPendingVillas = dynamic(() => import("./AdminPendingVillas"), { loading: routeLoading });
const AdminReceivingBank = dynamic(() => import("./AdminReceivingBank"), { loading: routeLoading });
const AdminVillaPage = dynamic(() => import("./AdminVillaPage"), { loading: routeLoading });
const Backoffice = dynamic(() => import("./Backoffice"), { loading: routeLoading });
const MerchantVerification = dynamic(() => import("./Backoffice").then(module => module.MerchantVerification), { loading: routeLoading });
const MerchantProfile = dynamic(() => import("./MerchantProfile"), { loading: routeLoading });
const OperationsPortal = dynamic(() => import("./OperationsPortal"), { loading: routeLoading });
const IntegratedMembership = dynamic(() => import("./IntegratedMembership"), { loading: routeLoading });
const OwnerWorkspace = dynamic(() => import("./IntegratedMembership").then(module => module.OwnerWorkspace), { loading: routeLoading });
const RegistryPrecheck = dynamic(() => import("./RegistryPrecheck"), { loading: routeLoading });
const GuestPrecheck = dynamic(() => import("./GuestPrecheck"), { loading: routeLoading });
const UserRegistration = dynamic(() => import("./UserAccounts").then(module => module.UserRegistration), { loading: routeLoading });
const UserProfile = dynamic(() => import("./UserAccounts").then(module => module.UserProfile), { loading: routeLoading });
type IconName =
  | "search"
  | "pin"
  | "users"
  | "check"
  | "shield"
  | "arrow"
  | "phone"
  | "mail"
  | "clock"
  | "qr"
  | "chart"
  | "home"
  | "wifi"
  | "pool"
  | "car"
  | "kitchen"
  | "bed"
  | "info"
  | "camera"
  | "upload"
  | "facebook"
  | "instagram"
  | "message"
  | "menu"
  | "close";

function Icon({ name, size = 20 }: { name: IconName; size?: number }) {
  const paths: Record<IconName, React.ReactNode> = {
    search: <><circle cx="11" cy="11" r="7" /><path d="m20 20-4-4" /></>,
    pin: <><path d="M20 10c0 5-8 11-8 11S4 15 4 10a8 8 0 1 1 16 0Z" /><circle cx="12" cy="10" r="2.5" /></>,
    users: <><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" /></>,
    check: <path d="m5 12 4 4L19 6" />,
    shield: <><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z" /><path d="m9 12 2 2 4-5" /></>,
    arrow: <><path d="M5 12h14" /><path d="m13 6 6 6-6 6" /></>,
    phone: <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.8 19.8 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.12 4.18 2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.12.9.33 1.78.62 2.63a2 2 0 0 1-.45 2.11L8 9.73a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.85.3 1.73.5 2.63.62A2 2 0 0 1 22 16.92Z" />,
    mail: <><rect x="2" y="4" width="20" height="16" rx="2" /><path d="m22 7-10 7L2 7" /></>,
    clock: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>,
    qr: <><rect x="3" y="3" width="7" height="7" /><rect x="14" y="3" width="7" height="7" /><rect x="3" y="14" width="7" height="7" /><path d="M14 14h3v3h-3zM18 18h3v3h-3zM18 13h3M13 20h3" /></>,
    chart: <><path d="M4 19V9M10 19V4M16 19v-7M22 19H2" /></>,
    home: <><path d="m3 11 9-8 9 8" /><path d="M5 10v11h14V10M9 21v-7h6v7" /></>,
    wifi: <><path d="M5 12.5a10 10 0 0 1 14 0M8.5 16a5 5 0 0 1 7 0" /><circle cx="12" cy="20" r="1" /></>,
    pool: <><path d="M2 15c2 0 2 2 4 2s2-2 4-2 2 2 4 2 2-2 4-2 2 2 4 2M2 20c2 0 2 2 4 2s2-2 4-2 2 2 4 2 2-2 4-2 2 2 4 2M7 15V5a3 3 0 0 1 6 0M7 10h6" /></>,
    car: <><path d="M5 17h14l1-5-2-5H6l-2 5 1 5Z" /><circle cx="7" cy="18" r="2" /><circle cx="17" cy="18" r="2" /></>,
    kitchen: <><path d="M6 3v8M3 3v5a3 3 0 0 0 6 0V3M6 11v10M16 3v18M16 3c4 2 5 8 0 10" /></>,
    bed: <><path d="M3 20v-8h18v8M3 16h18M7 12V8h5a4 4 0 0 1 4 4" /></>,
    info: <><circle cx="12" cy="12" r="9" /><path d="M12 11v6M12 7h.01" /></>,
    camera: <><path d="M14.5 5 13 3h-2L9.5 5H5a2 2 0 0 0-2 2v11a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-4.5Z" /><circle cx="12" cy="12.5" r="4" /></>,
    upload: <><path d="M12 16V4M7 9l5-5 5 5" /><path d="M4 15v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4" /></>,
    facebook: <path d="M14 8h4V3h-4a6 6 0 0 0-6 6v3H4v5h4v5h5v-5h4l1-5h-5V9a1 1 0 0 1 1-1Z" />,
    instagram: <><rect x="3" y="3" width="18" height="18" rx="5" /><circle cx="12" cy="12" r="4" /><circle cx="17.5" cy="6.5" r=".5" fill="currentColor" /></>,
    message: <><path d="M21 15a4 4 0 0 1-4 4H8l-5 3 1.7-5A7 7 0 0 1 3 12V8a5 5 0 0 1 5-5h8a5 5 0 0 1 5 5Z" /><path d="M8 10h8M8 14h5" /></>,
    menu: <><path d="M4 7h16M4 12h16M4 17h16" /></>,
    close: <><path d="m6 6 12 12M18 6 6 18" /></>,
  };
  return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">{paths[name]}</svg>;
}

function Logo({ light = false }: { light?: boolean }) {
  const {site}=useCms();
  return <div className={`logo ${light ? "logo-light" : ""}`}><span className="logo-mark">{site.logo?<img src={site.logo} alt="" style={{width:32,height:32,objectFit:"contain"}}/>:<Icon name="shield" size={24} />}</span><span>{site.name === "VillaCheck" ? <>Villa<span>Check</span></> : site.name}</span></div>;
}

function Badge({ pending = false, children = "ตรวจสอบข้อมูลแล้ว" }: { pending?: boolean; children?: React.ReactNode }) {
  return <span className={`badge ${pending ? "badge-pending" : ""}`}><span className="badge-icon"><Icon name={pending ? "clock" : "check"} size={12} /></span>{typeof children==="string"?uiText(children):children}</span>;
}

const accountHome = (account: Account): Page => account.role === "admin" ? "admin-dashboard" : account.unifiedAuthEnabled ? "user-dashboard" : account.role === "merchant" ? "owner-dashboard" : "user-dashboard";
const accountLabel = (account: Account) => `บัญชี ${account.role === "admin" ? "ผู้ดูแลระบบ" : account.role === "merchant" ? "ผู้ประกอบการ" : "ผู้ใช้งาน"}`;

function Header({ page, go, account, preview=false, unified=false }: { page: Page; go: (page: Page) => void; account: Account | null; preview?:boolean;unified?:boolean }) {
  const t=useCopy();
  const {locale}=usePublicLanguage();
  const menuText=(value:string)=>translateMenu(value,locale);
  const {navigation}=useCms();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [logoutError, setLogoutError] = useState("");
  const accountMenu = useRef<HTMLDivElement>(null);
  useEffect(() => { setAccountMenuOpen(false); setLogoutError(""); }, [page, account?.id]);
  useEffect(() => {
    const outside = (event: PointerEvent) => { if (!accountMenu.current?.contains(event.target as Node)) setAccountMenuOpen(false); };
    const escape = (event: KeyboardEvent) => { if (event.key === "Escape" && accountMenu.current?.querySelector("[aria-expanded=true]")) { setAccountMenuOpen(false); accountMenu.current?.querySelector<HTMLButtonElement>(".nav-account-button")?.focus(); } };
    document.addEventListener("pointerdown", outside); document.addEventListener("keydown", escape);
    return () => { document.removeEventListener("pointerdown", outside); document.removeEventListener("keydown", escape); };
  }, []);
  const signOut = async () => {
    setLoggingOut(true); setLogoutError("");
    try { await logout(); setAccountMenuOpen(false); go("home"); }
    catch (error) { setLogoutError(error instanceof Error ? error.message : "ออกจากระบบไม่สำเร็จ กรุณาลองอีกครั้ง"); }
    finally { setLoggingOut(false); }
  };
  useEffect(() => { setMobileMenuOpen(false); }, [page]);
  useEffect(() => { const close = (event: KeyboardEvent) => { if (event.key === "Escape") setMobileMenuOpen(false); }; window.addEventListener("keydown", close); return () => window.removeEventListener("keydown", close); }, []);
  const showHowItWorks = () => {
    setMobileMenuOpen(false);
    if (page !== "home") go("home");
    window.setTimeout(() => document.getElementById("how")?.scrollIntoView({ behavior: "smooth" }), 50);
  };
  const navigate = (next: Page) => {
    setMobileMenuOpen(false);
    if(!preview)go(next);
  };

  return <header className="header">
    <div className="container nav">
      <HomeLogoLink className="logo-button" onNavigate={() => navigate("home")}><Logo /></HomeLogoLink>
      <nav id="public-menu" className={mobileMenuOpen ? "mobile-open" : ""}>
        {publicNavigation(navigation).filter(n=>n.visible && !(unified&&/^#page=(?:owner-auth|owner-registration)(?:&|$)/.test(n.href)) && !(account && ["#page=login","#page=owner-auth","#page=admin-login"].includes(n.href))).map(n=><button key={n.id} className={n.href===`#page=${page}`?"active":""} onClick={()=>{if(preview)return;setMobileMenuOpen(false);if(n.href==="#how"){showHowItWorks();}else if(n.href.startsWith("https:")){window.open(n.href,"_blank","noopener,noreferrer");}else{if(account && ["#page=login","#page=owner-auth","#page=admin-login"].includes(n.href)) go(accountHome(account)); else window.location.hash=n.href;}}}>{account && ["#page=login","#page=owner-auth","#page=admin-login"].includes(n.href) ? menuText(accountLabel(account)) : menuText(n.label)}</button>)}
      </nav>
      <div className="nav-actions"><LanguageSwitcher/>{account && <div className="nav-account" ref={accountMenu}><button className="outline-button nav-account-button" title={`${account.name} · ${accountLabel(account)}`} aria-expanded={accountMenuOpen} aria-controls="account-dropdown" onClick={() => setAccountMenuOpen(open => !open)}><span className="nav-session-status" role="status"><span aria-hidden="true">●</span> {menuText(uiText("เข้าสู่ระบบอยู่"))}</span><strong>{menuText(accountLabel(account))} <span aria-hidden="true">▾</span></strong></button>{accountMenuOpen && <div id="account-dropdown" className="account-dropdown"><strong>{account.name}</strong><button onClick={() => navigate(accountHome(account))}>{locale==="en"?"Go to account":uiText("ไปยังบัญชี")}</button><button disabled={loggingOut} onClick={() => void signOut()}>{menuText(loggingOut ? uiText("กำลังออกจากระบบ…") : uiText("ออกจากระบบ"))}</button>{logoutError && <p role="alert">{logoutError}</p>}</div>}</div>}<button aria-label={menuText(t("header.qr"))} className="outline-button nav-qr-button" onClick={() => navigate("scan")}><Icon name="qr" size={17} /><span>{menuText(t("header.qr"))}</span></button><button className="mobile-menu-button" aria-label={menuText(mobileMenuOpen ? uiText("ปิดเมนู") : uiText("เปิดเมนู"))} aria-expanded={mobileMenuOpen} aria-controls="public-menu" onClick={() => setMobileMenuOpen(open => !open)}><Icon name={mobileMenuOpen ? "close" : "menu"} size={22} /></button></div>
    </div>
  </header>;
}

type DirectoryVilla = Omit<PublicDirectoryVilla,"updated"> & {updated:string;status:string};

function VillaCard({villa,href,preview=false}: {villa:DirectoryVilla;href:string;preview?:boolean}) {
  const name=propertyName(villa,getLocale());
  return <a className="villa-card" href={href} aria-label={uiText(`ดูรายละเอียดที่พัก ${name}`)} onClick={preview ? event=>event.preventDefault() : undefined}>
    <div className="card-image"><DemoPhoto demo={villa.demoImage} src={villa.photoUrl} alt={uiText(`ภาพ ${name}`)} />{villa.isDemo&&<Badge pending>{uiText("ข้อมูลสาธิต · ไม่ใช่ผลตรวจที่พักจริง")}</Badge>}</div>
    <div className="card-body">
      <h3>{name}</h3>{villa.isDemo&&<small>{uiText("ข้อมูลสาธิต · ไม่ใช่ที่พักจริงสำหรับจอง")}</small>}{!villa.isDemo && villa.premiumBanner && <small>{getLocale()==="en"?"Premium package":"แพ็กเกจ Premium"}</small>}
      <div className="villa-meta"><span><Icon name="pin" size={17} />{provinceName(villa.province,getLocale())}</span><span><Icon name="users" size={17} />{propertyCount(villa.guestCapacity,"guests",getLocale())}</span></div>
      {!villa.isDemo&&<PropertyTrust compact summary={villa.trustSummary}/>}
      <div className="card-foot"><span><Icon name="clock" size={15} />{uiText("อัปเดตล่าสุด ")}{villa.updated}</span><span className="card-link-indicator" aria-hidden="true"><Icon name="arrow" size={18} /></span></div>
    </div>
  </a>;
}

function Home({ go, onSearch }: { go: (p: Page, item?: string) => void; onSearch: (query: string, province: string) => void }) {
  const {home}=useCms();const {locale}=usePublicLanguage();const t=useCopy(),presentation=usePresentation();
  const section=(id:string)=>home.sections.find(s=>s.id===id)!;
  return <CmsHomeLayout>
    <section className="home-discovery"><HomeShortcuts go={go} onSearch={onSearch}/><HomeBanner/></section>
    <div />
    <section className="section how-section" id="how">
      <div className="container">
        <div className="timeline-head"><div><span className="kicker">{t("home.journeyKicker")}</span><h2 className="cms-prose">{uiText(section("how").title)}</h2></div><p className="cms-prose">{uiText(section("how").description)}</p></div>
        <div className="home-service-grid">
          {presentation.services.filter(item=>item.visible).map((item,index)=><a key={item.id} className="home-service-card" href={item.href} {...(item.href.startsWith("https:")?{target:"_blank",rel:"noopener noreferrer"}:{})}><div className={`home-service-art home-service-art-0${index%3+1}`}>{(locale==="en"?item.imageEn:item.image)?<img src={locale==="en"?item.imageEn:item.image} alt="" loading="lazy"/>:<><span>{item.number}</span><Icon name={item.icon as IconName} size={46}/><i aria-hidden="true"/></>}</div><div className="home-service-body"><h3>{uiText(item.title)}</h3><p>{uiText(item.description)}</p><span>{uiText(item.label)} <Icon name="arrow" size={16}/></span></div></a>)}
        </div>
      </div>
    </section>

    <ProvinceExplorer onSearch={onSearch} />

    <HomeVillaShowcase onSearch={onSearch}/>

    <HomeNews go={go}/>

    <section className="section home-feature-banner home-feature-qr">
      <div className="container home-feature-layout">
        <div className="home-feature-image"><HomeMarketingImage kind="qr" src={section("qr").image}/><div className="home-feature-image-note"><Icon name="qr" size={26}/><div><small>{uiText("ข้อมูลประกอบการตัดสินใจ")}</small><strong>{t("home.qrNote")}</strong></div></div></div>
        <div className="home-feature-copy"><span className="kicker">{uiText("สแกนและตรวจสอบ")}</span><h2 className="cms-prose">{uiText(section("qr").title)}</h2><p>{section("qr").description === "QR ของ VillaCheck เชื่อมผู้เดินทางกับข้อมูลตรวจสอบล่าสุด โดยไม่พาเข้าสู่ขั้นตอนจองหรือชำระเงิน" ? uiText("สแกน QR เพื่อดูข้อมูลที่พัก สถานะ และวันที่ตรวจสอบล่าสุดในหน้าเดียว โดยไม่เปิดเผยเอกสารส่วนบุคคล") : uiText(section("qr").description)}</p><ul><li><Icon name="check" size={17}/>{t("home.qrBullet1")}</li><li><Icon name="check" size={17}/>{t("home.qrBullet2")}</li><li><Icon name="check" size={17}/>{t("home.qrBullet3")}</li></ul><a className="primary-button" href={presentation.cta.qr}>{uiText("สแกน QR ดูข้อมูลที่พัก")} <Icon name="arrow" size={17}/></a></div>
      </div>
    </section>
    <section className="section home-feature-banner home-feature-merchant">
      <div className="container home-feature-layout">
        <div className="home-feature-image"><HomeMarketingImage kind="merchant" src={section("merchant").image}/><div className="home-feature-image-note"><Icon name="shield" size={26}/><div><small>{uiText("ข้อมูลที่พักอย่างเป็นระบบ")}</small><strong>{t("home.ownerNote")}</strong></div></div></div>
        <div className="home-feature-copy"><span className="kicker">{uiText("สำหรับเจ้าของที่พัก")}</span><h2 className="cms-prose">{uiText(section("merchant").title)}</h2><p>{section("merchant").description === "เปลี่ยนความมั่นใจให้เป็นโอกาสทางธุรกิจ ด้วย Trust Profile, QR Verification และข้อมูลเชิงลึกที่ช่วยให้ลูกค้าตัดสินใจง่ายขึ้น" ? uiText("จัดข้อมูลที่พักให้ครบ ส่งหลักฐานให้ผู้ดูแลพิจารณา และแบ่งปันหน้าข้อมูลผ่าน QR เพื่อให้ผู้สนใจตรวจสอบได้อย่างมั่นใจ") : uiText(section("merchant").description)}</p><div className="home-merchant-tools"><span><Icon name="shield" size={17}/>{uiText("หน้าข้อมูลที่พัก")}</span><span><Icon name="qr" size={17}/>{uiText("QR สำหรับตรวจสอบ")}</span><span><Icon name="chart" size={17}/>{uiText("ข้อมูลประกอบการจัดการ")}</span></div><a className="primary-button" href={presentation.cta.merchant}>{uiText("เริ่มต้นสำหรับเจ้าของที่พัก")} <Icon name="arrow" size={17}/></a></div>
      </div>
    </section>

    <div />
    <div className="container"><CmsBlocks blocks={home.blocks}/></div>
  </CmsHomeLayout>;
}

function Directory({ preview = false }: { preview?: boolean }) {
  const t=useCopy();
  const resultsHeading=useRef<HTMLHeadingElement>(null);
  const [filters,setFilters]=useState(()=>readPropertySearch(preview?undefined:new URLSearchParams(window.location.pathname==="/search"?window.location.search:window.location.hash.slice(1))));
  const {query,province,status,guests,sort}=filters;
  const searchHref=propertySearchHref(filters);
  const changeFilters=(changes:Partial<PropertySearch>)=>{
    const next={...filters,...changes};
    setFilters(next);
    if (!preview && window.location.pathname === "/search") window.history.replaceState(null,"",propertySearchHref(next));
  };
  const [liveVillas,setLiveVillas]=useState<DirectoryVilla[]>([]);
  const [directoryError,setDirectoryError]=useState(false);
  const [directoryLoading,setDirectoryLoading]=useState(true);
  const [directoryRefresh,setDirectoryRefresh]=useState(0);
  useEffect(()=>onPublicVillaRefresh(()=>setDirectoryRefresh(n=>n+1)),[]);
  useEffect(()=>{let active=true;setDirectoryLoading(true);setDirectoryError(false);void api<{villas:PublicDirectoryVilla[]}>("/public/villas").then(data=>{if(active)setLiveVillas(data.villas.map(v=>({...v,createdAt:v.updated || v.createdAt,updated:v.updated ? new Date(v.updated).toLocaleDateString(localeTag(),{day:"numeric",month:"short",year:"numeric",timeZone:"Asia/Bangkok"}) : "ยังไม่มีข้อมูลวันที่ตรวจ",status:({ACTIVE:"ตรวจสอบข้อมูลแล้ว",EXPIRED:"หมดอายุ",SUSPENDED:"ถูกระงับ",INACTIVE:"ปิดใช้งาน",PENDING:"รอตรวจสอบ"} as Record<string,string>)[v.qrStatus] || v.qrStatus})));}).catch(()=>{if(active)setDirectoryError(true);}).finally(()=>{if(active)setDirectoryLoading(false)});return()=>{active=false;};},[directoryRefresh]);
  const presentation=usePresentation();
  const provinces=publishedProvinces(liveVillas,presentation.provinces);
  const filtered = [...liveVillas]
    .filter(v => `${v.name} ${v.nameEn || ""}`.toLowerCase().includes(query.trim().toLowerCase()))
    .filter(v => !province || (normalizeProvince(v.province)??v.province) === (normalizeProvince(province)??province))
    .filter(v => !status || v.status === status)
    .filter(v => !guests || (guests === "unknown" ? v.guestCapacity == null : v.guestCapacity != null && (guests === "small" ? v.guestCapacity <= 8 : guests === "medium" ? v.guestCapacity >= 9 && v.guestCapacity <= 14 : v.guestCapacity >= 15)))
    .sort((a, b) => sort === "A–Z" ? a.name.localeCompare(b.name) : Date.parse(b.createdAt)-Date.parse(a.createdAt));
  return <main className="page-bg">
    <div className="page-hero container"><span className="kicker">{t("directory.kicker")}</span><h1>{t("directory.title")}</h1><p>{t("directory.description")}</p></div>
    <form role="search" className="container filter-panel" onSubmit={e=>{e.preventDefault();resultsHeading.current?.focus();}}>
      <label className="wide"><span>{t("directory.search")}</span><div><Icon name="search" /><input maxLength={120} value={query} onChange={e=>changeFilters({query:e.target.value})} placeholder={t("directory.placeholder")} /></div></label>
      <label><span>{uiText("จังหวัด")}</span><div><Icon name="pin" /><select value={province} onChange={e=>changeFilters({province:e.target.value})}><option value="">{uiText("ทุกจังหวัด")}</option>{provinces.map(item => <option key={item} value={item}>{provinceName(item,getLocale())}</option>)}</select></div></label>
      <label><span>{uiText("จำนวนผู้พัก")}</span><div><Icon name="users" /><select aria-label={uiText("จำนวนผู้พัก")} value={guests} onChange={e=>changeFilters({guests:e.target.value})}><option value="">{uiText("ไม่จำกัด")}</option><option value="small">{uiText("1–8 คน")}</option><option value="medium">{uiText("9–14 คน")}</option><option value="large">{uiText("15 คนขึ้นไป")}</option><option value="unknown">{uiText("ยังไม่ระบุ")}</option></select></div></label>
      <label><span>{getLocale()==="en"?"QR status":"สถานะ QR"}</span><div><Icon name="shield" /><select value={status} onChange={e=>changeFilters({status:e.target.value})}><option value="">{uiText("ทุกสถานะ")}</option><option value={"ตรวจสอบข้อมูลแล้ว"}>{getLocale()==="en"?"QR active":"QR ใช้งานได้"}</option><option value={"รอตรวจสอบ"}>{uiText("รอตรวจสอบ")}</option></select></div></label>
      <button className="primary-button" type="submit"><Icon name="search" size={18} />{uiText("ค้นหา")}</button>
    </form>
    <section className="container directory-results">
      <div className="results-head"><div><h2 ref={resultsHeading} tabIndex={-1}>{getLocale()==="en"?"Property search results":"ผลการค้นหาที่พัก"}</h2><p>{uiText("แสดง ")}{filtered.length}{uiText(" รายการ")}</p></div><select aria-label={uiText("เรียงลำดับ")} value={sort} onChange={e=>changeFilters({sort:e.target.value})}><option value="ล่าสุด">{uiText("อัปเดตล่าสุด")}</option><option value={"A–Z"}>A–Z</option></select></div>
      {directoryLoading ? <p role="status">{uiText("กำลังโหลดที่พัก…")}</p> : directoryError ? <div className="empty-results"><p role="alert">{uiText("โหลดข้อมูลที่พักไม่สำเร็จ")}</p><button className="outline-button" onClick={()=>setDirectoryRefresh(n=>n+1)}>{uiText("ลองอีกครั้ง")}</button></div> : filtered.length ? <div className="villa-grid directory-grid">{filtered.map(v => <div key={v.qr}><VillaCard villa={v} href={publicVillaHref(v.qr,v.nameEn||v.name,searchHref)} preview={preview} /></div>)}</div> : <div className="empty-results"><strong>{uiText("ไม่พบ Villa ที่ตรงกับการค้นหา")}</strong><p>{uiText("ลองเปลี่ยนคำค้นหาหรือจังหวัด")}</p><button className="outline-button" onClick={()=>changeFilters(readPropertySearch())}>{uiText("ล้างตัวกรอง")}</button></div>}
    </section>
  </main>;
}

function ScanQr({ go, onVerified,preview=false }: { go: (p: Page, item?: string) => void; onVerified: (reference: string) => void;preview?:boolean }) {
  const t=useCopy();
  const {locale}=usePublicLanguage();
  const copy=(thai:string,english:string)=>locale==="en"?english:thai;
  const [scanState, setScanState] = useState<"idle" | "requesting" | "scanning" | "loading" | "success">("idle");
  const [errorMessage, setErrorMessage] = useState("");
  const [pastedReference, setPastedReference] = useState("");
  const [scannedReference, setScannedReference] = useState("");
  const videoRef = useRef<HTMLVideoElement>(null);
  const galleryRef = useRef<HTMLInputElement>(null);
  const controlsRef = useRef<IScannerControls | null>(null);
  const timeoutRef = useRef<number | null>(null);
  const readerRef = useRef<BrowserQRCodeReader | null>(null);
  const cameraRequest = useRef(0);
  const cameraActive = scanState === "requesting" || scanState === "scanning";
  const busy = scanState === "requesting" || scanState === "loading" || scanState === "success";

  const stopCamera = () => {
    cameraRequest.current += 1;
    const stream = videoRef.current?.srcObject;
    if (stream && stream instanceof MediaStream) stream.getTracks().forEach(track => track.stop());
    if (videoRef.current) videoRef.current.srcObject = null;
    controlsRef.current?.stop();
    controlsRef.current = null;
    if (timeoutRef.current) window.clearTimeout(timeoutRef.current);
    timeoutRef.current = null;
  };

  const getQrReader = async () => {
    if (!readerRef.current) {
      const { BrowserQRCodeReader: QrReader } = await import("@zxing/browser");
      readerRef.current = new QrReader();
    }
    return readerRef.current;
  };

  const completeScan = (reference: string, controls?: IScannerControls) => {
    controls?.stop();
    stopCamera();
    const code=parseQrReference(reference);
    if (!code) {
      setErrorMessage(copy("อ่านรหัส VillaCheck จากข้อมูลนี้ไม่ได้ ลองใช้ลิงก์หรือรหัส QR จากที่พักอีกครั้ง", "This does not contain a VillaCheck code. Try the link or QR code provided by the property."));
      setScanState("idle");
      return;
    }
    setScannedReference(code);
    setErrorMessage("");
    setScanState("success");
  };

  const startCamera = async () => {
    stopCamera();
    const request = cameraRequest.current;
    setErrorMessage("");
    setScanState("requesting");
    if (!navigator.mediaDevices?.getUserMedia) {
      setErrorMessage(copy("เบราว์เซอร์นี้เปิดกล้องไม่ได้ เลือกรูป QR หรือวางลิงก์แทนได้", "This browser cannot open the camera. Choose a QR image or paste a link instead."));
      setScanState("idle");
      return;
    }
    try {
      const reader = await getQrReader();
      if (request !== cameraRequest.current) return;
      const controls = await reader.decodeFromConstraints(
        { audio: false, video: { facingMode: { ideal: "environment" } } },
        videoRef.current ?? undefined,
        (result, _error, activeControls) => {
          if (request !== cameraRequest.current) { activeControls.stop(); return; }
          if (result) completeScan(result.getText(), activeControls);
        },
      );
      if (request !== cameraRequest.current) { controls.stop(); return; }
      controlsRef.current = controls;
      setScanState("scanning");
      timeoutRef.current = window.setTimeout(() => {
        stopCamera();
        setErrorMessage(copy("ไม่พบ QR ในกล้อง ลองจัดรหัสให้อยู่ในกรอบ หรือเลือกรูป QR", "No QR code was found. Fit the code in the frame or choose a QR image."));
        setScanState("idle");
      }, 15000);
    } catch (error) {
      if (request !== cameraRequest.current) return;
      const cameraError = error as DOMException;
      const permissionDenied = cameraError.name === "NotAllowedError" || cameraError.name === "PermissionDeniedError";
      setErrorMessage(permissionDenied
        ? copy("ยังไม่ได้อนุญาตให้ใช้กล้อง เลือกรูป QR หรือวางลิงก์แทนได้", "Camera access was denied. Choose a QR image or paste a link instead.")
        : copy("เปิดกล้องไม่สำเร็จ เลือกรูป QR หรือวางลิงก์แทนได้", "The camera could not open. Choose a QR image or paste a link instead."));
      setScanState("idle");
    }
  };

  const uploadQr = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    stopCamera();
    const request = cameraRequest.current;
    setErrorMessage("");
    setScanState("loading");
    const imageUrl = URL.createObjectURL(file);
    try {
      const reader = await getQrReader();
      const result = await decodeQrImage(imageUrl,reader);
      if (request === cameraRequest.current) completeScan(result.getText());
    } catch {
      if (request === cameraRequest.current) {
        setErrorMessage(copy("ไม่พบ QR ในรูปนี้ ลองเลือกรูปที่เห็นรหัสชัดเจน", "No QR code was found in this image. Try an image with a clear code."));
        setScanState("idle");
      }
    } finally {
      URL.revokeObjectURL(imageUrl);
      event.target.value = "";
    }
  };

  useEffect(() => {
    if (scanState === "success") {
      const resultTimer = window.setTimeout(() => onVerified(scannedReference), 700);
      return () => window.clearTimeout(resultTimer);
    }
  }, [onVerified, scanState, scannedReference]);

  useEffect(() => () => stopCamera(), []);

  const scanProgress = scanState === "requesting"
    ? copy("กำลังขอสิทธิ์ใช้กล้อง", "Requesting camera access")
    : scanState === "scanning"
      ? copy("วาง QR ให้อยู่ในกรอบ", "Fit the QR code in the frame")
      : scanState === "loading"
        ? copy("กำลังอ่าน QR จากรูป", "Reading the QR code in your image")
        : scanState === "success"
          ? copy("อ่าน QR แล้ว กำลังเปิดข้อมูลที่พัก", "QR code read. Opening the property.")
          : "";

  return <main className="scan-page">
    <div className="verify-top"><div className="container"><HomeLogoLink className="logo-button" onNavigate={()=>{stopCamera();go("home")}}><Logo light /></HomeLogoLink><button onClick={() => { stopCamera(); go("home"); }}><Icon name="close" />{t("scan.close")}</button></div></div>
    <div className="scan-bg">
      <div className="scan-intro">
        <span className="kicker light-kicker">{t("scan.kicker")}</span>
        <h1>{t("scan.title")}</h1>
        <p>{t("scan.description")}</p>
      </div>
      <div className="scanner-card">
        <div className="scanner-actions">
          <button type="button" className="primary-button" disabled={preview || (busy && !cameraActive)} onClick={() => {
            if (cameraActive) { stopCamera(); setScanState("idle"); }
            else void startCamera();
          }}>
            <Icon name="qr" size={20} />{cameraActive ? copy("ปิดกล้อง", "Close camera") : copy("เปิดกล้อง", "Open camera")}
          </button>
          <button type="button" className="outline-button" disabled={preview || (busy && !cameraActive)} onClick={() => galleryRef.current?.click()}>
            <Icon name="upload" size={20} />{t("scan.galleryTitle")}
          </button>
          <input ref={galleryRef} type="file" accept="image/*" aria-label={uiText("เลือกรูป QR จากแกลเลอรี")} hidden onChange={uploadQr} />
        </div>
        <div className="scanner-camera-panel" hidden={!cameraActive}>
          <div className="camera-scanner camera-active">
            <video ref={videoRef} className="camera-preview active" muted playsInline />
            <div className="scanner-overlay" aria-hidden="true"><div className="qr-frame"><span /><span /><span /><span /></div></div>
          </div>
        </div>
        {scanProgress && <p className="scanner-progress" role="status">{scanProgress}</p>}
        <form className="scanner-reference" onSubmit={event=>{event.preventDefault();completeScan(pastedReference);}}>
          <label htmlFor="scanner-reference">{copy("ลิงก์หรือรหัส QR ของ VillaCheck", "VillaCheck QR link or code")}</label>
          <div className="scanner-reference-input">
            <input id="scanner-reference" type="text" placeholder="VC-…" autoCapitalize="none" autoComplete="off" maxLength={2048} disabled={preview || (busy && !cameraActive)} value={pastedReference} onChange={event=>setPastedReference(event.target.value)} />
            <button type="submit" className="outline-button" disabled={preview || (busy && !cameraActive) || !pastedReference.trim()}>{copy("ตรวจรหัส", "Check code")}</button>
          </div>
        </form>
        {errorMessage && <div className="scanner-error" role="alert"><Icon name="info" size={18} /><span>{errorMessage}</span></div>}
      </div>
      <p className="scan-security"><Icon name="shield" size={15} />{t("scan.security")}</p>
    </div>
  </main>;
}

function Footer({go,account,unified=false}:{go:(p:Page,item?:string)=>void;account:Account|null;unified?:boolean}){
 const {text}=usePublicLanguage();
 const {site}=useCms(),presentation=usePresentation(),t=useCopy();
 if(!presentation.footerVisible)return null;
 const footerHref=(href:string)=>{
  if(href==="#page=login"&&account)return `/#page=${accountHome(account)}`;
  if(/^#page=directory(?:&|$)/.test(href))return propertySearchHref(readPropertySearch(new URLSearchParams(href.slice(1))));
  return href.startsWith("#")?`/${href}`:href;
 };
 const footerColumns=presentation.footerColumns.filter(column=>column.visible).map(column=>({...column,links:column.links.filter(link=>link.visible
  && !/(?:(?:^|\/)admin(?:\/|[?#]|$)|(?:#|&)page=admin(?:-|&|$))/i.test(link.href)
  && !(unified&&/^#page=(?:owner-auth|owner-registration)(?:&|$)/.test(link.href)))})).filter(column=>column.links.length);
 return <footer className="public-footer"><div className="container footer-grid"><div className="footer-brand"><HomeLogoLink className="footer-logo" onNavigate={()=>go("home")}><Logo light/></HomeLogoLink><div className="footer-social">{site.facebook&&<a aria-label="Facebook" href={site.facebook} target="_blank" rel="noopener noreferrer"><Icon name="facebook" size={16}/></a>}{site.instagram&&<a aria-label="Instagram" href={site.instagram} target="_blank" rel="noopener noreferrer"><Icon name="instagram" size={16}/></a>}{site.line&&<a aria-label="LINE" href={site.line} target="_blank" rel="noopener noreferrer"><Icon name="message" size={16}/></a>}</div></div>
 {footerColumns.map(column=><div key={column.id}><strong>{text(column.title)}</strong>{column.links.map(link=><a key={link.id} href={footerHref(link.href)} {...(link.href.startsWith("https:")?{target:"_blank",rel:"noopener noreferrer"}:{})}>{link.href==="#page=login"&&account&&link.label==="เข้าสู่ระบบ"?text(accountLabel(account)):text(link.label)}</a>)}</div>)}
 <div className="footer-support"><strong>{t("footer.support")}</strong><button onClick={()=>go("help")}>{t("footer.help")}</button><button onClick={()=>go("contact")}>{t("footer.contact")}</button>{site.email&&<a href={`mailto:${site.email}`}><Icon name="mail" size={14}/>{t("footer.email")}</a>}{site.phone&&<a href={`tel:${site.phone.replace(/[^+0-9]/g,"")}`}><Icon name="phone" size={14}/>{t("footer.phone")}</a>}<small>{text(site.hours)}</small></div></div>
 <div className="container footer-bottom"><span>© {new Date().getFullYear()} {site.name}. {t("footer.copyright")}</span><div><button onClick={()=>go("privacy")}>{t("footer.privacy")}</button><button onClick={()=>go("terms")}>{t("footer.terms")}</button></div></div></footer>;
}

function AppContent() {
  usePublicLanguage();
  const {site}=useCms();
  const initialQrTracked=useRef(false);
  useEffect(()=>{if(initialQrTracked.current)return;initialQrTracked.current=true;const params=new URLSearchParams(window.location.hash.slice(1));if(params.get("page")==="verify"&&!/^\/admin(?:\/|$)/.test(window.location.pathname))trackQrScan(params.get("item")||"");},[]);
  const [page, navigate, selectedItem] = usePageNavigation<Page>();
  useEffect(()=>{markPublicScreen(page);},[page,selectedItem]);
  const [qrReference, setQrReference] = useState("");
  const [account, setAccount] = useState<Account | null>(null);
  const [accountLoaded,setAccountLoaded]=useState(false);
  const [unified,setUnified]=useState(false);
  const [internalAdminSetup,setInternalAdminSetup]=useState(process.env.NEXT_PUBLIC_ADMIN_ONLY==='true'),[releaseConfigLoaded,setReleaseConfigLoaded]=useState(false),[publicUserAccess,setPublicUserAccess]=useState(false);
  useEffect(()=>{let active=true;void api<{unifiedAuthEnabled?:boolean;internalAdminSetup?:boolean;publicUserAccessEnabled?:boolean}>("/config").then(c=>{if(active){setUnified(c.unifiedAuthEnabled===true);setInternalAdminSetup(c.internalAdminSetup===true);setPublicUserAccess(c.publicUserAccessEnabled===true);setReleaseConfigLoaded(true);}}).catch(()=>{});return()=>{active=false;};},[]);
  useEffect(() => {
    let active = true;
    let request = 0;
    const refresh = () => {
      const version = ++request;
      setAccountLoaded(false);
      void currentAccount().then(value => { if (active && version === request) setAccount(value); }).catch(error => {
        if (active && version === request && error instanceof ApiError && error.status === 401) setAccount(null);
      }).finally(()=>{if(active && version===request)setAccountLoaded(true);});
    };
    refresh();
    window.addEventListener("app-navigation", refresh);
    window.addEventListener("focus", refresh);
    window.addEventListener("auth-session-changed", refresh);
    return () => { active = false; window.removeEventListener("app-navigation", refresh); window.removeEventListener("focus", refresh); window.removeEventListener("auth-session-changed", refresh); };
  }, []);
  const [userLoggedIn, setUserLoggedIn] = useState(false);
  useEffect(()=>{if(accountLoaded&&page==="owner-registration"){if(!account)navigate("login");else if(account.role==="admin")navigate("admin-dashboard");else if(account.capabilities?.merchant)navigate("owner-dashboard");}},[accountLoaded,page,account,navigate]);
  const [reportReference, setReportReference] = useState("");


  const go = (next: Page, item?: string) => { navigate(unified&&next==="owner-auth"?(account?"user-dashboard":"login"):next, item); };
  useEffect(()=>{
    if(!unified||!page.startsWith("owner-")||page==="owner-guide")return;
    let active=true;
    void currentAccount().then(verified=>{
      if(!active)return;
      if(page==="owner-auth")navigate("user-dashboard");
      else if(verified.role!=="admin"&&!verified.capabilities?.merchant&&page!=="owner-registration")navigate("owner-registration");
    }).catch(error=>{if(active&&error instanceof ApiError&&error.status===401)navigate("login")});
    return()=>{active=false};
  },[unified,page,navigate]);
  useEffect(() => {
    if (page === "pricing" && accountLoaded) {
      if (account?.role === "merchant" || account?.capabilities?.merchant) navigate("owner-package");
      else { sessionStorage.setItem("villacheck-merchant-return", "owner-package"); navigate("owner-auth"); }
    }
  }, [page, account?.role, account?.capabilities?.merchant, accountLoaded, navigate]);
  const search = (query: string, province: string) => window.location.assign(propertySearchHref({query,province}));
  const backToSearch = () => window.location.assign(safePropertySearchReturn(new URLSearchParams(window.location.search).get("from")));
  const showVerificationResult = (reference: string) => {
    let code = reference.trim();
    try { const url = new URL(code); code = new URLSearchParams(url.hash.slice(1)).get("item") || code; } catch { /* Raw QR reference. */ }
    trackQrScan(code);
    sessionStorage.setItem("villacheck-scan-reference",code);
    setQrReference(code);
    go("verify", code);
  };
  const submitReport = async (report: Omit<UserReport, "reference" | "guest">) => {
    const result=await api<{reference:string;linkedToUser:boolean}>("/public/reports",report);
    setReportReference(result.reference);setUserLoggedIn(result.linkedToUser);go("villa-report-success",result.reference);
  };
  const isPublicInfoPage = ["cms-page", "about", "verification-standard", "articles", "article-detail", "owner-guide", "help", "contact", "privacy", "terms", "social-facebook", "social-instagram", "social-line", "gallery"].includes(page);
  const isOwnerPage = page.startsWith("owner-") && !isPublicInfoPage && !["owner-auth", "owner-registration", "owner-information", "owner-onboarding-villa", "owner-select-villa"].includes(page);
  const isAdminPage = page.startsWith("admin-");
  const guestPrecheck=page==="user-precheck"&&!account;
  const isUserPage = page.startsWith("user-")&&!guestPrecheck;
  const content =
    page === "business-owner-workspace" ? <PortalShell role="Business Owner" page={page} go={go}><OwnerWorkspace/></PortalShell> :
    ["user-membership","owner-membership","admin-membership"].includes(page) ? <PortalShell role={page==="admin-membership"?"Admin":page==="owner-membership"?"Merchant":"User"} page={page} go={go}><IntegratedMembership role={page==="admin-membership"?"admin":page==="owner-membership"?"merchant":"user"}/></PortalShell> :
    page === "admin-verify" ? <PortalShell role="Admin" page={page} go={go}><MerchantVerification reference={selectedItem} go={go} adminView/></PortalShell> :
    page === "admin-audit-log" ? <PortalShell role="Admin" page={page} go={go}><AdminAuditLog/></PortalShell> :
    page === "admin-login" ? <AdminLogin go={go}/> :
    page === "home" ? <Home go={go} onSearch={search} /> :
    page === "not-found" ? <main className="container"><h1>404</h1><p>{uiText("ไม่พบหน้าที่ต้องการ")}</p><button type="button" onClick={()=>go("home")}>{uiText("กลับหน้าหลัก")}</button></main> : page === "directory" ? <Directory /> :
    page === "detail" ? <MerchantVerification go={go} reference={selectedItem || qrReference} onBackToSearch={backToSearch} /> :
    page === "scan" ? <ScanQr go={go} onVerified={showVerificationResult} /> :
    page === "verify" ? <MerchantVerification go={go} reference={selectedItem || qrReference} onBackToSearch={backToSearch} /> :
    page === "pricing" ? <main className="container"><p role="status">{uiText("กำลังเข้าสู่ Member Room…")}</p></main> :
    isPublicInfoPage ? <PublicInfoPage page={page} go={go} selectedArticle={selectedItem} /> :
    page === "villa-report" ? <PublicReportPage onSubmit={submitReport} reference={selectedItem} /> :
    page === "villa-report-success" ? <PublicReportSuccess go={go} reference={selectedItem||reportReference} linkedToUser={userLoggedIn} /> :
    page === "user-registration" ? <UserRegistration go={go} reference={selectedItem} /> :
    page === "admin-receiving-bank" ? <AdminReceivingBank go={go}/> :
    page==="admin-villa-page" ? <AdminVillaPage key={selectedItem} id={selectedItem} go={go}/> :
    page === "admin-archived-villas" ? <AdminArchivedVillas go={go}/> :
    ["admin-approved-villas","admin-subscriptions"].includes(page) ? <AdminApprovedVillas go={go}/> :
    ["admin-pending-villas","admin-owner-verification"].includes(page) ? <AdminPendingVillas go={go}/> :
    page === "admin-cms" ? <AdminCms go={go} renderPreview={(target,reference)=><><Header page={target} go={()=>{}} account={null} preview/>{target==="directory"?<Directory preview/>:target==="scan"?<ScanQr go={()=>{}} onVerified={()=>{}} preview/>:target==="login"?<LoginPage go={()=>{}}/>:target==="owner-auth"?<LoginPage go={()=>{}} accountType="merchant"/>:target==="user-registration"?<UserRegistration go={()=>{}} reference=""/>:target==="owner-registration"?<OwnerRegistration go={()=>{}}/>:target==="verify"?(reference?<MerchantVerification go={()=>{}} reference={reference} preview/>:<p>กรอก QR ของที่พัก แล้วกดแสดงที่พัก</p>):target==="villa-report"?<PublicReportPage onSubmit={async()=>{}}/>:<PublicInfoPage page={target} go={()=>{}}/>}<Footer go={()=>{}} account={null}/></>} renderHome={<><Header page="home" go={()=>{}} account={null} preview/><Home go={()=>{}} onSearch={()=>{}}/><FooterAd/><Footer go={()=>{}} account={null}/></>}/> :
    ["admin-packages","admin-leads","admin-settings","admin-advertising","admin-reviews"].includes(page) ? <AdminBusiness page={page} go={go} /> :
    ["admin-users","admin-owners"].includes(page) ? <AdminAccounts role={page === "admin-users" ? "user" : "merchant"} go={go}/> :
    page === "user-profile" ? <UserProfile go={go}/> :
    page === "user-precheck" ? guestPrecheck ? <GuestPrecheck key={selectedItem} go={go} item={selectedItem}/> : <RegistryPrecheck go={go} item={selectedItem}/> :
    ["admin-tickets","admin-owners","admin-checks","admin-reports","admin-qr","owner-analytics","owner-reports"].includes(page) || page.startsWith("user-") ? <OperationsPortal page={page} go={go} item={selectedItem} /> :
    page === "login" ? <LoginPage reference={selectedItem} go={go} onAuthenticated={role => setUserLoggedIn(role === "User")} /> :
    page === "owner-auth" ? <OwnerPackageAuth go={go} /> :
    page === "owner-information" || page === "owner-profile" ? <MerchantProfile page={page} go={go} /> :
    page === "owner-registration" ? <OwnerRegistration go={go} /> :
    page === "owner-onboarding-villa" ? <Backoffice page={page} go={go} initialItem={selectedItem} /> :
    page === "owner-select-villa" ? <Backoffice page="owner-villas" go={go} /> :
    page === "package-confirmation" ? <Backoffice page="owner-package" go={go} /> :
    page === "package-request-pending" ? <Backoffice page="owner-package" go={go} /> :
    isOwnerPage ? <Backoffice page={page} go={go} initialItem={selectedItem} /> :
    isAdminPage ? <Backoffice page={page} go={go} initialItem={selectedItem} /> :
    <UserPages page={page} go={go} reports={[]} selectedReference={selectedItem} />;
  const cmsRole=isOwnerPage?"Merchant":isUserPage&&page!=="user-registration"?"User":null;
  const cmsContent=cmsRole?<PortalShell role={cmsRole} page={page} go={go}>{content}</PortalShell>:content;
  const showPublicHeader = page!=="business-owner-workspace" && !isAdminPage && !isOwnerPage && (!isUserPage || page === "user-registration");
  const showPublicFooter = ["home", "directory", "detail", "pricing", "scan", "verify", "villa-report", "villa-report-success"].includes(page) || isPublicInfoPage;
  if(!releaseConfigLoaded)return <main role="status">VillaCheck — กำลังตรวจสอบการเข้าถึง / Checking access…</main>;
  const restrictedPublicForm=internalAdminSetup&&!(publicUserAccess&&page==="user-registration")&&["owner-registration","user-registration","contact","villa-report"].includes(page);
  const visibleContent=restrictedPublicForm?<><div className="container" role="status"><p>{uiText("ส่วนนี้ยังไม่เปิดให้ใช้งาน")}</p></div><fieldset disabled style={{border:0,margin:0,padding:0,minWidth:0}}>{cmsContent}</fieldset></>:cmsContent;
  return <div className={`app${showPublicHeader?" app-public-header":""}`} style={{"--cms-accent":site.accent} as React.CSSProperties}><LocaleValidation/>{showPublicHeader && <Header page={page} go={go} account={account} unified={unified} />}{!isAdminPage&&!isOwnerPage&&!isUserPage&&<DemoNotice/>}{isAdminPage&&page!=="admin-login"?<AdminAccess go={go}>{content}</AdminAccess>:visibleContent}{page==="home"&&<FooterAd/>}{showPublicFooter && <Footer go={go} account={account} unified={unified} />}</div>;
}

export default function App() { return <BusinessReadinessProvider><CmsProvider><AppContent/></CmsProvider></BusinessReadinessProvider>; }
