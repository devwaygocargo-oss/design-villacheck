import type {MetadataRoute} from "next";
import {publicVillaHref,villaReferenceFromSlug} from "../src/qrReference";
import {publicSiteOrigin} from "../src/site-metadata";

export const dynamic="force-dynamic";
export default async function sitemap():Promise<MetadataRoute.Sitemap>{
 if(process.env.APP_ENV!=="production"||process.env.VERCEL_ENV!=="production"||process.env.PUBLIC_PHASE1_STAGE==="ADMIN_ONLY")return [];
 const entries:MetadataRoute.Sitemap=[{url:publicSiteOrigin+"/"},{url:publicSiteOrigin+"/search"}];
 try{
  const response=await fetch(new URL("/api/public/villas?view=selector",publicSiteOrigin),{cache:"no-store",redirect:"error",signal:AbortSignal.timeout(4000)});
  if(!response.ok)return entries;
  const {villas}=await response.json();
  if(!Array.isArray(villas))return entries;
  for(const v of villas){
   if(v.isDemo || (v.publicQrStatus||v.qrStatus)!=="ACTIVE" || typeof v.qr!=="string" || villaReferenceFromSlug(v.qr)!==v.qr)continue;
   entries.push({url:new URL(publicVillaHref(v.qr,v.nameEn||v.name||""),publicSiteOrigin).href});
  }
 }catch{/* Public entry points remain discoverable if the registry is unavailable. */}
 return entries;
}
