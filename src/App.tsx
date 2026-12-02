import type {PublicDirectoryVilla} from "./propertyFacts";
import Icon from "./Icon";
import {markPublicScreen} from "./publicMetrics";
import {trackQrScan} from "./qrScanTracking";
import dynamic from "next/dynamic";
import {decodeQrImage} from "./decodeQrImage";
import LocaleValidation from "./LocaleValidation";
import {BusinessReadinessProvider, useReleaseConfiguration} from "./BusinessReadiness";
import RouteFeedback, {routeFeedbackVariant} from "./RouteFeedback";
import {uiText,getLocale} from "./uiLanguage";
import {propertyCount} from "./propertyFacts";
import {propertyName} from "./propertyNames";
import PropertyTrust from "./PropertyTrust";
import {normalizeProvince,provinceName} from "../server/thai-provinces.mjs";
import {publishedProvinces} from "./publishedProvinces";
import {localeTag} from "./uiLanguage";
import {translateMenu} from "./menuLanguage";
import LanguageSwitcher,{usePublicLanguage} from "./publicLanguage";
import DemoPhoto from "./DemoPhoto"
import {onPublicVillaRefresh} from "./publicVillaRefresh";
import {useCopy,usePresentation} from "./cms";
import HomeLogoLink from "./HomeLogoLink";
import Home from "./HomePage";
import FooterAd from "./FooterAd";
import {publicNavigation} from "../server/cms-home-config.mjs";
import {publicVillaHref, qrReference as parseQrReference} from "./qrReference";
import {propertySearchHref, readPropertySearch, safePropertySearchReturn, type PropertySearch} from "./public-search";
import DemoNotice from "./DemoNotice";
import { CmsProvider, useCms } from "./cms";
import type { Account } from "./merchantStore";
import { api, ApiError, currentAccount, logout } from "./api";
import { usePageNavigation } from "./navigation";
import { useEffect, useRef, useState } from "react";
import type { BrowserQRCodeReader, IScannerControls } from "@zxing/browser";
import { PortalShell, LoginPage, OwnerPackageAuth, OwnerRegistration, PublicInfoPage, PublicReportPage, PublicReportSuccess, type Page, type UserReport, UserPages } from "./prototype";

const routeLoading = () => <RouteFeedback variant={typeof window === "undefined" ? "private" : routeFeedbackVariant(window.location.pathname,window.location.hash)}/>;
const AdminAccess = dynamic(() => import("./AdminAccess"), { loading: routeLoading });
const AdminAccounts = dynamic(() => import("./AdminAccounts"), { loading: routeLoading });
const AdminApprovedVillas = dynamic(() => import("./AdminApprovedVillas"), { loading: routeLoading });
const AdminArchivedVillas = dynamic(() => import("./AdminArchivedVillas"), { loading: routeLoading });
const AdminAuditLog = dynamic(() => import("./AdminAuditLog"), { loading: routeLoading });
const AdminBusiness = dynamic(() => import("./AdminBusiness"), { loading: routeLoading });
const AdminCms = dynamic(() => import("./AdminCms"), { loading: routeLoading });
const AdminLogin = dynamic(() => import("./AdminLogin"), { loading: routeLoading });
const AdminPendingVillas = dynamic(() => import("./AdminPendingVillas"), { loading: routeLoading });
const StaffTrustReview = dynamic(() => import("./StaffTrustReview"), { loading: routeLoading });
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

function Badge({ pending = false, children = "ตรวจสอบข้อมูลแล้ว" }: { pending?: boolean; children?: React.ReactNode }) {
  return <span className={`badge ${pending ? "badge-pending" : ""}`}><span className="badge-icon"><Icon name={pending ? "clock" : "check"} size={12} /></span>{typeof children==="string"?uiText(children):children}</span>;
}

const accountHome = (account: Account): Page => account.role === "admin" ? "admin-dashboard" : account.unifiedAuthEnabled ? "user-dashboard" : account.role === "merchant" ? "owner-dashboard" : "user-dashboard";
const accountLabel = (account: Account) => `บัญชี ${account.role === "admin" ? "ผู้ดูแลระบบ" : account.role === "merchant" ? "ผู้ประกอบการ" : "ผู้ใช้งาน"}`;

