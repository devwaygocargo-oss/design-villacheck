import {useEffect, useId, useRef, useState, type FormEvent} from "react";
import {contactEvidenceMaxBytes, contactEvidenceTypes, contactFieldLimits} from "../server/contact-fields.mjs";
import {api, ApiError} from "./api";
import {useCopy} from "./cms";
import {usePublicLanguage} from "./publicLanguage";
import "./contact-form.css";

const initialForm = {type: "USER", name: "", email: "", phone: "", subject: "", message: ""};
const fields = ["name", "email", "phone", "subject", "message"] as const;
type Field = typeof fields[number];
type FieldError = "required" | "invalidEmail" | "tooLong";
type FieldErrors = Partial<Record<Field, FieldError>>;
type FileIssue = "fileType" | "fileSize" | "fileSignature" | "fileRead";

function selectionIssue(file: File | null): FileIssue | null {
  if (!file) return null;
  if (!contactEvidenceTypes.includes(file.type)) return "fileType";
  return file.size > 0 && file.size <= contactEvidenceMaxBytes ? null : "fileSize";
}

async function readEvidence(file: File) {
  const signatures: Record<string, number[]> = {
    "application/pdf": [37,80,68,70,45], "image/jpeg": [255,216,255], "image/png": [137,80,78,71,13,10,26,10],
  };
  const header = new Uint8Array(await file.slice(0, 8).arrayBuffer());
  if (!signatures[file.type].every((byte, index) => header[index] === byte)) return null;
  const data = await new Promise<string>((resolve,reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = reader.onabort = () => reject(Error("read"));
    reader.readAsDataURL(file);
  });
  return {type: file.type, data};
}

const wording = {
  th: {
    file: "หลักฐานประกอบ", fileHelp: "แนบได้ 1 ไฟล์ PDF, JPG หรือ PNG ขนาดไม่เกิน 1 MiB เฉพาะผู้ตรวจด้านการเงินที่ได้รับสิทธิ์เปิดไฟล์ได้ กรุณาปิดบังข้อมูลส่วนตัวที่ไม่เกี่ยวข้องก่อนแนบ",
    fileType: "เลือกไฟล์ PDF, JPG หรือ PNG", fileSize: "เลือกไฟล์ที่มีข้อมูลและขนาดไม่เกิน 1 MiB",
    fileSignature: "เนื้อหาไฟล์ไม่ตรงกับชนิดที่เลือก กรุณาเลือกไฟล์ใหม่", fileRead: "อ่านไฟล์ไม่ได้ กรุณาเลือกไฟล์อีกครั้ง", remove: "เอาไฟล์ออก",
    subject: "เรื่องที่ติดต่อ", message: "ข้อความ", optional: "ไม่บังคับ",
    help: "ทีมงานจะตอบกลับทางอีเมล กรุณาเว้นรหัสผ่าน รหัส OTP และเลขบัญชีเต็มออกจากข้อความ",
    required: "กรุณากรอกช่องนี้", invalidEmail: "กรอกอีเมลที่ติดต่อได้ เช่น name@example.com",
    tooLong: "ข้อความยาวเกินกำหนด", sending: "กำลังส่งข้อความ…", sent: "ส่งข้อความถึงทีมงานแล้ว",
    next: "ทีมงานจะติดต่อกลับทางอีเมลที่คุณระบุ", again: "ส่งข้อความอีกเรื่อง",
    failure: "ส่งข้อความไม่ได้ในขณะนี้ ข้อมูลที่กรอกยังอยู่ กรุณาลองอีกครั้งหรือใช้ช่องทางอีเมลด้านล่าง",
    limited: "ส่งข้อความบ่อยเกินไป กรุณารอสักครู่แล้วลองอีกครั้ง", submit: "ส่งข้อความ",
  },
  en: {
    file: "Supporting evidence", fileHelp: "Attach one PDF, JPG or PNG up to 1 MiB. Only authorised finance reviewers can open it. Hide unrelated personal details before attaching.",
    fileType: "Choose a PDF, JPG or PNG file.", fileSize: "Choose a non-empty file no larger than 1 MiB.",
    fileSignature: "The file content does not match its type. Choose another file.", fileRead: "We could not read this file. Select it again.", remove: "Remove file",
    subject: "Subject", message: "Message", optional: "optional",
    help: "We’ll reply by email. Leave passwords, one-time codes and full bank account numbers out of your message.",
    required: "Complete this field.", invalidEmail: "Enter an email address such as name@example.com.",
    tooLong: "The text exceeds the limit.", sending: "Sending your message…", sent: "Message sent",
    next: "Our team will reply to the email address you provided.", again: "Send another message",
    failure: "We couldn’t send your message. Your entries are still here. Try again or use the email option below.",
    limited: "You’ve sent several messages. Wait a little before trying again.", submit: "Send message",
  },
};

