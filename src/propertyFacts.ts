import type {PublicVillaFacts} from "../server/public-villa-facts";
import type {TrustSummary} from "./PropertyTrust";

export type PublicDirectoryVilla = PublicVillaFacts & {
  id:string; name:string; nameEn:string; qr:string; qrStatus:string; trustSummary?:TrustSummary;
  photoUrl:string; updated:string|null; createdAt:string; premiumBanner:boolean; demoImage?:boolean; isDemo?:boolean;
};

// Missing values are distinct from a supplied zero. Do not infer legacy intent.
export function propertyCount(value: number | null | undefined, unit: "guests" | "rooms", locale: "th" | "en"): string {
  if (value == null) return locale === "en" ? "Not specified" : "ไม่ระบุ";
  if (locale === "en") return `${value} ${value === 1 ? (unit === "guests" ? "guest" : "room") : unit}`;
  return `${value} ${unit === "guests" ? "คน" : "ห้อง"}`;
}
