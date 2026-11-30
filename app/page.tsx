import type { Metadata } from "next";
import { homepageMetadata, sharingMetadata } from "../src/site-metadata";
import HomePageClient from "./home-page-client";

export const metadata: Metadata = {
  ...homepageMetadata,
  ...sharingMetadata(homepageMetadata.title, homepageMetadata.description),
};

export default function HomePage() {
  return <HomePageClient />;
}
