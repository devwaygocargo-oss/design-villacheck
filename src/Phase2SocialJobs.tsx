"use client";
import {useUiLanguage} from "./uiLanguage";
import {useCallback,useEffect,useRef,useState,type FormEvent} from "react";
import {bangkokLocalToUtc} from "../server/phase2-time.mjs";
type Job={id:string;villaId:string;source:string;kind:string;channel:string;month:string;status:string;postUrl:string|null;publishedAt:string|null;revision?:number;publishedBy?:string;history?:{status:string;by:string;at:string}[]};
const empty={source:"PACKAGE",kind:"image",channel:"facebook",month:"",status:"scheduled",postUrl:"",publishedAt:""};
export default function Phase2SocialJobs({request,villaId,facebookOnly=true}:{facebookOnly?:boolean;request:<T>(path:string,data?:unknown)=>Promise<T>;villaId:string}){
 const {locale}=useUiLanguage(),t=(th:string,en:string)=>locale==="en"?en:th;
 const [jobs,setJobs]=useState<Job[]>([]),[selected,setSelected]=useState(""),[form,setForm]=useState(empty),[busy,setBusy]=useState(false),[error,setError]=useState(""),[message,setMessage]=useState("");
 const lock=useRef(false),feedback=useRef<HTMLParagraphElement>(null),generation=useRef(0);
 const load=useCallback(async()=>{const n=++generation.current,r=await request<{jobs:Job[]}>("/phase2/social");if(n===generation.current)setJobs(r.jobs);},[request]);
 useEffect(()=>{setJobs([]);setSelected("");setForm(empty);void load().catch(e=>setError(e.message));return()=>{generation.current++;};},[load,villaId]);
 useEffect(()=>{if(error)feedback.current?.focus();},[error]);
 const existing=jobs.find(j=>j.id===selected);
 function choose(id:string){setSelected(id);setError("");setMessage("");const j=jobs.find(j=>j.id===id);setForm(j?{source:j.source,kind:j.kind,channel:j.channel,month:j.month,status:"published",postUrl:"",publishedAt:""}:empty);}
 async function save(e:FormEvent){e.preventDefault();if(lock.current)return;lock.current=true;setBusy(true);setError("");setMessage("");try{
  const result=await request<{job:Job}>("/phase2/social",{villaId,...form,publishedAt:form.publishedAt?bangkokLocalToUtc(form.publishedAt):undefined,...(existing?{jobId:existing.id,revision:existing.revision||1}:{})});
  const status=result.job.status==="published"?t("เผยแพร่แล้ว","published"):result.job.status==="scheduled"?t("นัดหมายแล้ว","scheduled"):result.job.status;
  await load();setSelected("");setForm(empty);setMessage(t("บันทึกสถานะ"+status+" ไม่มีการโพสต์อัตโนมัติ","Saved as "+status+". No post was published automatically."));
 }catch(e){setError(e instanceof Error?e.message:"บันทึกไม่สำเร็จ");}finally{lock.current=false;setBusy(false);}}
 return <section aria-label={t("ติดตามงานสื่อสังคม","Social job tracking")}><h2>{t("โควตาคอนเทนต์ Social","Social content quota")}</h2><p>{t("บันทึกติดตามงานเท่านั้น ไม่โพสต์ Social อัตโนมัติ งานที่นัดไว้เปลี่ยนเป็นเผยแพร่แล้วด้วยรายการและโควตาเดิม","Track scheduled and published posts here. Recording a publication updates the existing job and quota. Posts are published separately.")}</p>
 {error&&<p role="alert" tabIndex={-1} ref={feedback}>{error}</p>}{message&&<p role="status">{message}</p>}
 <label>{t("รายการ Social ที่จะบันทึก","Social job to record")}<select aria-label={t("รายการ Social ที่จะบันทึก","Social job to record")} disabled={busy} value={selected} onChange={e=>choose(e.target.value)}><option value="">{t("สร้างงานใหม่","Create new job")}</option>{jobs.filter(j=>j.villaId===villaId&&j.status==="scheduled").map(j=><option key={j.id} value={j.id}>{j.month} · {j.channel} · {j.kind} · {j.id}</option>)}</select></label>
 <form noValidate onSubmit={e=>void save(e)}><label>{t("งานทีม/แพ็กเกจ","Job source")}<select aria-label={t("งานทีม/แพ็กเกจ","Job source")} disabled={busy||Boolean(existing)} value={form.source} onChange={e=>setForm({...form,source:e.target.value,...(facebookOnly?{channel:"facebook"}:{})})}><option value="PACKAGE">{t("ตามแพ็กเกจ","Package")}</option><option value="TEAM">{t("ทีมงาน","Team")}</option></select></label>
 <label>{t("ประเภทชิ้นงาน","Content type")}<select aria-label={t("ประเภทชิ้นงาน","Content type")} disabled={busy||Boolean(existing)} value={form.kind} onChange={e=>setForm({...form,kind:e.target.value})}><option value="image">{t("ภาพเดี่ยว","Single image")}</option><option value="video">{t("วิดีโอ","Video")}</option></select></label>
 <label>{t("ช่องทาง","Channel")}<select aria-label={t("ช่องทาง","Channel")} disabled={busy||Boolean(existing)} value={form.channel} onChange={e=>setForm({...form,channel:e.target.value})}><option value="facebook">Facebook</option>{!facebookOnly&&<><option value="instagram">Instagram</option><option value="tiktok">TikTok</option></>}</select></label>
 <label>{t("เดือนที่ใช้สิทธิ์","Entitlement month")}<input type="month" disabled={busy||Boolean(existing)} value={form.month} onChange={e=>setForm({...form,month:e.target.value})}/></label>
 <label>{t("สถานะ","Status")}<select aria-label={t("สถานะ","Status")} disabled={busy||Boolean(existing)} value={form.status} onChange={e=>setForm({...form,status:e.target.value})}><option value="scheduled">{t("นัดหมายแล้ว","Scheduled")}</option><option value="published">{t("เผยแพร่แล้ว","Published")}</option></select></label>
 <label>{t("ลิงก์โพสต์","Post link")}<input type="url" disabled={busy} value={form.postUrl} onChange={e=>setForm({...form,postUrl:e.target.value})}/></label><label>{t("วันที่เผยแพร่ (เวลาไทย)","Publication time (Bangkok)")}<input type="datetime-local" disabled={busy} value={form.publishedAt} onChange={e=>setForm({...form,publishedAt:e.target.value})}/></label><button disabled={busy||!villaId||!form.month}>{existing?t("ยืนยันเผยแพร่งานเดิม","Confirm publication"):t("บันทึกชิ้นงาน","Save job")}</button></form>
 {jobs.filter(j=>j.villaId===villaId).map(j=><article key={j.id}><p>{j.id} · {j.source} · {j.month} · {j.channel} · {j.kind} · {j.status}</p>{j.postUrl&&<a href={j.postUrl} target="_blank" rel="noopener noreferrer">{t("เปิดโพสต์ที่บันทึก","Open recorded post")}</a>}{j.publishedBy&&<p>{t("ผู้บันทึกเผยแพร่:","Publication recorded by:")} {j.publishedBy} · {j.publishedAt}</p>}{j.history&&<ol aria-label={t("ประวัติงานสื่อสังคม","Social job history")}>{j.history.map((h,i)=><li key={i}>{h.status} · {h.by} · {h.at}</li>)}</ol>}</article>)}
 </section>;
}
