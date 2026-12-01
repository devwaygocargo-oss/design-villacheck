import {normalizeProvince, provinceCode} from './thai-provinces.mjs';

type CountField = 'guestCapacity' | 'bedrooms' | 'bathrooms';
type StoredDetails = Partial<Record<CountField | 'description', unknown>>;
type Villa = { province: string; guest_capacity?: unknown };
type Counts = Record<CountField, number | null>;
export type PublicVillaFacts = Counts & {province:string; provinceCode:string|null};

export type VillaFactWarning = {
  field: CountField;
  source: 'legacyCapacity' | 'description';
  structuredValue: number;
  conflictingValue: number;
};

function count(value: unknown): number | null {
  const numeric = typeof value === 'string' && /^\d{1,5}$/.test(value.trim())
    ? Number(value.trim())
    : value;
  return typeof numeric === 'number' && Number.isInteger(numeric) && numeric >= 0 && numeric <= 10000
    ? numeric
    : null;
}

export function publicVillaFacts(villa: Villa, details: StoredDetails | null | undefined): PublicVillaFacts {
  // The approved page is authoritative when the field exists, even if the editor cleared it.
  const guestCapacity = details && Object.prototype.hasOwnProperty.call(details, 'guestCapacity')
    ? count(details.guestCapacity)
    : count(villa.guest_capacity);
  return {
    province: normalizeProvince(villa.province) ?? villa.province.trim(),
    provinceCode: provinceCode(villa.province),
    guestCapacity,
    bedrooms: count(details?.bedrooms),
    bathrooms: count(details?.bathrooms),
  };
}

// Only flag explicit single-number claims. Human reviewers decide whether to amend a field or copy.
const descriptionClaims: Record<CountField, RegExp> = {
  guestCapacity: /(?:รองรับ(?:ผู้(?:เข้า)?พัก)?|(?:ผู้)?เข้าพักได้|พักได้|จำนวนผู้เข้าพัก)\s*(?:สูงสุด\s*)?(\d{1,5})\s*(?:คน|ท่าน)|\b(?:sleeps|capacity\s*:)\s*(\d{1,5})\b/giu,
  bedrooms: /(?<![\d.,/–—-])(\d{1,5})\s*(?:ห้องนอน|bedrooms?\b)|(?:ห้องนอน|\bbedrooms?)\s*[:：]\s*(\d{1,5})\b/giu,
  bathrooms: /(?<![\d.,/–—-])(\d{1,5})\s*(?:ห้องน้ำ|bathrooms?\b)|(?:ห้องน้ำ|\bbathrooms?)\s*[:：]\s*(\d{1,5})\b/giu,
};

export function villaFactWarnings(villa: Villa, details: StoredDetails | null | undefined): VillaFactWarning[] {
  const facts: Counts = publicVillaFacts(villa, details);
  const warnings: VillaFactWarning[] = [];
  const legacy = count(villa.guest_capacity);
  if (legacy !== null && facts.guestCapacity !== null && legacy !== facts.guestCapacity) {
    warnings.push({field: 'guestCapacity', source: 'legacyCapacity', structuredValue: facts.guestCapacity, conflictingValue: legacy});
  }
  if (typeof details?.description !== 'string') return warnings;
  const text = details.description.slice(0, 5000).replace(/[๐-๙]/g, digit => String(digit.charCodeAt(0) - 0x0e50));
  // Hide compound quantities before looking for a single count. A marker prevents a match from
  // joining words across the removed text (e.g. "2 – 3 bedrooms" or "bathrooms: 1.5").
  const singleClaims = text.replace(/\d+(?:\s*(?:[-–—/.,]|\bto\b|ถึง)\s*\d+)+/giu, '#');
  for (const field of Object.keys(descriptionClaims) as CountField[]) {
    const structuredValue = facts[field];
    if (structuredValue === null) continue;
    for (const match of singleClaims.matchAll(descriptionClaims[field])) {
      const claimed = count(match[1] ?? match[2]);
      if (claimed !== null && claimed !== structuredValue) {
        warnings.push({field, source: 'description', structuredValue, conflictingValue: claimed});
        break;
      }
    }
  }
  return warnings;
}
