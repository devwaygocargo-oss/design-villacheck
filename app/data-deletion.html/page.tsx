import type {Metadata} from "next";

export const metadata: Metadata={title:"คำแนะนำการลบข้อมูล | VillaCheck"};

export default function DataDeletionPage() {
  return <main className="vc-legal-page">
    <a className="home-logo-link" href="/" aria-label="VillaCheck กลับหน้าแรก">
      <img className="vc-wordmark" src="/brand/villacheck-horizontal.png" width="1244" height="250" alt=""/>
    </a>
    <h1>คำแนะนำการลบข้อมูลผู้ใช้ VillaCheck</h1>
    <p>ผู้ใช้ที่สมัครด้วยอีเมล Google หรือ Facebook สามารถส่งคำขอลบบัญชีและข้อมูลส่วนบุคคลได้ที่ <a href="mailto:villacheck69@gmail.com?subject=VillaCheck%20Data%20Deletion">villacheck69@gmail.com</a> โดยใช้หัวข้อ “VillaCheck — ขอให้ลบข้อมูล”</p>
    <ol><li>แจ้งอีเมลที่ใช้สมัครและช่องทางการเข้าสู่ระบบ ห้ามส่งรหัสผ่านหรือโทเคนเข้าถึงบัญชี</li><li>ทีมงานจะตรวจสอบความเป็นเจ้าของบัญชีก่อนดำเนินการ และอาจขอข้อมูลเพิ่มเติมเพื่อยืนยันตัวตน</li><li>หลังตรวจสอบ ทีมงานจะแจ้งขอบเขตข้อมูลที่ลบและผลการดำเนินการกลับทางอีเมล หากต้องเก็บข้อมูลบางรายการ เช่น หลักฐานธุรกรรมหรือข้อมูลที่จำเป็นตามกฎหมาย จะแจ้งเหตุผลให้ทราบ</li></ol>
    <h2>ยกเลิกการเชื่อมต่อ Facebook</h2><p>ไปที่การตั้งค่า Facebook → แอปและเว็บไซต์ → VillaCheck → ลบ การยกเลิกการเชื่อมต่อไม่ใช่การลบข้อมูลที่ VillaCheck เก็บไว้ โปรดส่งคำขอทางอีเมลตามขั้นตอนด้านบนด้วย</p>
    <p><a href="/">กลับสู่ VillaCheck</a></p>
  </main>;
}
