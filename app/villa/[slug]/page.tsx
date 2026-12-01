import type { Metadata } from "next";
import {cache} from "react";
import { notFound } from "next/navigation";
import HomePageClient from "../../home-page-client";
import { publicVillaHref, villaReferenceFromSlug } from "../../../src/qrReference";
import { publicSiteOrigin } from "../../../src/site-metadata";
import { isVillaReference } from "../../../server/villa-reference.mjs";

type PageProps = { params: Promise<{ slug: string }> };

function publicApiOrigin(): string | null {
  if (!process.env.APP_URL) return null;
  try {
    const url = new URL(process.env.APP_URL);
    if (url.username || url.password || url.pathname !== "/" || url.search || url.hash) return null;
    if (process.env.APP_ENV === "production") return url.origin === publicSiteOrigin ? publicSiteOrigin : null;
    if (url.protocol === "http:" && ["localhost", "127.0.0.1"].includes(url.hostname)) return url.origin;
  } catch { /* Unavailable configuration leaves the page unindexed. */ }
  return null;
}

function publicPhotoUrl(value: unknown): string | undefined {
  if (typeof value !== "string" || !/^\/api\/public\/(?:villa-photo|property-media-file)\/[a-f0-9-]{36}$/i.test(value)) return;
  return new URL(value, publicSiteOrigin).href;
}

const publishedVilla=cache(async function publishedVilla(reference: string) {
  const origin = publicApiOrigin();
  if (!origin) return null;
  const endpoint = new URL(`/api/public/qr/${encodeURIComponent(reference)}`, origin);
  const options: RequestInit = { cache: "no-store", redirect: "manual", signal: AbortSignal.timeout(4000) };
  try {
    let response = await fetch(endpoint, options);
    if (response.status === 307) {
      const location = response.headers.get("location");
      const prefix="/api/public/qr/";
      if (!location?.startsWith(prefix) || !isVillaReference(location.slice(prefix.length),{caseInsensitivePrefix:true})) return null;
      response = await fetch(new URL(location, origin), options);
    }
    if (!response.ok) return null;
    const data = await response.json();
    if (data.status !== "approved" || data.valid !== true || data.qrStatus !== "ACTIVE" || data.demoImage === true
      || typeof data.qr !== "string" || villaReferenceFromSlug(data.qr) !== data.qr || typeof data.name !== "string" || !data.name.trim()) return null;
    return {
      name: data.name.trim().slice(0, 150),
      nameEn: typeof data.nameEn === "string" ? data.nameEn : "",
      province: typeof data.province === "string" ? data.province.trim().slice(0, 80) : "",
      qr: data.qr as string,
      image: publicPhotoUrl(data.photoUrl),
      confirmedChecks: data.trustSummary ? (["qr","owner","bank"] as const)
        .filter(key=>data.trustSummary[key]?.status==="VERIFIED").length : null,
    };
  } catch {
    return null;
  }
});

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const reference = villaReferenceFromSlug((await params).slug);
  const villa = reference ? await publishedVilla(reference) : null;
  if (!villa) return { title: "ตรวจสอบที่พัก | VillaCheck", robots: { index: false, follow: false } };
  const url = new URL(publicVillaHref(villa.qr, villa.nameEn || villa.name), publicSiteOrigin);
  const title = `${villa.name} | VillaCheck`;
  const location = villa.province ? ` จ.${villa.province}` : "";
  const description = villa.confirmedChecks === null
    ? `ดูผลตรวจ${villa.name}${location} ในทะเบียน VillaCheck ก่อนโอนมัดจำ`
    : `${villa.name}${location} · ยืนยันแล้ว ${villa.confirmedChecks} จาก 3 รายการ ดูสถานะ QR เจ้าของที่พัก และบัญชีรับเงินก่อนโอนมัดจำ`;
  return {
    title,
    description,
    alternates: { canonical: url.href },
    ...(process.env.APP_ENV !== "production" ? { robots: { index: false, follow: false } } : {}),
    openGraph: { url, title, description, locale: "th_TH", type: "website", images: villa.image ? [{ url: villa.image, alt: villa.name }] : [] },
    twitter: { title, description, card: villa.image ? "summary_large_image" : "summary", images: villa.image ? [villa.image] : [] },
  };
}

export default async function VillaPropertyPage({ params }: PageProps) {
  const ref=villaReferenceFromSlug((await params).slug);
  if (!ref) notFound();
  const villa=await publishedVilla(ref);
  return <><noscript><main><h1>{villa?.name||"ตรวจสอบข้อมูลที่พัก"}</h1>
    {villa?.province&&<p>{villa.province}</p>}<a href="/search">ค้นหาที่พัก</a>
  </main></noscript><HomePageClient /></>;
}
