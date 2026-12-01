import {useEffect,useState} from "react";
import {useCms,usePresentation} from "./cms";
import {api} from "./api";
import type {Page} from "./prototype";
import type {PublicDirectoryVilla} from "./propertyFacts";
import {useUiLanguage} from "./uiLanguage";
import {propertyName} from "./propertyNames";
import PropertyTrust from "./PropertyTrust";
import {publicVillaHref,qrReference} from "./qrReference";
import {provinceName} from "../server/thai-provinces.mjs";
import {onPublicVillaRefresh} from "./publicVillaRefresh";

type Mode = "name"|"qr"|"account";
const modes:Mode[]=["name","qr","account"];
const provinces=["จันทบุรี","ประจวบคีรีขันธ์","ภูเก็ต"];

export default function HomeShortcuts({go,onSearch}:{go:(page:Page,item?:string)=>void;onSearch:(query:string,province:string)=>void}) {
  const {home}=useCms();
  const {showcaseLimit}=usePresentation();
  const {locale}=useUiLanguage();
  const pick=(th:string,en:string)=>locale==="en"?en:th;
  const [mode,setMode]=useState<Mode>("name");
  const [query,setQuery]=useState("");
  const [invalid,setInvalid]=useState(false);
  const [featured,setFeatured]=useState<PublicDirectoryVilla|null>(null);
  useEffect(()=>{
    let live=true, sequence=0;
    const load=()=>{
      const request=++sequence;
      api<{villas:PublicDirectoryVilla[]}>(`/public/villas?limit=${showcaseLimit}`).then(({villas})=>{
        if(live&&request===sequence)setFeatured(villas.find(v=>!v.isDemo&&!v.demoImage&&v.trustSummary&&
          /^\/api\/public\/(?:villa-photo|property-media-file)\/[a-f0-9-]{36}$/i.test(v.photoUrl))??null);
      }).catch(()=>{if(live&&request===sequence)setFeatured(null);});
    };
    load();
    const cleanup=onPublicVillaRefresh(load);
    return()=>{live=false;cleanup();};
  },[showcaseLimit]);
  if(home.discovery?.visible===false)return null;
  const labels={name:pick("ชื่อที่พัก","Property name"),qr:pick("ลิงก์หรือรหัส QR","Link or QR code"),account:pick("เลขบัญชี","Account number")};
  const placeholder=mode==="qr"?pick("วางลิงก์ VillaCheck หรือรหัส VC","Paste a VillaCheck link or VC code"):pick("พิมพ์ชื่อที่พักที่คุณได้รับ","Enter the property name you received");
  return <section className="vc-v2-hero" aria-labelledby="vc-v2-hero-title"><div className={`container vc-v2-hero-grid${featured?" has-property":""}`}>
    <div className="vc-v2-hero-intro">
      <h1 id="vc-v2-hero-title" className="home-search-title">{pick("เช็กพูลวิลล่าก่อนโอนมัดจำ","Check your pool villa before you pay")}</h1>
      <p className="vc-v2-hero-copy">{pick("ดูว่าที่พัก ช่องทางติดต่อ และบัญชีรับเงิน ผ่านการยืนยันอะไรแล้วบ้าง ก่อนตัดสินใจโอนมัดจำ","See which property, contact and payment details have been verified before you send a deposit.")}</p>
      {home.discovery?.searchVisible!==false&&<div className="vc-v2-search-box">
        <div className="vc-v2-search-modes" aria-label={pick("ค้นหาจากข้อมูลที่มี","Choose what to check")}>{modes.map(id=><button key={id} type="button" aria-pressed={mode===id} onClick={()=>{setMode(id);setQuery("");setInvalid(false);}}>{labels[id]}</button>)}</div>
        {mode==="account"?<div className="vc-v2-account-start"><p>{pick("เลือกที่พักก่อน แล้วจึงกรอกเลขบัญชีเพื่อเทียบกับทะเบียน","Choose the property before entering the account number to compare.")}</p><a className="primary-button" href="/#page=user-precheck">{pick("เลือกที่พักเพื่อเทียบ","Choose property")}</a></div>:
          <form className="vc-v2-search-form" role="search" aria-label={labels[mode]} onSubmit={e=>{
            e.preventDefault();
            if(mode==="name"){onSearch(query.trim(),"");return;}
            const qr=qrReference(query);
            if(qr)go("verify",qr);else setInvalid(true);
          }}>
            <input type={mode==="name"?"search":"text"} aria-label={labels[mode]} aria-invalid={invalid||undefined}
              aria-describedby={invalid?"vc-v2-invalid-qr":undefined} maxLength={mode==="qr"?1000:120}
              value={query} placeholder={placeholder} onChange={e=>{setQuery(e.target.value);setInvalid(false);}} autoComplete="off"/>
            <button className="primary-button" type="submit">{mode==="name"?pick("ค้นหา","Search"):pick("ตรวจ QR","Check QR")}</button>
          </form>}
        {invalid&&<p id="vc-v2-invalid-qr" className="vc-v2-input-error" role="alert">{pick("ตรวจลิงก์หรือรหัส VC อีกครั้ง หรือเปิดหน้าสแกน QR","Check the link or VC code, or use the QR scanner.")} <a href="/#page=scan">{pick("สแกน QR","Scan QR")}</a></p>}
      </div>}
      {home.discovery?.showProvinceHint!==false&&<div className="vc-v2-provinces"><span>{pick("ลองค้นหา","Try a province")}</span>{provinces.map(province=><button type="button" key={province} onClick={()=>onSearch("",province)}>{provinceName(province,locale)}</button>)}</div>}
      <p className="vc-v2-assurance"><span>{pick("VillaCheck ช่วยตรวจข้อมูลก่อนโอน","VillaCheck helps you verify details before paying")}</span><span>{pick("แสดงวันที่เมื่อมีผลตรวจในทะเบียน","Check dates appear when available in the registry")}</span></p>
    </div>
    {featured&&<div className="vc-v2-hero-property">
      <a href={publicVillaHref(featured.qr,featured.nameEn||featured.name)} className="vc-v2-hero-photo">
        <img src={featured.photoUrl} alt={propertyName(featured,locale)} fetchPriority="high"/>
        <span>{propertyName(featured,locale)} · {provinceName(featured.province,locale)}</span>
      </a>
      <PropertyTrust summary={featured.trustSummary}/>
    </div>}
  </div></section>;
}
