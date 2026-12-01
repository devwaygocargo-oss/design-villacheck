import {provinceName} from "../server/thai-provinces.mjs";
import Icon from "./Icon";
import type {PublicDirectoryVilla} from "./propertyFacts";
import {propertySearchHref} from "./public-search";
import {useUiLanguage} from "./uiLanguage";
import usePublishedProvinces from "./usePublishedProvinces";

export default function ProvinceExplorer({completeSample}: {completeSample?: PublicDirectoryVilla[]}) {
  const {locale} = useUiLanguage();
  const provinces = usePublishedProvinces(completeSample);
  if (!provinces.length) return null;
  const label = locale === "en" ? "Browse by province" : "ค้นหาตามจังหวัด";
  return <nav className="home-province-links" aria-label={label}>
    <span className="home-province-title"><Icon name="pin" size={15}/><span>{label}</span></span>
    {provinces.slice(0, 3).map(province => <a key={province} href={propertySearchHref({province})}>{provinceName(province, locale)}</a>)}
    {provinces.length > 3 && <a href="/search">{locale === "en" ? "All provinces" : "ทุกจังหวัด"}</a>}
  </nav>;
}
