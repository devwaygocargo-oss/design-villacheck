import {uiText} from "./uiLanguage";
import {useCms} from "./cms";

type Props = {
  className?: string;
  onNavigate: () => void;
  onDark?: boolean;
};

export default function HomeLogoLink({className="", onNavigate, onDark=false}:Props) {
  const {site}=useCms();
  const name=site.name || "VillaCheck";
  const custom=Boolean(site.logo) || name!=="VillaCheck";
  return <a className={`home-logo-link ${className}`} href="/#page=home"
    aria-label={name==="VillaCheck" ? uiText("VillaCheck กลับหน้าแรก") : `${name} · ${uiText("กลับหน้าแรก")}`}
    onClick={event=>{
      if (event.defaultPrevented || event.button!==0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      onNavigate();
    }}>
    {custom ? <span className="vc-custom-brand">
      <img src={site.logo || "/brand/villacheck-symbol.png"} alt="" width="32" height="32"/>
      <span>{name}</span>
    </span> : <img className="vc-wordmark" alt="" height="250" width={onDark?1255:1244}
      src={onDark ? "/brand/villacheck-horizontal-white.png" : "/brand/villacheck-horizontal.png"}/>}
  </a>;
}
