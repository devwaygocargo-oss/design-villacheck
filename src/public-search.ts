export type PropertySearch = {
  query: string;
  province: string;
  status: string;
  guests: string;
  sort: string;
};

const statuses: Readonly<Record<string, string>> = {
  verified: "ตรวจสอบข้อมูลแล้ว",
  pending: "รอตรวจสอบ",
};
const guestGroups = new Set(["small", "medium", "large", "unknown"]);

function limitSearchText(text: string, limit: number) {
  if (text.length <= limit) return text;
  const last = text.charCodeAt(limit - 1);
  const next = text.charCodeAt(limit);
  const splitsSurrogatePair = last >= 0xd800 && last <= 0xdbff && next >= 0xdc00 && next <= 0xdfff;
  return text.slice(0, splitsSurrogatePair ? limit - 1 : limit);
}

export function readPropertySearch(params = new URLSearchParams()): PropertySearch {
  const guests = params.get("guests") || "";
  const status = params.get("status") || "";
  return {
    query: limitSearchText(params.get("q") || "", 120),
    province: limitSearchText(params.get("province") || "", 100),
    status: Object.prototype.hasOwnProperty.call(statuses, status) ? statuses[status] : "",
    guests: guestGroups.has(guests) ? guests : "",
    sort: params.get("sort") === "name" ? "A–Z" : "ล่าสุด",
  };
}

export function propertySearchHref(filters: Partial<PropertySearch> = {}): string {
  const params = new URLSearchParams();
  const query = limitSearchText(filters.query?.trim() || "", 120);
  const province = limitSearchText(filters.province?.trim() || "", 100);
  const status = Object.keys(statuses).find(key=>statuses[key] === filters.status);
  if (query) params.set("q",query);
  if (province) params.set("province",province);
  if (status) params.set("status",status);
  if (filters.guests && guestGroups.has(filters.guests)) params.set("guests",filters.guests);
  if (filters.sort === "A–Z") params.set("sort","name");
  return params.size ? `/search?${params}` : "/search";
}

export function safePropertySearchReturn(value: string | null): string {
  if (!value) return "/search";
  const [path, query] = value.split("?", 2);
  if (path !== "/search") return "/search";
  return propertySearchHref(readPropertySearch(new URLSearchParams(query)));
}
