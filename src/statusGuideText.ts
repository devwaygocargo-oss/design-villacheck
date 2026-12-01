import {statusGuideBlocks} from "../server/status-guide.mjs";
import type {CmsBlock} from "./cms";

const descriptions: Record<string, [string, string, string, string]> = {
  active: ["ใช้งานได้", "QR เปิดหน้าที่พักได้ ดูรายการหลักฐานและวันที่ตรวจ ก่อนเทียบกับประกาศที่คุณได้รับ", "Active", "The QR opens a property record. Check which items have evidence and when they were reviewed, then compare them with your listing."],
  pending: ["รอตรวจ", "ทีมงานยังตรวจข้อมูลไม่เสร็จ ให้ยืนยันรายละเอียดกับที่พักก่อนชำระเงิน", "Pending review", "The team is still reviewing the record. Confirm the details with the property before paying."],
  expired: ["หมดอายุ", "ดูวันหมดอายุที่ระบุ และขอข้อมูลปัจจุบันจากที่พักก่อนใช้รายการเดิมตัดสินใจ", "Expired", "Check the displayed expiry date and request current details from the property before relying on an older record."],
  inactive: ["ปิดใช้งาน", "รายการหรือ QR นี้ปิดใช้งานแล้ว ค้นหาที่พักตามชื่อเพื่อดูว่ามีรายการปัจจุบันหรือไม่", "Inactive", "This record or QR is inactive. Search the property by name to check for a current listing."],
  suspended: ["ระงับการใช้งาน", "พักการโอนไว้ก่อน หากต้องการทราบสถานะล่าสุด ให้ติดต่อทีมงานพร้อมชื่อที่พักหรือรหัส QR", "Suspended", "Pause the transfer. Contact the team with the property name or QR reference if you need its current status."],
  levels: ["ระดับการตรวจ", "ดูหลักฐานแยกตามรายการ ชื่อแพ็กเกจอย่างเดียวบอกไม่ได้ว่าเอกสารหรือบัญชีใดผ่านการตรวจแล้ว", "Verification levels", "Read the evidence for each item. A package name alone does not establish which documents or accounts have been checked."],
  owner: ["หลักฐานเจ้าของที่พัก", "ดูสถานะเอกสารที่ผู้ประกอบการส่งให้ตรวจ และยืนยันกับที่พักว่าผู้ที่คุณกำลังคุยด้วยมีสิทธิ์รับจอง", "Ownership evidence", "Read the review status of the documents supplied by the operator. Confirm with the property that your contact is authorised to take bookings."],
  reviews: ["รีวิวที่แสดงต่อสาธารณะ", "รีวิวที่เผยแพร่เป็นข้อมูลประกอบจากผู้เขียน โปรดดูข้อมูลปัจจุบันของที่พักแยกต่างหาก", "Published reviews", "Published reviews reflect the writer’s experience. Check the property’s current details separately."],
  privacy: ["รายละเอียดสำหรับสมาชิก", "หน้าที่พักอาจแสดงข้อมูลบางส่วน เข้าสู่ระบบเพื่อดูรายละเอียดตามสิทธิ์ของบัญชีและเทียบกับข้อมูลที่คุณได้รับ", "Details available to members", "Some details may be masked on the property page. Sign in to see what your account can access and compare it with the details you received."],
  "old-qr": ["QR เดิมเปิดไม่ได้", "ค้นหาชื่อที่พักหรือขอ QR ปัจจุบันจากที่พัก หากยังเปิดไม่ได้ ให้แจ้งทีมงานพร้อมชื่อที่พัก", "An older QR will not open", "Search the property by name or ask it for a current QR code. Contact the team with the property name if it still will not open."],
};

export function readableStatusBlocks(blocks: CmsBlock[], locale: "th" | "en"): CmsBlock[] {
  return (blocks.length ? blocks : statusGuideBlocks as CmsBlock[]).map(block => {
    const original = statusGuideBlocks.find(b => b.id === block.id);
    const copy = descriptions[block.id.replace(/^status-guide-/, "")];
    if (!original || !copy) return block;
    return {...block,
      title: block.title === original.title ? copy[locale === "en" ? 2 : 0] : block.title,
      body: block.body === original.body ? copy[locale === "en" ? 3 : 1] : block.body,
    };
  });
}
