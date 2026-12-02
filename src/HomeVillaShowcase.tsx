import {useCallback, useEffect, useId, useRef, useState, type RefObject} from "react";
import {provinceName} from "../server/thai-provinces.mjs";
import {carouselIntervalMs} from "../server/carousel-timing.mjs";
import Icon from "./Icon";
import {propertyName} from "./propertyNames";
import {propertyCount, type PublicDirectoryVilla} from "./propertyFacts";
import PropertyTrust from "./PropertyTrust";
import {publicVillaHref} from "./qrReference";
import {useUiLanguage} from "./uiLanguage";

type Props = {
  villas: PublicDirectoryVilla[];
  status: "loading" | "ready" | "error";
  onRetry: () => void;
  interval?: number;
  usingLookup: boolean;
};

function coverSource(villa: PublicDirectoryVilla) {
  return !villa.isDemo && !villa.demoImage && /^\/api\/public\/(?:villa-photo|property-media-file)\/[a-f\d-]{36}$/i.test(villa.photoUrl) ? villa.photoUrl : "";
}

function PropertyCard({villa, onCoverSettled}: {villa: PublicDirectoryVilla; onCoverSettled: (source: string) => void}) {
  const {locale} = useUiLanguage();
  const en = locale === "en";
  const name = propertyName(villa, locale);
  const cover = coverSource(villa);
  const [brokenCover, setBrokenCover] = useState("");
  const hasCover = cover && brokenCover !== cover;
  const updated = villa.updated ? new Date(villa.updated) : null;
  const hasUpdated = Boolean(updated && Number.isFinite(updated.getTime()));

  return <li className="home-property-item">
    <a className="home-property-card" href={publicVillaHref(villa.qr, villa.nameEn || villa.name)}
      aria-label={en ? `View ${name}` : `ดูที่พัก ${name}`}>
      <div className="home-property-photo">
        {hasCover
          ? <img src={cover} alt="" width={400} height={288} loading="lazy" decoding="async"
              onLoad={() => onCoverSettled(cover)} onError={() => {setBrokenCover(cover); onCoverSettled(cover);}}/>
          : <div className="home-photo-placeholder"><Icon name="home" size={28}/><span>{en ? "No public photo" : "ยังไม่มีภาพเผยแพร่"}</span></div>}
        {villa.isDemo && <span className="home-card-demo">{en ? "Demo" : "ข้อมูลสาธิต"}</span>}
      </div>
      <div className="home-property-body">
        <h3>{name}</h3>
        <p className="home-property-place"><Icon name="pin" size={15}/>{villa.province ? provinceName(villa.province, locale) : (en ? "Province not specified" : "ไม่ระบุจังหวัด")}</p>
        <dl className="home-property-facts">
          <div><dt>{en ? "Guests" : "ผู้เข้าพัก"}</dt><dd>{propertyCount(villa.guestCapacity, "guests", locale)}</dd></div>
          <div><dt>{en ? "Bedrooms" : "ห้องนอน"}</dt><dd>{propertyCount(villa.bedrooms, "rooms", locale)}</dd></div>
          <div><dt>{en ? "Bathrooms" : "ห้องน้ำ"}</dt><dd>{propertyCount(villa.bathrooms, "rooms", locale)}</dd></div>
        </dl>
        {!villa.isDemo && <PropertyTrust variant="compact" summary={villa.trustSummary}/>}
        <div className="home-property-card-foot">
          {hasUpdated && <time dateTime={villa.updated!}>{en ? "Updated" : "อัปเดต"} {updated!.toLocaleDateString(en ? "en-GB" : "th-TH",
            {timeZone: "Asia/Bangkok", day: "numeric", month: "short", year: "2-digit"})}</time>}
          <span>{en ? "View property" : "ดูที่พัก"}<Icon name="arrow-up-right" size={15}/></span>
        </div>
      </div>
    </a>
  </li>;
}

