export const bookingContactSettingKey = "public_booking_contacts_visible";
export type BookingContact = {operator?: string; phone?: string; email?: string};

export function bookingContactsVisible(row?: {value: string} | null): boolean {
  // The current company policy stays enabled until an authorized operator switches it off.
  return row == null || row.value === "true";
}

export function publishedBookingContact(villa: {merchant?: unknown; phone?: unknown; email?: unknown}): BookingContact | undefined {
  // Only the contact fields on the approved property. Account recovery and KYC are separate records.
  const operator = typeof villa.merchant === "string" ? villa.merchant.trim() : "";
  const phone = typeof villa.phone === "string" ? villa.phone.trim() : "";
  const email = typeof villa.email === "string" ? villa.email.trim() : "";
  const contact: BookingContact = {};
  if (operator) contact.operator = operator;
  if (/^\+?[\d() .-]{6,30}$/.test(phone) && /^\d{6,15}$/.test(phone.replace(/\D/g, ""))) contact.phone = phone;
  if (email.length <= 320 && /^[^\s@<>?#]+@[^\s@<>?#]+\.[^\s@<>?#]+$/.test(email)) contact.email = email;
  return Object.keys(contact).length ? contact : undefined;
}
