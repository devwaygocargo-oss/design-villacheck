import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { publicSiteOrigin, sharingMetadata } from "../src/site-metadata";
import "../src/index.css";
import "./phase2/phase2.css";
import "../src/refinements.css";
import "../src/design-system.css";
import "../src/responsive.css";
import "../src/brand.css";
import "../src/design-direction-v2.css";
import "../src/home-page.css";
import "../src/route-feedback.css";
import "../src/workspace-ui.css";
import "../src/feedback-motion.css";
const lineSeed = localFont({
 src: [
  { path: "../src/assets/fonts/line-seed-sans-th/LINESeedSansTH_W_Rg.woff2", weight: "400", style: "normal" },
  { path: "../src/assets/fonts/line-seed-sans-th/LINESeedSansTH_W_Bd.woff2", weight: "700", style: "normal" },
  { path: "../src/assets/fonts/line-seed-sans-th/LINESeedSansTH_W_XBd.woff2", weight: "800", style: "normal" },
 ],
 variable: "--font-line-seed", display: "swap", preload: true,
 adjustFontFallback: "Arial", fallback: ["Tahoma", "Arial", "sans-serif"],
});
export const viewport: Viewport = {themeColor:"#0B1F3A"};
export const metadata: Metadata = {
 metadataBase:new URL(publicSiteOrigin),
 manifest:"/manifest.json",
 icons:{apple:{url:"/brand/villacheck-icon-192.png",sizes:"192x192",type:"image/png"}},
 title: "VillaCheck", description: "ตรวจสอบ Villa ก่อนโอนเงิน",
 ...sharingMetadata("VillaCheck", "ตรวจสอบข้อมูลที่พักและสถานะการอนุมัติก่อนโอนเงิน"),
};
export default function RootLayout({ children }: { children: React.ReactNode }) {
 return <html lang="th" className={lineSeed.variable}><body>{children}</body></html>;
}