export default function ContactLead() {
  const id = useId(), t = useCopy(), {locale} = usePublicLanguage(), copy = wording[locale];
  const [form, setForm] = useState(initialForm);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [file, setFile] = useState<File | null>(null), [fileIssue, setFileIssue] = useState<FileIssue | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const [state, setState] = useState<"idle" | "sending" | "sent" | "failure" | "limited">("idle");
  const confirmation = useRef<HTMLDivElement>(null);
  useEffect(() => { if (state === "sent") confirmation.current?.focus(); }, [state]);
  const labels = {name: t("contact.name"), email: t("contact.email"), phone: t("contact.phone"), subject: copy.subject, message: copy.message};
  const submitLabel = t("contact.submit");
  const userLabel = t("contact.user");
  const title = t("contact.title");
  const update = (field: Field, value: string) => {
    setForm(previous => ({...previous, [field]: value}));
    if (errors[field]) setErrors(previous => ({...previous, [field]: undefined}));
    if (state === "failure" || state === "limited") setState("idle");
  };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (state === "sending") return;
    const invalid: FieldErrors = {};
    for (const field of fields) {
      const value = form[field].trim();
      if (field !== "phone" && !value) invalid[field] = "required";
      else if (value.length > contactFieldLimits[field]) invalid[field] = "tooLong";
      else if (field === "email" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) invalid[field] = "invalidEmail";
    }
    setErrors(invalid);
    const first = fields.find(field => invalid[field]);
    if (first) {
      const control = event.currentTarget.elements.namedItem(first);
      if (control instanceof HTMLElement) requestAnimationFrame(() => { if (control.isConnected) control.focus(); });
      return;
    }
    const invalidFile = selectionIssue(file);
    if (invalidFile) {setFileIssue(invalidFile);fileInput.current?.focus();return;}
    setState("sending");
    let attachment;
    if (file) {
      try {
        attachment = await readEvidence(file);
        if (!attachment) {setFileIssue("fileSignature");setState("idle");requestAnimationFrame(()=>fileInput.current?.focus());return;}
      } catch {setFileIssue("fileRead");setState("idle");requestAnimationFrame(()=>fileInput.current?.focus());return;}
    }
    try {
      await api("/leads", attachment ? {...form, attachment} : form);
      setForm(initialForm);setFile(null);setFileIssue(null);
      setState("sent");
    } catch (error) {
      setState(error instanceof ApiError && error.status === 429 ? "limited" : "failure");
    }
  };

  return <section className="contact-inquiry" aria-labelledby={id + "-title"}>
    <h2 id={id + "-title"}>{["ให้ทีมงานติดต่อกลับ","Request a callback"].includes(title)
      ? locale === "en" ? "Send the team a message" : "ส่งเรื่องถึงทีมงาน" : title}</h2>
    {state === "sent" ? <>
      <div ref={confirmation} tabIndex={-1} role="status" className="contact-confirmation"><strong>{copy.sent}</strong><p>{copy.next}</p></div>
      <button type="button" className="outline-button" onClick={() => {
        setState("idle");requestAnimationFrame(() => document.getElementById(id + "-name")?.focus());
      }}>{copy.again}</button>
    </> : <form className="portal-form contact-fields" noValidate onSubmit={submit}>
      <p className="contact-field-help">{copy.help}</p>
      <label htmlFor={id + "-type"}>{t("contact.type")}</label>
      <select id={id + "-type"} disabled={state === "sending"} value={form.type} onChange={e => setForm({...form, type: e.target.value})}>
        <option value="USER">{["ลูกค้า / ผู้ใช้","ลูกค้า / User","Guest / User"].includes(userLabel) ? locale === "en" ? "Guest" : "ผู้จองที่พัก" : userLabel}</option>
        <option value="MERCHANT">{t("contact.merchant")}</option>
      </select>
      {fields.map(field => {
        const controlId = id + "-" + field, error = errors[field];
        const control = {id: controlId, className: "standalone-field", name: field, value: form[field], required: field !== "phone",
          disabled: state === "sending", maxLength: contactFieldLimits[field], "aria-invalid": error ? true as const : undefined,
          "aria-describedby": error ? controlId + "-error" : undefined};
        return <div className="contact-field" key={field}>
          <label htmlFor={controlId}>{labels[field]}{field === "phone" ? ` (${copy.optional})` : ""}</label>
          {field === "message" ? <textarea {...control} rows={5} onChange={e => update(field, e.target.value)}/> :
            <input {...control} type={field === "email" ? "email" : field === "phone" ? "tel" : "text"}
              autoComplete={{name: "name", email: "email", phone: "tel", subject: "off"}[field]} onChange={e => update(field, e.target.value)}/>}
          {error && <p id={controlId + "-error"} className="contact-field-error">{copy[error]}</p>}
        </div>;
      })}
      <div className="contact-field">
        <label htmlFor={id+"-evidence"}>{copy.file} ({copy.optional})</label>
        <p id={id+"-file-help"} className="contact-field-help">{copy.fileHelp}</p>
        <input id={id+"-evidence"} ref={fileInput} type="file" name="attachment" disabled={state==="sending"}
          accept={contactEvidenceTypes.join(",")} aria-invalid={fileIssue?true:undefined}
          aria-describedby={id+"-file-help"+(fileIssue?" "+id+"-file-error":"")} onChange={event=>{
            const selected=event.target.files?.[0]||null;setFile(selected);setFileIssue(selectionIssue(selected));
            if(state==="failure"||state==="limited")setState("idle");
          }}/>
        {fileIssue&&<p id={id+"-file-error"} className="contact-field-error" role="alert">{copy[fileIssue]}</p>}
        {file&&<button className="outline-button" type="button" disabled={state==="sending"} onClick={()=>{
          if(fileInput.current)fileInput.current.value="";setFile(null);setFileIssue(null);fileInput.current?.focus();
        }}>{copy.remove}</button>}
      </div>
      {(state === "failure" || state === "limited") && <p role="alert" className="contact-field-error">{copy[state]}</p>}
      <button type="submit" disabled={state === "sending"} className="primary-button">{state === "sending" ? copy.sending :
        ["ส่งข้อมูลติดต่อ", "Send contact details"].includes(submitLabel) ? copy.submit : submitLabel}</button>
    </form>}
  </section>;
}
