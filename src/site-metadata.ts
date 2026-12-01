export const publicSiteOrigin = "https://www.villacheckth.com";

export const homepageMetadata = {
  title: "VillaCheck | เช็กข้อมูลพูลวิลล่าก่อนโอนมัดจำ",
  description:
    "เช็กข้อมูลพูลวิลล่า ช่องทางจอง และชื่อผู้รับเงินก่อนโอนมัดจำกับ VillaCheck ผ่านโปรไฟล์และ Trust QR เจ้าของพูลวิลล่าทดลองใช้งานฟรี 90 วัน",
};

export function sharingMetadata(title: string, description: string) {
  const imageUrl = "/opengraph-image";

  return {
    openGraph: {
      title,
      description,
      type: "website" as const,
      locale: "th_TH",
      images: [{ url: imageUrl, width: 1200, height: 630, alt: "VillaCheck" }],
    },
    twitter: {
      title,
      description,
      card: "summary_large_image" as const,
      images: [imageUrl],
    },
  };
}
