import {isVillaReference} from "../server/villa-reference.mjs";

export function villaVerificationUrl(siteUrl: string, reference: string): string {
  const url = new URL(siteUrl)
  if (!["https:", "http:"].includes(url.protocol) || url.username || url.password) {
    throw new Error("URL เว็บไซต์ไม่ถูกต้อง")
  }
  url.pathname = "/"
  url.search = ""
  url.hash = new URLSearchParams({ page: "verify", item: reference }).toString()
  return url.href
}

export function qrReference(value: string): string | null {
  const raw = value.trim()
  if (validQrReference(raw)) return raw
  try {
    const url = new URL(raw)
    if (!["https:", "http:"].includes(url.protocol)) return null
    const villaPath = url.pathname.match(/^\/villa\/([^/]+)\/?$/)
    if (villaPath) return villaReferenceFromSlug(decodeURIComponent(villaPath[1]))
    return validQrReference(new URLSearchParams(url.hash.slice(1)).get("item"))
  } catch {
    return null
  }
}

function validQrReference(value: string | null): string | null {
  return isVillaReference(value,{caseInsensitivePrefix:true}) ? value : null
}

export function villaReferenceFromSlug(slug: string): string | null {
  if (slug.length > 220) return null
  return validQrReference(slug.slice(slug.lastIndexOf("~") + 1))
}

export function publicVillaHref(reference: string, name = "", from?: string): string {
  const qr = validQrReference(reference)
  if (!qr) return "/search"
  const label = name.normalize("NFC").toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, "-")
  const readable = Array.from(label).slice(0, 56).join("").replace(/^-+|-+$/g, "")
  const path = "/villa/" + encodeURIComponent(readable ? `${readable}~${qr}` : qr)
  return from ? `${path}?${new URLSearchParams({from})}` : path
}
