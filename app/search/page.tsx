import type { Metadata } from "next";
import HomePageClient from "../home-page-client";
import { publicSiteOrigin, sharingMetadata } from "../../src/site-metadata";

const title = "ค้นหาที่พัก | VillaCheck";
const description = "ค้นหาที่พักและดูผลตรวจสอบที่เผยแพร่ในทะเบียน VillaCheck ก่อนตัดสินใจโอนมัดจำ";

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: new URL("/search", publicSiteOrigin).href },
  ...sharingMetadata(title, description),
};

export default function PropertySearchPage() {
  return <HomePageClient />;
}
