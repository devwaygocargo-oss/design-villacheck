import {uiText,getLocale} from "./uiLanguage";
import {propertyCount, type PublicDirectoryVilla} from "./propertyFacts";
import {propertyName} from "./propertyNames";
import PropertyTrust from "./PropertyTrust";
import {provinceName} from "../server/thai-provinces.mjs";
import {localeTag} from "./uiLanguage";
import DemoPhoto from "./DemoPhoto"
import {onPublicVillaRefresh} from "./publicVillaRefresh";
import {useEffect,useRef,useState} from "react";
import {api} from "./api";
import {useCms,useCopy,usePresentation} from "./cms";
import {publicVillaHref} from "./qrReference";


export default function HomeVillaShowcase({onSearch}:{onSearch:(query:string,province:string)=>void}){
 const t=useCopy(),presentation=usePresentation(),en=getLocale()==="en";
 const {home}=useCms(),section=home.sections.find(s=>s.id==="showcase");
 const [items,setItems]=useState<PublicDirectoryVilla[]>([]),[loading,setLoading]=useState(true),[error,setError]=useState(""),[attempt,setAttempt]=useState(0),[position,setPosition]=useState({start:true,end:true,index:0});
 const track=useRef<HTMLDivElement>(null);
 useEffect(()=>{let active=true;setLoading(true);setError("");setItems([]);setPosition({start:true,end:true,index:0});track.current?.scrollTo({left:0});const params=new URLSearchParams({limit:String(presentation.showcaseLimit)});void api<{villas:PublicDirectoryVilla[]}>("/public/villas?"+params).then(data=>{if(active)setItems(data.villas);}).catch(e=>{if(active)setError(e.message);}).finally(()=>{if(active)setLoading(false);});return()=>{active=false;};},[attempt,presentation.showcaseLimit]);
 useEffect(()=>onPublicVillaRefresh(()=>setAttempt(n=>n+1)),[]);
 const measure=()=>{const el=track.current,card=el?.firstElementChild as HTMLElement|null;if(!el||!card)return;setPosition({start:el.scrollLeft<2,end:el.scrollLeft+el.clientWidth>=el.scrollWidth-2,index:Math.max(0,Math.min(items.length-1,Math.round(el.scrollLeft/(card.getBoundingClientRect().width+20))))});};
 useEffect(()=>{const el=track.current;if(!el)return;const observer=new ResizeObserver(measure);observer.observe(el);measure();return()=>observer.disconnect();},[items,loading]);
 const move=(direction:number)=>{const el=track.current,card=el?.firstElementChild as HTMLElement|null;if(el&&card)el.scrollBy({left:direction*(card.getBoundingClientRect().width+20),behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});};
 return <section className="section villa-discovery-section" aria-labelledby="villa-discovery-title"><div className="container">
  <div className="villa-discovery-heading"><div><h2 id="villa-discovery-title" className="cms-prose">{en?"Recently checked properties":"ที่พักที่ตรวจล่าสุด"}</h2>{section?.description&&!section.description.includes("Trust metadata")&&<p>{uiText(section.description)}</p>}</div><button className="villa-discovery-all" onClick={()=>onSearch("","")}>{t("home.showcaseAll")} <span aria-hidden="true">↗</span></button></div>
  <div className="villa-discovery-track" ref={track} onScroll={measure} aria-busy={loading} aria-label={uiText("ที่พักทุกจังหวัด")}>
    {loading?Array.from({length:4},(_,index)=><div key={index} className="villa-discovery-skeleton" aria-hidden="true"><div/><span/><span/></div>):items.map(villa=><a className="discovery-villa-card" key={villa.id} href={publicVillaHref(villa.qr,villa.nameEn||villa.name)}>
      <div className="discovery-villa-photo"><DemoPhoto demo={villa.demoImage} src={villa.photoUrl} alt={uiText(`ภาพ ${villa.name}`)} loading="lazy"/>{villa.isDemo&&<span className="discovery-villa-status inactive">{uiText("ข้อมูลสาธิต · ไม่ใช่ผลตรวจที่พักจริง")}</span>}{!villa.isDemo&&villa.trustSummary&&<span className="vc-v2-check-count">{en?"Verified":"ยืนยันแล้ว"} {Object.values(villa.trustSummary).filter(record=>record.status==="VERIFIED").length}/3</span>}</div>
      <div className="discovery-villa-body"><span className="discovery-villa-location">{provinceName(villa.province,getLocale())}</span><h3>{propertyName(villa,getLocale())}</h3>{villa.isDemo&&<small>{uiText("ข้อมูลสาธิต · ไม่ใช่ที่พักจริงสำหรับจอง")}</small>}{villa.nameEn&&villa.nameEn!==villa.name&&<p className="discovery-villa-english">{getLocale()==="en"?villa.name:villa.nameEn}</p>}<div className="discovery-villa-meta"><span>{villa.guestCapacity==null?propertyCount(null,"guests",getLocale()):uiText(`สูงสุด ${villa.guestCapacity} คน`)}</span><span>{getLocale()==="en"?"View property":"ดูที่พัก"} <span aria-hidden="true">↗</span></span></div>{!villa.isDemo&&<PropertyTrust compact summary={villa.trustSummary}/>}<small>{villa.updated?uiText(`ตรวจล่าสุด ${new Date(villa.updated).toLocaleDateString(localeTag(),{day:"numeric",month:"short",year:"numeric",timeZone:"Asia/Bangkok"})}`):uiText("ยังไม่มีข้อมูลวันที่ตรวจ")}</small></div>
    </a>)}
  </div>
  {!loading&&error&&<div className="villa-discovery-message" role="alert"><p>{uiText(error)}</p><button onClick={()=>setAttempt(n=>n+1)}>{uiText("ลองโหลดอีกครั้ง")}</button></div>}
  {!loading&&!error&&!items.length&&<div className="villa-discovery-message"><p>{uiText("ยังไม่มีที่พักที่แสดงในขณะนี้")}</p></div>}
  {items.length>0&&!loading&&!(position.start&&position.end)&&<div className="villa-discovery-controls"><span>{position.index+1} / {items.length}</span><div><button type="button" aria-label={uiText("Villa ก่อนหน้า")} disabled={position.start} onClick={()=>move(-1)}>←</button><button type="button" aria-label={uiText("Villa ถัดไป")} disabled={position.end} onClick={()=>move(1)}>→</button></div></div>}
 </div></section>;
}
