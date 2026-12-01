import {useCallback, useEffect, useRef, useState, type RefObject} from "react";
import {provinceName} from "../server/thai-provinces.mjs";
import {carouselIntervalMs} from "../server/carousel-timing.mjs";
import Icon from "./Icon";
import {propertyName} from "./propertyNames";
import type {PublicDirectoryVilla} from "./propertyFacts";
import {publicVillaHref} from "./qrReference";
import {useUiLanguage} from "./uiLanguage";

type Props = {
  villas: PublicDirectoryVilla[];
  status: "loading" | "ready" | "error";
  onRetry: () => void;
  intro: boolean;
  showRegistry: boolean;
  interval?: number;
  usingLookup: boolean;
};

function coverSource(villa: PublicDirectoryVilla) {
  return !villa.isDemo && !villa.demoImage && /^\/api\/public\/(?:villa-photo|property-media-file)\/[a-f\d-]{36}$/i.test(villa.photoUrl) ? villa.photoUrl : "";
}

type PhotoFormat = "portrait" | "landscape" | "failed";
type UpdatePhoto = (key: string, format?: PhotoFormat) => void;

function PhotoLayer({src, photoKey, format, active, update}: {src: string; photoKey: string; format?: PhotoFormat; active: boolean; update: UpdatePhoto}) {
  useEffect(() => () => update(photoKey), [photoKey, update]);
  if (!src || format === "failed") return null;
  return <img className={`home-slide-photo${active && format ? " is-active" : ""}`} data-format={format}
    src={src} alt="" width={1440} height={780} fetchPriority={active ? "high" : "low"}
    onLoad={event => {const img = event.currentTarget; update(photoKey, img.naturalWidth < img.naturalHeight ? "portrait" : "landscape");}}
    onError={() => update(photoKey, "failed")}/>;
}

function usePlaybackEnvironment(stage: RefObject<HTMLElement | null>, enabled: boolean) {
  const [environment, setEnvironment] = useState({visible: false, reduced: true});
  useEffect(() => {
    if (!enabled || !stage.current) return;
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let inView = !("IntersectionObserver" in window);
    const sync = () => setEnvironment({visible: inView && !document.hidden, reduced: motion.matches});
    const observer = "IntersectionObserver" in window ? new IntersectionObserver(([entry]) => {
      inView = entry.isIntersecting && entry.intersectionRatio > 0;
      sync();
    }) : null;
    observer?.observe(stage.current);
    motion.addEventListener("change", sync);
    document.addEventListener("visibilitychange", sync);
    sync();
    return () => {observer?.disconnect(); motion.removeEventListener("change", sync); document.removeEventListener("visibilitychange", sync);};
  }, [stage, enabled]);
  return environment;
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
  return summary.qr?.status === "VERIFIED" ? (en ? "QR active" : "QR ใช้งานได้") + " · " + accountLabel : accountLabel;
}

function PropertyCaption({villa, locale, active, photo}: {
  villa: PublicDirectoryVilla; locale: "th" | "en"; active: boolean; photo?: "missing" | "failed";
}) {
  const en = locale === "en";
  const detail = <>
    {villa.province && <span className="home-property-place"><Icon name="pin" size={14}/>{provinceName(villa.province, locale)}</span>}
    <div className="home-property-caption"><h2><span>{propertyName(villa, locale)}</span><Icon name="arrow-up-right" size={17}/></h2>
      <span>{cardSummary(villa, en)}</span></div>
  </>;
  return <div className="home-caption-frame" aria-hidden={active ? undefined : true}>
    {active ? <a className="home-property-card" href={publicVillaHref(villa.qr, villa.nameEn || villa.name)}>{detail}
      <span className="home-sr-only">{en ? "Open property profile" : "เปิดโปรไฟล์ที่พัก"}</span></a> : detail}
    {photo && <span className={active ? "home-photo-note home-photo-placeholder" : "home-photo-note"}>{photo === "missing"
      ? (en ? "No public photo" : "ยังไม่มีภาพเผยแพร่") : (en ? "Photo could not be loaded" : "โหลดรูปที่พักไม่ได้")}</span>}
  </div>;
}

