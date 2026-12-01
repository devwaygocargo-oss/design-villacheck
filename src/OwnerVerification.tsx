import PrivateDocumentPreview from "./PrivateDocumentPreview";
import {localeTag,uiText,useUiLanguage} from "./uiLanguage";
import VillaPagination from "./VillaPagination";
import {useCallback,useEffect,useRef,useState} from "react";
import { api, currentAccount } from "./api"
import {useReleaseConfiguration} from "./BusinessReadiness";
type ProofFile={id:string;name:string;type:string;url:string;uploadedAt?:string}
type Submission={demo?:boolean;villaId:string;villaName:string;status:string;revision:number;ownerName?:string;reason?:string;reviewedByName?:string;reviewedAt?:string;files:{face?:ProofFile;house?:ProofFile}}
type Villa={id:string;name:string;eligible:boolean;packageId:string}
type Props={admin?:boolean;villaId?:string;paginate?:boolean;onSaved?:()=>void}
type OwnerData={villas:Villa[];submissions:Submission[]}
type LoadState={status:"loading"}|{status:"failed";message:string}|{status:"ready";data:OwnerData}
type OwnerAction={villaId:string;expectedRevision:number}&(
 |{action:"review";status:"accepted"|"changes"|"rejected";reason?:string;faceMatched?:boolean;houseMatched?:boolean;ownerConfirmed?:boolean}
 |{action:"upload";slot:"face"|"house";file:{name:string;type:string;data:string}}
 |{action:"submit";ownerName:string;consent:boolean}
);
type Act=(action:OwnerAction|(()=>Promise<OwnerAction>))=>Promise<void>
const labels:Record<string,string>={draft:"ร่างหลักฐาน",pending:"รอ Admin ตรวจ",accepted:"ยืนยันเจ้าของบ้านแล้ว",changes:"ขอหลักฐานเพิ่มเติม",rejected:"ไม่อนุมัติ"}
function Proof({file,label,admin=false}:{file?:ProofFile;label:string;admin?:boolean}){
 const url=file?(admin?file.url.replace(/^\/api\/documents\//,"/api/admin/documents/"):file.url):""
 return <section className="owner-proof-card" aria-label={label}><h4>{uiText(label)}</h4>{file?<><p className="owner-proof-filename">{file.name}</p>{admin&&(file.type.startsWith("image/")?<PrivateDocumentPreview src={url+"?preview=1"} alt={label} loading="lazy"/>:file.type==="video/mp4"?<video src={url+"?preview=1"} controls playsInline preload="metadata"/>:<div className="owner-proof-pdf">{uiText("PDF · เอกสารแนบ")}</div>)}<p>{file.type}{file.uploadedAt&&<>{uiText(" · ส่งเมื่อ ")}{new Date(file.uploadedAt).toLocaleString(localeTag())}</>}</p><div className="button-row"><a className="outline-button" href={url+"?preview=1"} target="_blank" rel="noopener noreferrer">{uiText("เปิดดู")}{uiText(label)} ↗</a><a href={url} download={file.name}>{uiText("ดาวน์โหลด")}</a></div></>:<p>{uiText("ยังไม่ได้แนบ")}{uiText(label)}</p>}</section>
}
function Decision({row,busy,canWrite,eligible,act}:{row:Submission;busy:boolean;canWrite:boolean;eligible:boolean;act:Act}){
 const {locale}=useUiLanguage();
 const [face,setFace]=useState(false),[house,setHouse]=useState(false),[owner,setOwner]=useState(false),[reason,setReason]=useState("");
 const pending=row.status==="pending";
 const canAccept=eligible&&Boolean(row.files.face&&row.files.house);
 const review={action:"review",villaId:row.villaId,expectedRevision:row.revision} as const;
 return <article className="merchant-panel">
  <h3>{row.villaName} · {uiText(labels[row.status])}</h3>
  {row.demo&&<p>{uiText("DUMMY · หลักฐานสำหรับสาธิต ไม่ใช่เอกสารหรือการตรวจยืนยันจริง")}</p>}
  <p>{uiText("ชื่อเจ้าของบ้าน: ")}{row.ownerName||uiText("ยังไม่ระบุ")}</p>
  <div className="owner-proof-grid">
   <Proof admin file={row.files.face} label={uiText("ภาพ/วิดีโอใบหน้า")}/>
   <Proof admin file={row.files.house} label={uiText("ทะเบียนบ้าน")}/>
  </div>
  {row.reason&&<p>{uiText("เหตุผล: ")}{row.reason}</p>}
  {row.reviewedByName&&<p>{uiText("ผู้ตรวจ: ")}{row.reviewedByName} · {row.reviewedAt&&new Date(row.reviewedAt).toLocaleString(localeTag())}</p>}
  {canWrite&&(pending||row.status==="accepted")&&<div className="portal-form">
   {pending&&<>
    {!eligible&&<p role="status">{locale==="en"?"Approval requires an approved property with active owner verification eligibility.":"อนุมัติได้เมื่อที่พักผ่านอนุมัติและมีสิทธิ์ยืนยันเจ้าของที่ยังใช้งานอยู่"}</p>}
    <label><input type="checkbox" checked={face} disabled={busy||!canAccept} onChange={e=>setFace(e.target.checked)}/>{uiText("ตรวจภาพ/วิดีโอใบหน้าเทียบกับหลักฐานยืนยันเจ้าของบ้านแล้ว")}</label>
    <label><input type="checkbox" checked={house} disabled={busy||!canAccept} onChange={e=>setHouse(e.target.checked)}/>{uiText("ตรวจชื่อและที่อยู่ในทะเบียนบ้านเชื่อมโยงกับที่พักแล้ว")}</label>
    <label><input type="checkbox" checked={owner} disabled={busy||!canAccept} onChange={e=>setOwner(e.target.checked)}/>{uiText("ได้รับการยืนยันจากเจ้าของบ้านและตรวจสิทธิ์ผู้ดูแลแล้ว")}</label>
   </>}
   <label>{uiText("เหตุผลขอแก้ไขหรือไม่อนุมัติ")}<textarea value={reason} disabled={busy} maxLength={2000} onChange={e=>setReason(e.target.value)}/></label>
   <div className="button-row">
    {pending&&<button type="button" disabled={busy||!canAccept||!face||!house||!owner}
     onClick={()=>void act({...review,status:"accepted",faceMatched:face,houseMatched:house,ownerConfirmed:owner})}>{uiText("อนุมัติยืนยันเจ้าของบ้าน")}</button>}
    <button type="button" disabled={busy||!reason.trim()} onClick={()=>void act({...review,status:"changes",reason})}>{uiText("ขอหลักฐานเพิ่มเติม")}</button>
    <button type="button" disabled={busy||!reason.trim()} onClick={()=>void act({...review,status:"rejected",reason})}>{uiText("ไม่อนุมัติ")}</button>
   </div>
  </div>}
 </article>;
}

export default function OwnerVerification(props:Props){
 const {config}=useReleaseConfiguration();
 const access=config?.ownerEvidence?.[props.admin?"staff":"merchant"];
 if(access?.read===false)return null;
 return <OwnerEvidencePanel key={(props.admin?"staff":"merchant")+":"+String(props.villaId??"")} {...props} canWrite={access?.write!==false}/>;
}

function OwnerEvidencePanel({admin=false,villaId,paginate=false,onSaved,canWrite}:Props&{canWrite:boolean}){
 const {locale}=useUiLanguage(),copy=(th:string,en:string)=>locale==="en"?en:th;
 const [state,setState]=useState<LoadState>({status:"loading"});
 const [selected,setSelected]=useState(villaId||"");
 const [ownerName,setOwnerName]=useState(""),[consent,setConsent]=useState(false);
 const [busy,setBusy]=useState(false),[error,setError]=useState(""),[message,setMessage]=useState("");
 const [filter,setFilter]=useState(villaId?"all":"pending"),[reviewId,setReviewId]=useState("");
 const loadRequest=useRef<AbortController|null>(null);
 const mounted=useRef(false),working=useRef(false);
 const path=admin?"/admin/owner-verification":"/merchant/owner-verification";
 const load=useCallback(async()=>{
  loadRequest.current?.abort();
  const request=new AbortController();
  loadRequest.current=request;
  setState({status:"loading"});
  try{
   const data=await api<OwnerData>(path+(villaId?"?villaId="+encodeURIComponent(villaId):""),undefined,{signal:request.signal});
   if(request.signal.aborted)return;
   const selectable=data.villas.filter(v=>v.packageId!=="basic");
   setSelected(previous=>villaId??(selectable.some(v=>v.id===previous)?previous:
    selectable.find(v=>v.eligible)?.id||selectable[0]?.id||""));
   setState({status:"ready",data});
  }catch(error){
   if(!request.signal.aborted)setState({status:"failed",message:error instanceof Error?error.message:"โหลดหลักฐานไม่สำเร็จ"});
  }
 },[path,villaId]);
 useEffect(()=>{
  mounted.current=true;
  void load();
  return()=>{mounted.current=false;loadRequest.current?.abort();};
 },[load]);
 useEffect(()=>{setOwnerName("");setConsent(false);},[selected]);

 const act:Act=async action=>{
  if(!canWrite||working.current||state.status!=="ready")return;
  working.current=true;setBusy(true);setError("");setMessage("");
  try{
   const data=typeof action==="function"?await action():action;
   if(!mounted.current)return;
   await currentAccount();
   if(!mounted.current)return;
   await api(path,data);
   if(!mounted.current)return;
   // api() already emits the shared public villa refresh for these writes.
   if(data.action==="submit"||data.action==="review")onSaved?.();
   await load();
   if(mounted.current)setMessage("บันทึกหลักฐานและสถานะแล้ว");
  }catch(error){
   if(mounted.current)setError(error instanceof Error?error.message:"บันทึกไม่สำเร็จ");
  }finally{
   working.current=false;
   if(mounted.current)setBusy(false);
  }
 };
 const villas=state.status==="ready"?state.data.villas:[];
 const rows=state.status==="ready"?state.data.submissions:[];
 const selectable=villas.filter(v=>v.packageId!=="basic");
 const villa=villas.find(v=>v.id===selected);
 const row=rows.find(r=>r.villaId===selected);
 const editable=!row||["draft","changes","rejected"].includes(row.status);
 const reviewRows=rows.filter(r=>(!villaId||r.villaId===villaId)&&(filter==="all"||r.status===filter));
 const activeReview=reviewRows.find(r=>r.villaId===reviewId)||reviewRows[0];
 const displayedReviews=paginate&&admin&&!villaId?(activeReview?[activeReview]:[]):reviewRows;
 const hasSelectedEvidence=rows.some(r=>r.villaId===villaId);

 function upload(slot:"face"|"house",file?:File){
  if(!file||!villa?.eligible||!editable)return;
  if(file.size>2*1024*1024){setError("ไฟล์ต้องไม่เกิน 2 MB");return;}
  void act(async()=>{
   const data=await new Promise<string>((resolve,reject)=>{
    const reader=new FileReader();
    reader.onload=()=>resolve(String(reader.result));
    reader.onerror=()=>reject(Error("อ่านไฟล์ไม่สำเร็จ"));
    reader.readAsDataURL(file);
   });
   return {action:"upload",villaId:villa.id,expectedRevision:row?.revision||0,slot,file:{name:file.name,type:file.type,data}};
  });
 }

 if(!admin&&villas.length&&(villaId?villa?.packageId==="basic":villas.every(v=>v.packageId==="basic")))return <section className="merchant-panel owner-verification"><p>{uiText("Basic Verify ไม่ต้องยืนยันเจ้าของบ้าน")}</p></section>;
 return <section className="merchant-panel owner-verification">
  <h2>{uiText("เอกสารยืนยันเจ้าของบ้าน · Online Verify ขึ้นไป")}</h2>
  <p>{uiText("Basic Verify ไม่ต้องยืนยันเจ้าของบ้าน")}</p>
  <p>{uiText("เจ้าของบ้านส่งภาพหรือวิดีโอยืนยันใบหน้า พร้อมทะเบียนบ้านให้ Admin ตรวจด้วยตนเอง และยืนยันสิทธิ์ผู้ดูแลก่อนแสดงผลยืนยันเจ้าของบ้าน")}</p>
  <p>{uiText("หลักฐานเป็นส่วนตัว เปิดได้เฉพาะเจ้าของบัญชีผู้ส่งและ Admin ไม่มีการแสดงใบหน้าหรือทะเบียนบ้านบนหน้าสาธารณะ")}</p>
  {!canWrite&&<p role="status">{copy("เปิดดูหลักฐานได้อย่างเดียว ขณะนี้ยังไม่เปิดให้ส่งหลักฐานหรือบันทึกผลตรวจ","Evidence is read-only. Uploads and decisions are currently unavailable.")}</p>}
  {error&&<p role="alert">{uiText(error)}</p>}
  {message&&<p role="status">{uiText(message)}</p>}
  <button type="button" disabled={busy||state.status==="loading"} onClick={()=>void load()}>{uiText("โหลดหลักฐานล่าสุด")}</button>
  {state.status==="loading"?<p role="status">{copy("กำลังโหลดหลักฐานยืนยันเจ้าของบ้าน…","Loading owner verification evidence…")}</p>
   :state.status==="failed"?<p role="alert">{uiText(state.message)}</p>
   :admin?<>
    {villaId&&!hasSelectedEvidence&&<div className="owner-proof-grid">
     <Proof admin label={uiText("ภาพ/วิดีโอใบหน้า")}/><Proof admin label={uiText("ทะเบียนบ้าน")}/>
    </div>}
    <label>{uiText("สถานะหลักฐาน")}<select aria-label={uiText("สถานะหลักฐาน")} disabled={busy} value={filter} onChange={e=>{setFilter(e.target.value);setReviewId("");}}>
     <option value="all">{uiText("ทั้งหมด")}</option>
     {Object.entries(labels).map(([id,label])=><option key={id} value={id}>{uiText(label)}</option>)}
    </select></label>
    {paginate&&!villaId&&activeReview&&<VillaPagination items={reviewRows.map(r=>({id:r.villaId,name:r.villaName}))} selectedId={activeReview.villaId} onSelect={setReviewId} disabled={busy} label={uiText("เอกสารยืนยันเจ้าของบ้าน")}/>}
    {displayedReviews.map(r=><Decision key={r.villaId+":"+r.revision} row={r} busy={busy} canWrite={canWrite} eligible={villas.some(v=>v.id===r.villaId&&v.eligible)} act={act}/>)}
    {!reviewRows.length&&<p role="status">{villaId&&!hasSelectedEvidence
     ?uiText("ที่พักนี้ยังไม่ได้ส่งทะเบียนบ้านและหลักฐานใบหน้าให้ตรวจ")
     :rows.length===0?copy("ยังไม่มีการส่งหลักฐานยืนยันเจ้าของบ้าน","No owner verification evidence has been submitted.")
     :uiText("ไม่มีหลักฐานในสถานะที่เลือก")}</p>}
   </>:<>
    {!villaId&&selectable.length>0&&<label>{uiText("ที่พักที่ต้องการยืนยัน")}<select aria-label={uiText("ที่พักที่ต้องการยืนยัน")} disabled={busy} value={selected}
     onChange={e=>{setSelected(e.target.value);setOwnerName("");setConsent(false);setMessage("");setError("");}}>
      {selectable.map(v=><option key={v.id} value={v.id}>{uiText(v.name)}</option>)}
    </select></label>}
    {!villa?<p role="status">{copy("ยังไม่มีที่พักสำหรับตรวจหลักฐานเจ้าของบ้าน","No properties are available for owner verification.")}</p>:<>
     {!villa.eligible&&<p>{uiText("ส่งหลักฐานได้หลังที่พักผ่านอนุมัติ และมีOnline Verify ขึ้นไปที่ใช้งานอยู่")}</p>}
     {row?<p>{uiText("สถานะ: ")}{uiText(labels[row.status])}{row.reason&&" · "+row.reason}{row.reviewedAt&&" · "+new Date(row.reviewedAt).toLocaleString(localeTag(),{timeZone:"Asia/Bangkok"})}</p>
      :<p role="status">{uiText("ที่พักนี้ยังไม่ได้ส่งทะเบียนบ้านและหลักฐานใบหน้าให้ตรวจ")}</p>}
     {row?.demo&&<p>{uiText("DUMMY · หลักฐานสำหรับสาธิต ไม่ใช่เอกสารหรือการตรวจยืนยันจริง")}</p>}
     <Proof file={row?.files.face} label={uiText("หลักฐานใบหน้า")}/>
     <Proof file={row?.files.house} label={uiText("ทะเบียนบ้าน")}/>
     {canWrite&&villa.eligible&&editable&&<form className="portal-form" onSubmit={e=>{
      e.preventDefault();
      void act({action:"submit",villaId:villa.id,expectedRevision:row?.revision||0,ownerName,consent});
     }}>
      <label>{uiText("ภาพหรือวิดีโอยืนยันใบหน้า")}<input type="file" accept="image/jpeg,image/png,video/mp4" disabled={busy}
       onChange={e=>{upload("face",e.target.files?.[0]);e.target.value="";}}/>
       <small>{uiText("JPG / PNG / MP4 ไม่เกิน 2 MB · เห็นใบหน้าชัดเจน หากใช้วิดีโอให้เจ้าของบ้านแนะนำตัวและบอกชื่อที่พัก")}</small>
      </label>
      <label>{uiText("ทะเบียนบ้าน")}<input type="file" accept="image/jpeg,image/png,application/pdf" disabled={busy}
       onChange={e=>{upload("house",e.target.files?.[0]);e.target.value="";}}/>
       <small>{uiText("JPG / PNG / PDF ไม่เกิน 2 MB · แสดงชื่อและที่อยู่ที่เชื่อมโยงกับที่พัก ปิดข้อมูลของบุคคลอื่นที่ไม่เกี่ยวข้องได้")}</small>
      </label>
      <label>{uiText("ชื่อเจ้าของบ้านตามหลักฐาน")}<input required maxLength={300} value={ownerName} disabled={busy} onChange={e=>setOwnerName(e.target.value)}/></label>
      <label><input type="checkbox" required checked={consent} disabled={busy} onChange={e=>setConsent(e.target.checked)}/>{uiText("ยืนยันว่าเป็นเจ้าของบ้านหรือได้รับอนุญาตจากเจ้าของบ้าน และเจ้าของข้อมูลยินยอมให้ VillaCheck ตรวจหลักฐานนี้เพื่อยืนยันตัวตนและสิทธิ์ดูแลที่พัก")}</label>
      <p>{uiText("ทะเบียนบ้านเป็นหลักฐานประกอบ ทีมงานจะตรวจสิทธิ์และขอข้อมูลเพิ่มเติมเมื่อจำเป็น การส่งหลักฐานยังไม่ถือว่าผ่านการยืนยัน")}</p>
      <button type="submit" className="primary-button" disabled={busy||!row?.files.face||!row?.files.house||!consent}>{uiText("ส่งให้ Admin ยืนยันเจ้าของบ้าน")}</button>
     </form>}
    </>}
   </>}
 </section>;
}
