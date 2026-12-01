import type {IconName} from "./Icon";
import type {Page} from "./prototype";

export type PortalRole = "Admin" | "Merchant" | "User" | "Business Owner";
export type PortalEntry = [page: Page, thai: string, english: string, icon: IconName, permission?: string];
type Group = {id: string; title: [string, string]; entries: PortalEntry[]};

const menus: Record<PortalRole, Group[]> = {
  Admin: [
    {id: "main", title: ["งานหลัก", "Daily work"], entries: [
      ["admin-dashboard", "ภาพรวมงาน", "Overview", "overview"],
      ["admin-pending-villas", "คิวตรวจเอกสาร", "Document queue", "files"],
      ["admin-property-trust", "ผลตรวจก่อนโอน", "Pre-payment checks", "shield"],
      ["admin-tickets", "รายงานปัญหาและคำร้อง", "Reports and tickets", "message"],
    ]},
    {id: "properties", title: ["ทะเบียนที่พัก", "Property registry"], entries: [
      ["admin-villas", "ที่พักทั้งหมด", "All properties", "home"],
      ["admin-approved-villas", "ที่พักที่อนุมัติแล้ว", "Approved properties", "check"],
      ["admin-owner-verification", "ยืนยันเจ้าของที่พัก", "Owner verification", "identity"],
      ["admin-qr", "ทะเบียน QR", "QR registry", "qr"],
      ["admin-archived-villas", "ที่พักที่เก็บถาวร", "Archived properties", "archive"],
    ]},
    {id: "accounts", title: ["บัญชีและสมาชิก", "Accounts and membership"], entries: [
      ["admin-users", "บัญชีผู้ใช้", "Guest accounts", "users"],
      ["admin-owners", "บัญชีผู้ประกอบการ", "Merchant accounts", "identity"],
      ["admin-membership", "สมาชิกและสิทธิ์ทดลอง", "Membership and trials", "key"],
      ["admin-checks", "ประวัติการตรวจสอบ", "Check history", "clock"],
    ]},
    {id: "content", title: ["เว็บไซต์และสื่อ", "Website and media"], entries: [
      ["admin-cms", "จัดการเว็บไซต์ (CMS)", "Website content (CMS)", "book"],
      ["admin-reviews", "รีวิวลูกค้า", "Guest reviews", "message"],
      ["admin-advertising", "โฆษณาและสื่อ", "Advertising and media", "camera"],
      ["admin-leads", "ผู้สนใจติดต่อ", "Inquiries", "mail"],
    ]},
    {id: "finance", title: ["การเงิน", "Finance"], entries: [
      ["admin-payments", "ตรวจการชำระเงิน", "Review payments", "card", "payments.review"],
      ["admin-receiving-bank", "บัญชีรับเงินของบริษัท", "Company receiving account", "card", "bank.manage"],
      ["admin-packages", "ราคาและแพ็กเกจ", "Pricing and packages", "book", "packages.configure"],
    ]},
    {id: "system", title: ["ระบบและประวัติ", "System and history"], entries: [
      ["admin-audit-log", "ประวัติการอนุมัติ", "Approval history", "clock"],
      ["admin-settings", "ตั้งค่าระบบ", "System settings", "settings", "system.configure"],
    ]},
  ],
  Merchant: [
    {id: "main", title: ["งานที่พัก", "Property workspace"], entries: [
      ["owner-dashboard", "ภาพรวม", "Overview", "overview"], ["owner-villas", "ที่พักของฉัน", "My properties", "home"],
      ["owner-add-villa", "เพิ่มที่พัก", "Add a property", "plus"], ["owner-pending", "จัดการเอกสาร", "Documents", "files"],
    ]},
    {id: "account", title: ["บัญชีและแพ็กเกจ", "Account and plans"], entries: [
      ["owner-membership", "แพ็กเกจและสิทธิ์", "Membership and benefits", "key"],
      ["owner-package", "สิทธิ์แพ็กเกจเดิม", "Legacy package access", "book"],
      ["owner-profile", "ข้อมูลบัญชี", "Account details", "identity"],
    ]},
  ],
  User: [
    {id: "main", title: ["บัญชีของฉัน", "My account"], entries: [
      ["user-dashboard", "ภาพรวม", "Overview", "overview"], ["user-precheck", "ตรวจข้อมูลก่อนโอน", "Check before paying", "shield"],
      ["user-checks", "ประวัติการตรวจสอบ", "Check history", "clock"], ["user-reports", "รายงานของฉัน", "My reports", "message"],
    ]},
    {id: "account", title: ["สมาชิกและการตั้งค่า", "Membership and settings"], entries: [
      ["user-membership", "แพ็กเกจสมาชิก", "Membership", "key"], ["user-profile", "ข้อมูลบัญชี", "Account details", "identity"],
    ]},
  ],
  "Business Owner": [{id: "main", title: ["งานของกิจการ", "Company workspace"], entries: [
    ["business-owner-workspace", "ภาพรวมเจ้าของกิจการ", "Owner overview", "overview"],
  ]}],
};

const parentPage: Partial<Record<Page, Page>> = {
  "admin-reports": "admin-tickets", "admin-subscriptions": "admin-approved-villas",
  "owner-villa-detail": "owner-villas", "owner-villa-edit": "owner-villas", "owner-preview": "owner-villas",
  "user-check-detail": "user-checks", "user-check-success": "user-checks", "user-report-detail": "user-reports",
};

export function activePortalEntry(page: Page) {
  return parentPage[page] ?? page;
}

export function portalMenu(role: PortalRole, permissions: readonly string[], phase1: boolean) {
  return menus[role].map(group => ({...group, entries: group.entries.filter(([page, , , , permission]) =>
    (!permission || permissions.includes(permission)) &&
    !(phase1 && role === "Admin" && page === "admin-advertising")
  )})).filter(group => group.entries.length > 0);
}