export default function HomeVillaShowcase({villas, status, onRetry, intro, showRegistry, interval, usingLookup}: Props) {
  const {locale} = useUiLanguage();
  const en = locale === "en";
  const count = showRegistry ? villas.length : 0;
  const multiple = count > 1;
  const stage = useRef<HTMLElement>(null);
  const touch = useRef<{x: number; y: number} | null>(null);
  const suppressTapUntil = useRef(0);
  const [frame, setFrame] = useState({id: "", previous: ""});
  const [preparedFor, setPreparedFor] = useState("");
  const [formats, setFormats] = useState<Record<string, PhotoFormat>>({});
  const [intent, setIntent] = useState<"auto" | "paused" | "playing">("auto");
  const [hovered, setHovered] = useState(false);
  const {visible, reduced} = usePlaybackEnvironment(stage, multiple);
  const index = Math.max(0, villas.findIndex(item => item.id === frame.id));
  const villa = count ? villas[index] : undefined;
  const id = villa?.id ?? "";
  const nextId = multiple ? villas[(index + 1) % count].id : "";
  const src = villa ? coverSource(villa) : "";
  const activeFormat = formats[id + src];
  const ready = !src || activeFormat !== undefined;
  const hasPhoto = Boolean(src && activeFormat && activeFormat !== "failed");
  const updatePhoto = useCallback<UpdatePhoto>((key, format) => setFormats(previous => {
    if (previous[key] === format) return previous;
    const next = {...previous};
    if (format) next[key] = format;
    else delete next[key];
    return next;
  }), []);
  const rotating = multiple && visible && !reduced && !usingLookup && intent !== "paused" && (!hovered || intent === "playing");
  const hold = Math.max(8000, carouselIntervalMs(interval));

  useEffect(() => {
    if (!rotating || !ready) return;
    // Warm one adjacent cover near the change, after the first view has finished loading.
    const prepare = window.setTimeout(() => setPreparedFor(id), hold - 2000);
    const advance = window.setTimeout(() => {
      if (!document.hidden && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) setFrame({id: nextId, previous: id});
    }, hold);
    return () => {window.clearTimeout(prepare); window.clearTimeout(advance);};
  }, [rotating, ready, hold, id, nextId]);

  function select(position: number) {
    if (!multiple) return;
    setIntent("paused");
    const target = villas[(position + count) % count];
    if (target.id !== id) setFrame({id: target.id, previous: id});
  }

  const registryLabel = en ? "Property registry" : "ที่พักในทะเบียน";
  return <section ref={stage} className="home-showcase home-scene" data-cover={hasPhoto}
    aria-label={showRegistry ? registryLabel : undefined} aria-roledescription={multiple ? (en ? "carousel" : "สไลด์") : undefined}
    tabIndex={multiple ? 0 : undefined}
    onPointerEnter={event => {if (event.pointerType === "mouse") setHovered(true);}}
    onPointerLeave={() => {setHovered(false); setIntent(value => value === "playing" ? "auto" : value);}}
    onFocusCapture={event => {
      // Route announcements focus the heading; tabbing to the slideshow or a control stops playback.
      if ((event.target === event.currentTarget || event.target.matches("a, button")) && event.target.matches(":focus-visible")) setIntent("paused");
    }}
    onKeyDown={event => {
      if (!multiple || event.altKey || event.ctrlKey || event.metaKey) return;
      const choices: Record<string, number> = {ArrowLeft: index - 1, ArrowRight: index + 1, Home: 0, End: count - 1};
      const position = choices[event.key];
      if (typeof position === "number") {event.preventDefault(); select(position);}
    }}
    onTouchStart={event => {const first = event.touches[0]; touch.current = event.touches.length === 1 ? {x: first.clientX, y: first.clientY} : null;}}
    onTouchCancel={() => {touch.current = null;}}
    onTouchEnd={event => {
      const start = touch.current; touch.current = null;
      if (!multiple || !start || !event.changedTouches.length) return;
      const dx = event.changedTouches[0].clientX - start.x, dy = event.changedTouches[0].clientY - start.y;
      if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy) * 1.25) {suppressTapUntil.current = Date.now() + 400; select(index + (dx < 0 ? 1 : -1));}
    }}
    onClickCapture={event => {if (event.detail > 0 && Date.now() < suppressTapUntil.current) {event.preventDefault(); event.stopPropagation();}}}>
    <div className="home-property-photo" aria-hidden="true">{showRegistry && villas.filter(item =>
      item.id === id || item.id === frame.previous || (preparedFor === id && item.id === nextId)
    ).map(item => {
      const source = coverSource(item), photoKey = item.id + source;
      return <PhotoLayer key={photoKey} src={source} photoKey={photoKey} active={item.id === id} format={formats[photoKey]} update={updatePhoto}/>;
    })}</div>
    <div className="container home-scene-inner">
      <header className="home-intro">
        {intro ? <><h1>{en ? "Check your pool villa " : "เช็กพูลวิลล่า"}<span>{en ? "before you pay" : "ก่อนโอนมัดจำ"}</span></h1>
          <p className="home-lead">{en ? "See the owner’s verification status and compare the payment details you received." : "ดูผลยืนยันเจ้าของที่พัก แล้วเทียบบัญชีที่ผู้รับจองส่งให้คุณ"}</p></>
          : <h1>{registryLabel}</h1>}
      </header>
      {showRegistry && <div className="home-scene-rail">
        {villa ? <div className="home-record" aria-live={rotating ? "off" : "polite"} aria-atomic="true">
          {villas.map(item => {
            const source = coverSource(item);
            const photo = !source ? "missing" : formats[item.id + source] === "failed" ? "failed" : undefined;
            return <PropertyCaption key={item.id} villa={item} locale={locale} active={item.id === id} photo={photo}/>;
          })}
        </div> : <div className="home-gallery-empty" role="status" aria-busy={status === "loading"}>
          {status === "loading" ? (en ? "Loading properties…" : "กำลังโหลดที่พัก…") : status === "error"
            ? <>{en ? "The registry could not be loaded." : "โหลดทะเบียนที่พักไม่ได้"} <button type="button" onClick={onRetry}>{en ? "Try again" : "ลองโหลดอีกครั้ง"}</button></>
            : (en ? "No properties are currently published." : "ยังไม่มีที่พักเผยแพร่ในทะเบียน")}
        </div>}
        {multiple && <div className="home-gallery-controls" role="group" aria-label={en ? "Property slideshow controls" : "ควบคุมสไลด์ที่พัก"}>
          <span className="home-frame-count" aria-label={en ? `Property ${index + 1} of ${count}` : `ที่พัก ${index + 1} จาก ${count}`}>{String(index + 1).padStart(2, "0")}<i>/</i>{String(count).padStart(2, "0")}
            {rotating && ready && <span key={id} className="home-frame-timer" aria-hidden="true" style={{animationDuration: hold + "ms"}}/>}
          </span>
          <button type="button" aria-label={en ? "Previous property" : "ที่พักก่อนหน้า"} onClick={() => select(index - 1)}><Icon name="chevron-left" size={17}/></button>
          {!reduced && <button type="button" aria-label={intent === "paused" ? (en ? "Play property slideshow" : "เล่นสไลด์ที่พัก") : (en ? "Pause property slideshow" : "หยุดสไลด์ที่พัก")}
            onClick={() => setIntent(value => value === "paused" ? "playing" : "paused")}><Icon name={intent === "paused" ? "play" : "pause"} size={16}/></button>}
          <button type="button" aria-label={en ? "Next property" : "ที่พักถัดไป"} onClick={() => select(index + 1)}><Icon name="chevron-right" size={17}/></button>
        </div>}
      </div>}
    </div>
  </section>;
}