function usePlaybackEnvironment(stage: RefObject<HTMLElement | null>, enabled: boolean) {
  const [environment, setEnvironment] = useState({visible: false, reduced: true});
  useEffect(() => {
    if (!enabled || !stage.current) return;
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let inView = !("IntersectionObserver" in window);
    const sync = () => setEnvironment({visible: inView && !document.hidden, reduced: motion.matches});
    const observer = "IntersectionObserver" in window ? new IntersectionObserver(([entry]) => {
      inView = entry.isIntersecting;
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

function trackStep(track: HTMLUListElement) {
  const card = track.firstElementChild;
  return card ? card.getBoundingClientRect().width + (parseFloat(getComputedStyle(track).columnGap) || 0) : 0;
}

export default function HomeVillaShowcase({villas, status, onRetry, interval, usingLookup}: Props) {
  const {locale} = useUiLanguage();
  const en = locale === "en";
  const count = villas.length;
  const titleId = useId();
  const trackId = useId();
  const stage = useRef<HTMLElement>(null);
  const track = useRef<HTMLUListElement>(null);
  const [range, setRange] = useState({first: 0, last: 0, visible: 1});
  const [settled, setSettled] = useState<Set<string>>(() => new Set());
  const [intent, setIntent] = useState<"auto" | "paused" | "playing">("auto");
  const [hovered, setHovered] = useState(false);
  const scrollable = range.last > 0;
  const {visible, reduced} = usePlaybackEnvironment(stage, scrollable);

  const readRange = useCallback(() => {
    const rail = track.current;
    if (!rail) return;
    const step = trackStep(rail);
    if (!step) return;
    const last = Math.max(0, Math.round((rail.scrollWidth - rail.clientWidth) / step));
    const first = Math.min(last, Math.max(0, Math.round(rail.scrollLeft / step)));
    const fits = Math.max(1, Math.round(rail.clientWidth / step));
    setRange(current => current.first === first && current.last === last && current.visible === fits
      ? current : {first, last, visible: fits});
  }, []);

  useEffect(() => {
    const rail = track.current;
    if (!rail) return;
    readRange();
    const resize = "ResizeObserver" in window ? new ResizeObserver(readRange) : null;
    resize?.observe(rail);
    if (!resize) window.addEventListener("resize", readRange);
    return () => {resize?.disconnect(); window.removeEventListener("resize", readRange);};
  }, [count, readRange]);

  const onCoverSettled = useCallback((source: string) => {
    setSettled(current => current.has(source) ? current : new Set(current).add(source));
  }, []);
  const move = useCallback((position: number) => {
    const rail = track.current;
    if (!rail || !scrollable) return;
    const index = position < 0 ? range.last : position > range.last ? 0 : position;
    rail.scrollTo({left: index * trackStep(rail), behavior: reduced || index !== position ? "auto" : "smooth"});
  }, [range.last, reduced, scrollable]);
  function select(position: number) {
    setIntent("paused");
    move(position);
  }

  const nowShowing = villas.slice(range.first, range.first + range.visible);
  const ready = nowShowing.every(villa => {
    const source = coverSource(villa);
    return !source || settled.has(source);
  });
  const rotating = scrollable && visible && !reduced && !usingLookup && intent !== "paused" && (!hovered || intent === "playing");
  const hold = Math.max(8000, carouselIntervalMs(interval));
  useEffect(() => {
    if (!rotating || !ready) return;
    const timer = window.setTimeout(() => {
      if (!document.hidden && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) move(range.first + 1);
    }, hold);
    return () => window.clearTimeout(timer);
  }, [hold, move, range.first, ready, rotating]);

  const label = en ? "Property registry" : "ที่พักในทะเบียน";
  const to = Math.min(range.first + range.visible, count);
  const position = range.first + 1 === to ? String(to) : `${range.first + 1}–${to}`;
  return <section ref={stage} className="home-showcase home-scene"
    aria-labelledby={titleId} aria-roledescription={scrollable ? (en ? "carousel" : "สไลด์ที่พัก") : undefined}
    tabIndex={scrollable ? 0 : undefined}
    onPointerEnter={event => {if (event.pointerType === "mouse") setHovered(true);}}
    onPointerLeave={() => {setHovered(false); setIntent(value => value === "playing" ? "auto" : value);}}
    onTouchStart={() => setIntent("paused")}
    onFocusCapture={event => {if (event.target.matches(":focus-visible")) setIntent("paused");}}
    onKeyDown={event => {
      if (!scrollable || event.altKey || event.ctrlKey || event.metaKey) return;
      const choices: Record<string, number> = {ArrowLeft: range.first - 1, ArrowRight: range.first + 1, Home: 0, End: range.last};
      const next = choices[event.key];
      if (typeof next === "number") {event.preventDefault(); select(next);}
    }}>
    <div className="home-section-heading"><h2 id={titleId}>{label}</h2>
      {scrollable && <div className="home-gallery-controls">
        <span className="home-frame-count" aria-live={rotating ? "off" : "polite"} aria-atomic="true"
          aria-label={en ? `Properties ${position} of ${count}` : `ที่พัก ${position} จาก ${count}`}>{position}<i>/</i>{count}</span>
        {!reduced && <button type="button" aria-label={intent === "paused" ? (en ? "Play property slideshow" : "เล่นสไลด์ที่พัก") : (en ? "Pause property slideshow" : "หยุดสไลด์ที่พัก")}
          onClick={() => setIntent(value => value === "paused" ? "playing" : "paused")}><Icon name={intent === "paused" ? "play" : "pause"} size={16}/></button>}
      </div>}
    </div>
    {count > 0 ? <div className={`home-showcase-cards${scrollable ? " has-overflow" : ""}`}>
      <ul id={trackId} className="home-property-track" ref={track} onScroll={readRange}>
        {villas.map(villa => <PropertyCard key={villa.id} villa={villa} onCoverSettled={onCoverSettled}/>)}
      </ul>
      {scrollable && <>
        <button className="home-slide-arrow is-previous" type="button" aria-controls={trackId} aria-label={en ? "Previous property" : "ที่พักก่อนหน้า"}
          onClick={() => select(range.first - 1)}><Icon name="chevron-left" size={21}/></button>
        <button className="home-slide-arrow is-next" type="button" aria-controls={trackId} aria-label={en ? "Next property" : "ที่พักถัดไป"}
          onClick={() => select(range.first + 1)}><Icon name="chevron-right" size={21}/></button>
      </>}
    </div> : <div className="home-gallery-empty" role="status" aria-busy={status === "loading"}>
      {status === "loading" ? (en ? "Loading properties…" : "กำลังโหลดที่พัก…") : status === "error"
        ? <>{en ? "The registry could not be loaded." : "โหลดทะเบียนที่พักไม่ได้"} <button type="button" onClick={onRetry}>{en ? "Try again" : "ลองโหลดอีกครั้ง"}</button></>
        : (en ? "No properties are currently published." : "ยังไม่มีที่พักเผยแพร่ในทะเบียน")}
    </div>}
  </section>;
}