function Header({ page, go, account, preview=false, unified=false, overHero=false }: { page: Page; go: (page: Page) => void; account: Account | null; preview?:boolean;unified?:boolean;overHero?:boolean }) {
  const t=useCopy();
  const {locale}=usePublicLanguage();
  const menuText=(value:string)=>translateMenu(value,locale);
  const {navigation,home}=useCms();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [logoutError, setLogoutError] = useState("");
  const [atHeroTop, setAtHeroTop] = useState(false);
  const header = useRef<HTMLElement>(null);
  const accountMenu = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const app = header.current?.parentElement;
    const marker = overHero && app?.querySelector(".home-page > .home-masthead:first-child .home-nav-marker");
    if (!app || !marker || !("IntersectionObserver" in window)) return;

    const update = () => {
      const top = marker.getBoundingClientRect().top;
      setAtHeroTop(top >= 0 && top <= 12 && !app.querySelector(":scope > .demo-notice"));
    };
    update();
    const observer = new IntersectionObserver(update);
    observer.observe(marker);
    const noticeChanges = new MutationObserver(update);
    noticeChanges.observe(app, {childList:true});
    return () => {observer.disconnect(); noticeChanges.disconnect(); setAtHeroTop(false);};
  }, [overHero, home.sections, home.discovery?.visible]);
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

  const transparent = overHero && atHeroTop;
  return <header ref={header} className={`header vc-v2-header public-editorial-header${overHero ? " home-hero-header" : ""}${transparent ? " is-hero-top" : ""}`}>
    <div className="container nav">
      <HomeLogoLink className="logo-button" onNavigate={() => navigate("home")}/>
      <nav id="public-menu" className={mobileMenuOpen ? "mobile-open" : ""} aria-label={locale === "en" ? "Main menu" : "เมนูหลัก"}>
        {publicNavigation(navigation).filter(n=>n.visible && !(unified&&/^#page=(?:owner-auth|owner-registration)(?:&|$)/.test(n.href)) && !(account && ["#page=login","#page=owner-auth","#page=admin-login"].includes(n.href))).map(n=><button key={n.id} className={n.href===`#page=${page}`?"active":""} onClick={()=>{if(preview)return;setMobileMenuOpen(false);if(n.href==="#how"){showHowItWorks();}else if(n.href.startsWith("https:")){window.open(n.href,"_blank","noopener,noreferrer");}else{if(account && ["#page=login","#page=owner-auth","#page=admin-login"].includes(n.href)) go(accountHome(account)); else window.location.hash=n.href;}}}>{account && ["#page=login","#page=owner-auth","#page=admin-login"].includes(n.href) ? menuText(accountLabel(account)) : menuText(n.label)}</button>)}
        <div className="vc-v2-mobile-languages"><LanguageSwitcher compact/></div>
      </nav>
      <div className="nav-actions"><div className="vc-v2-desktop-languages"><LanguageSwitcher compact/></div>{account && <div className="nav-account" ref={accountMenu}><button className="outline-button nav-account-button" title={`${account.name} · ${accountLabel(account)}`} aria-expanded={accountMenuOpen} aria-controls="account-dropdown" onClick={() => setAccountMenuOpen(open => !open)}><span className="nav-session-status" role="status"><span aria-hidden="true">●</span> {menuText(uiText("เข้าสู่ระบบอยู่"))}</span><strong>{menuText(accountLabel(account))} <span aria-hidden="true">▾</span></strong></button>{accountMenuOpen && <div id="account-dropdown" className="account-dropdown"><strong>{account.name}</strong><button onClick={() => navigate(accountHome(account))}>{locale==="en"?"Go to account":uiText("ไปยังบัญชี")}</button><button disabled={loggingOut} onClick={() => void signOut()}>{menuText(loggingOut ? uiText("กำลังออกจากระบบ…") : uiText("ออกจากระบบ"))}</button>{logoutError && <p role="alert">{logoutError}</p>}</div>}</div>}<button aria-label={menuText(t("header.qr"))} className="primary-button nav-qr-button" onClick={() => navigate("scan")}><Icon name="qr" size={17} /><span>{menuText(t("header.qr"))}</span></button><button className="mobile-menu-button" aria-label={menuText(mobileMenuOpen ? uiText("ปิดเมนู") : uiText("เปิดเมนู"))} aria-expanded={mobileMenuOpen} aria-controls="public-menu" onClick={() => setMobileMenuOpen(open => !open)}><Icon name={mobileMenuOpen ? "close" : "menu"} size={22} /></button></div>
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

function Directory({ preview = false }: { preview?: boolean }) {
  const t=useCopy();
  const en=getLocale()==="en";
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
  useEffect(()=>{let active=true;const request=new AbortController();const timeout=window.setTimeout(()=>request.abort(),15000);setDirectoryLoading(true);setDirectoryError(false);void api<{villas:PublicDirectoryVilla[]}>("/public/villas",undefined,{signal:request.signal}).then(data=>{if(active)setLiveVillas(data.villas.map(v=>({...v,createdAt:v.updated || v.createdAt,updated:v.updated ? new Date(v.updated).toLocaleDateString(localeTag(),{day:"numeric",month:"short",year:"numeric",timeZone:"Asia/Bangkok"}) : "ยังไม่มีข้อมูลวันที่ตรวจ",status:({ACTIVE:"ตรวจสอบข้อมูลแล้ว",EXPIRED:"หมดอายุ",SUSPENDED:"ถูกระงับ",INACTIVE:"ปิดใช้งาน",PENDING:"รอตรวจสอบ"} as Record<string,string>)[v.qrStatus] || v.qrStatus})));}).catch(()=>{if(active)setDirectoryError(true);}).finally(()=>{window.clearTimeout(timeout);if(active)setDirectoryLoading(false)});return()=>{active=false;window.clearTimeout(timeout);request.abort();};},[directoryRefresh]);
  const presentation=usePresentation();
  const provinces=publishedProvinces(liveVillas,presentation.provinces);
  const filtered = [...liveVillas]
    .filter(v => `${v.name} ${v.nameEn || ""}`.toLowerCase().includes(query.trim().toLowerCase()))
    .filter(v => !province || (normalizeProvince(v.province)??v.province) === (normalizeProvince(province)??province))
    .filter(v => !status || v.status === status)
    .filter(v => !guests || (guests === "unknown" ? v.guestCapacity == null : v.guestCapacity != null && (guests === "small" ? v.guestCapacity <= 8 : guests === "medium" ? v.guestCapacity >= 9 && v.guestCapacity <= 14 : v.guestCapacity >= 15)))
    .sort((a, b) => sort === "A–Z" ? a.name.localeCompare(b.name) : Date.parse(b.createdAt)-Date.parse(a.createdAt));
  return <main className="page-bg vc-v2-directory">
    <div className="page-hero container"><span className="kicker">{t("directory.kicker")}</span><h1>{t("directory.title")}</h1><p>{t("directory.description")}</p></div>
    <form role="search" className="container filter-panel" onSubmit={e=>{e.preventDefault();resultsHeading.current?.focus();}}>
      <label className="wide"><span>{t("directory.search")}</span><div><Icon name="search" /><input aria-label={t("directory.search")} maxLength={120} value={query} onChange={e=>changeFilters({query:e.target.value})} placeholder={t("directory.placeholder")} /></div></label>
      <label><span>{uiText("จังหวัด")}</span><div><Icon name="pin" /><select aria-label={en?"Province":"จังหวัด"} value={province} onChange={e=>changeFilters({province:e.target.value})}><option value="">{uiText("ทุกจังหวัด")}</option>{provinces.map(item => <option key={item} value={item}>{provinceName(item,getLocale())}</option>)}</select></div></label>
      <label><span>{uiText("จำนวนผู้พัก")}</span><div><Icon name="users" /><select aria-label={uiText("จำนวนผู้พัก")} value={guests} onChange={e=>changeFilters({guests:e.target.value})}><option value="">{uiText("ไม่จำกัด")}</option><option value="small">{uiText("1–8 คน")}</option><option value="medium">{uiText("9–14 คน")}</option><option value="large">{uiText("15 คนขึ้นไป")}</option><option value="unknown">{uiText("ยังไม่ระบุ")}</option></select></div></label>
      <label><span>{getLocale()==="en"?"QR status":"สถานะ QR"}</span><div><Icon name="shield" /><select aria-label={en?"QR status":"สถานะ QR"} value={status} onChange={e=>changeFilters({status:e.target.value})}><option value="">{uiText("ทุกสถานะ")}</option><option value={"ตรวจสอบข้อมูลแล้ว"}>{getLocale()==="en"?"QR active":"QR ใช้งานได้"}</option><option value={"รอตรวจสอบ"}>{uiText("รอตรวจสอบ")}</option></select></div></label>
      <button className="primary-button" type="submit"><Icon name="search" size={18} />{uiText("ค้นหา")}</button>
    </form>
    <section className="container directory-results">
      <div className="results-head"><div><h2 ref={resultsHeading} tabIndex={-1}>{getLocale()==="en"?"Property search results":"ผลการค้นหาที่พัก"}</h2>{!directoryLoading&&!directoryError&&<p>{uiText("แสดง ")}{filtered.length}{uiText(" รายการ")}</p>}</div><select aria-label={uiText("เรียงลำดับ")} value={sort} onChange={e=>changeFilters({sort:e.target.value})}><option value="ล่าสุด">{uiText("อัปเดตล่าสุด")}</option><option value={"A–Z"}>A–Z</option></select></div>
      {directoryLoading ? <div className="villa-grid directory-grid vc-delay-grid vc-data-wait" role="status" aria-label={en?"Loading properties":"กำลังโหลดที่พัก"}>{[0,1,2].map(i=><div className="vc-v2-directory-skeleton" key={i} aria-hidden="true"/>)}</div> : directoryError ? <div className="empty-results"><p role="alert">{en?"Could not load the property list":"โหลดรายชื่อที่พักไม่สำเร็จ"}</p><button className="outline-button" onClick={()=>setDirectoryRefresh(n=>n+1)}>{uiText("ลองอีกครั้ง")}</button></div> : filtered.length ? <div className="villa-grid directory-grid">{filtered.map(v => <div key={v.qr}><VillaCard villa={v} href={publicVillaHref(v.qr,v.nameEn||v.name,searchHref)} preview={preview} /></div>)}</div> : <div className="empty-results vc-v2-directory-empty"><strong>{en?"No matching property in the registry":"ไม่พบที่พักที่ตรงกับการค้นหา"}</strong><ul><li>{en?"Try the name in Thai or English, or clear the filters.":"ลองชื่อภาษาไทยหรืออังกฤษ หรือล้างตัวกรอง"}</li><li>{en?"Ask for the property's VillaCheck QR and scan it.":"ขอ QR ของที่พักแล้วลองสแกน"}</li><li>{en?"Confirm the official booking contact before paying.":"ยืนยันช่องทางจองทางการก่อนโอนมัดจำ"}</li></ul><div className="vc-v2-directory-empty-actions"><button className="outline-button" onClick={()=>changeFilters(readPropertySearch())}>{uiText("ล้างตัวกรอง")}</button><a href="/#page=scan">{en?"Scan QR":"สแกน QR"}</a><a href="/#page=owner-guide">{en?"Register a property":"แนะนำที่พักให้ลงทะเบียน"}</a></div></div>}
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
    <div className="verify-top"><div className="container"><HomeLogoLink className="logo-button" onNavigate={()=>{stopCamera();go("home")}} onDark/><button onClick={() => { stopCamera(); go("home"); }}><Icon name="close" />{t("scan.close")}</button></div></div>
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

function Footer({go,account,unified=false,home=false}:{go:(p:Page,item?:string)=>void;account:Account|null;unified?:boolean;home?:boolean}){
 const {text}=usePublicLanguage();
 const {site}=useCms(),presentation=usePresentation(),t=useCopy();
 const [narrow,setNarrow]=useState(false);
 useEffect(()=>{
   if(!home)return;
   const screen=window.matchMedia("(max-width: 760px)");
   const resize=()=>setNarrow(screen.matches);
   resize();
   screen.addEventListener("change",resize);
   return ()=>screen.removeEventListener("change",resize);
 },[home]);
 if(!presentation.footerVisible)return null;
 const footerHref=(href:string)=>{
  if(href==="#page=login"&&account)return `/#page=${accountHome(account)}`;
  if(/^#page=directory(?:&|$)/.test(href))return propertySearchHref(readPropertySearch(new URLSearchParams(href.slice(1))));
  return href.startsWith("#")?`/${href}`:href;
 };
 const footerColumns=presentation.footerColumns.filter(column=>column.visible).map(column=>({...column,links:column.links.filter(link=>link.visible
  && !/(?:(?:^|\/)admin(?:\/|[?#]|$)|(?:#|&)page=admin(?:-|&|$))/i.test(link.href)
  && !(unified&&/^#page=(?:owner-auth|owner-registration)(?:&|$)/.test(link.href)))})).filter(column=>column.links.length);
 return <footer className={home ? "public-footer home-footer" : "public-footer"}><div className="container footer-grid"><div className="footer-brand"><HomeLogoLink className="footer-logo" onNavigate={()=>go("home")} onDark/><div className="footer-social">{site.facebook&&<a aria-label="Facebook" href={site.facebook} target="_blank" rel="noopener noreferrer"><Icon name="facebook" size={16}/></a>}{site.instagram&&<a aria-label="Instagram" href={site.instagram} target="_blank" rel="noopener noreferrer"><Icon name="instagram" size={16}/></a>}{site.line&&<a aria-label="LINE" href={site.line} target="_blank" rel="noopener noreferrer"><Icon name="message" size={16}/></a>}</div></div>
 {footerColumns.map(column=>{
   const title=text(column.title);
   const links=column.links.map(link=><a key={link.id} href={footerHref(link.href)} {...(link.href.startsWith("https:")?{target:"_blank",rel:"noopener noreferrer"}:{})}>{link.href==="#page=login"&&account&&link.label==="เข้าสู่ระบบ"?text(accountLabel(account)):text(link.label)}</a>);
   if(!home||!narrow)return <div key={column.id}><strong>{title}</strong>{links}</div>;
   if(column.links.length===1&&text(column.links[0].label)===title)return <div key={column.id} className="home-footer-direct">{links[0]}<Icon name="chevron-right" size={17}/></div>;
   return <details className="home-footer-group" key={column.id}><summary>{title}<Icon name="chevron-down" size={17}/></summary><div>{links}</div></details>;
 })}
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
  const {config,failed:configFailed,retry:retryConfig}=useReleaseConfiguration();
  const unified=config?.unifiedAuthEnabled===true,internalAdminSetup=config?.internalAdminSetup===true,publicUserAccess=config?.publicUserAccessEnabled===true;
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
    page==="admin-property-trust" ? <StaffTrustReview item={selectedItem} go={go}/> :
    page === "admin-archived-villas" ? <AdminArchivedVillas go={go}/> :
    ["admin-approved-villas","admin-subscriptions"].includes(page) ? <AdminApprovedVillas go={go}/> :
    ["admin-pending-villas","admin-owner-verification"].includes(page) ? <AdminPendingVillas go={go} ownerVerification={page==="admin-owner-verification"}/> :
    page === "admin-cms" ? <AdminCms go={go} renderPreview={(target,reference)=><><Header page={target} go={()=>{}} account={null} preview/>{target==="directory"?<Directory preview/>:target==="scan"?<ScanQr go={()=>{}} onVerified={()=>{}} preview/>:target==="login"?<LoginPage go={()=>{}}/>:target==="owner-auth"?<LoginPage go={()=>{}} accountType="merchant"/>:target==="user-registration"?<UserRegistration go={()=>{}} reference=""/>:target==="owner-registration"?<OwnerRegistration go={()=>{}}/>:target==="verify"?(reference?<MerchantVerification go={()=>{}} reference={reference} preview/>:<p>กรอก QR ของที่พัก แล้วกดแสดงที่พัก</p>):target==="villa-report"?<PublicReportPage onSubmit={async()=>{}}/>:<PublicInfoPage page={target} go={()=>{}}/>}<Footer go={()=>{}} account={null}/></>} renderHome={<><Header page="home" go={()=>{}} account={null} preview/><Home go={()=>{}} onSearch={()=>{}}/><FooterAd/><Footer go={()=>{}} account={null} home/></>}/> :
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
  const guardedEditor=page==="owner-villa-edit"||page==="owner-add-villa";
  const cmsRole=isOwnerPage&&!guardedEditor?"Merchant":isUserPage&&page!=="user-registration"?"User":null;
  const cmsContent=cmsRole?<PortalShell role={cmsRole} page={page} go={go}>{content}</PortalShell>:content;
  const showPublicHeader = page!=="business-owner-workspace" && !isAdminPage && !isOwnerPage && (!isUserPage || page === "user-registration");
  const showPublicFooter = ["home", "directory", "detail", "pricing", "scan", "verify", "villa-report", "villa-report-success"].includes(page) || isPublicInfoPage;
  const staffEditor=page==="admin-cms"||page==="admin-packages"||page==="admin-advertising";
  const publicHeader=showPublicHeader?<Header page={page} go={go} account={account} unified={unified} overHero={Boolean(config) && page==="home"}/>:null;
  if(!config){
    const variant=routeFeedbackVariant(window.location.pathname,window.location.hash);
    if(variant==="private")return configFailed?<RouteFeedback initial variant="private" state="error" onRetry={retryConfig}/>:<RouteFeedback initial variant="private"/>;
    const en=getLocale()==="en";
    const place=page==="directory"?(en?"Loading the property list…":"กำลังโหลดรายชื่อที่พัก…"):page==="verify"||page==="detail"?(en?"Loading property details…":"กำลังเปิดข้อมูลที่พัก…"):(en?"Opening VillaCheck…":"กำลังเปิด VillaCheck…");
    const issue=page==="directory"?(en?"Could not load the property list":"โหลดรายชื่อที่พักไม่สำเร็จ"):(en?"Could not open this page":"เปิดหน้านี้ไม่สำเร็จ");
    return <div className="app app-public-header">{publicHeader}<main className="vc-boot-public" data-loading={!configFailed||undefined} data-villacheck-loading>
      {configFailed?<RouteFeedback variant="public" state="error" title={issue} onRetry={retryConfig}/>:<RouteFeedback variant="public" title={place}/>}
    </main></div>;
  }
  const restrictedPublicForm=internalAdminSetup&&!(publicUserAccess&&page==="user-registration")&&["owner-registration","user-registration","contact","villa-report"].includes(page);
  const visibleContent=restrictedPublicForm?<><div className="container" role="status"><p>{uiText("ส่วนนี้ยังไม่เปิดให้ใช้งาน")}</p></div><fieldset disabled style={{border:0,margin:0,padding:0,minWidth:0}}>{cmsContent}</fieldset></>:cmsContent;
  return <div className={`app${showPublicHeader?" app-public-header":""}`} style={{"--cms-accent":site.accent} as React.CSSProperties}><LocaleValidation/>{publicHeader}{!isAdminPage&&!isOwnerPage&&!isUserPage&&<DemoNotice/>}{isAdminPage&&page!=="admin-login"?<AdminAccess page={page} go={go}>{staffEditor?content:<PortalShell role="Admin" page={page} go={go}>{content}</PortalShell>}</AdminAccess>:visibleContent}{page==="home"&&<FooterAd/>}{showPublicFooter && <Footer go={go} account={account} unified={unified} home={page==="home"} />}</div>;
}

export default function App() { return <BusinessReadinessProvider><CmsProvider><AppContent/></CmsProvider></BusinessReadinessProvider>; }
