import {t as translateSystem} from "./locale"
import PropertyWriteFieldset from "./PropertyWriteFieldset";
import {useEffect,useLayoutEffect,useRef,useState} from 'react'
import {api,ApiError} from './api'
import PrivateDocumentPreview from './PrivateDocumentPreview'
import type {Document as VillaDocument} from './merchantStore'
import {useLocale,formatDate,formatNumber} from './locale'
import './dashboard-documents.css'
type Doc={id:string;kind:string;name:string;status:string;remark:string;mime?:string;uploadedAt?:string;supersededAt?:string;removedAt?:string}
type HistoryEntry={action:string;at?:string;documentId?:string;kind?:string;status?:string;remark?:string;reason?:string}
type Review={counts?:{documents:number};revision:number;documents:Doc[];history:HistoryEntry[];kinds:Record<string,string>}
const statusKeys:Record<string,string>={pending:'รอตรวจสอบ',accepted:'ผ่านการตรวจ',changes:'รอการแก้ไข',rejected:'ไม่ผ่านการตรวจ'}
type Props={villaId:string;admin?:boolean;onChanged?:()=>void;onBusyChange?:(busy:boolean)=>void;originalDocument?:VillaDocument;
 selectedDocumentId?:string;onSelectDocument?:(id:string)=>void;onReviewReadiness?:(ready:boolean|null)=>void;onPropertyDecision?:()=>void}
export default function OwnershipDocuments({villaId,admin=false,onChanged,onBusyChange,originalDocument,selectedDocumentId,onSelectDocument,onReviewReadiness,onPropertyDecision}:Props){
 const {t,locale}=useLocale()
 const writeLock=useRef(false)
 const [localSelection,setLocalSelection]=useState(''),[previewId,setPreviewId]=useState('');
 const [uploadProgress,setUploadProgress]=useState<{done:number;total:number}|null>(null),[uploadMessage,setUploadMessage]=useState('')
 const copy=(th:string,en:string)=>locale==='en'?en:th
 const [state,setState]=useState<Review|null>(null),[error,setError]=useState(''),[loading,setLoading]=useState(true),[kind,setKind]=useState('ownership'),[replacement,setReplacement]=useState(''),[busy,setBusy]=useState(false),[remark,setRemark]=useState<Record<string,string>>({})
 useLayoutEffect(()=>{onBusyChange?.(busy);return()=>onBusyChange?.(false)},[busy,onBusyChange])
 const path=`/${admin?'admin':'merchant'}/ownership-documents`
 const load=async(isCurrent:()=>boolean=()=>true)=>{const data=await api<Review>(path+'?villaId='+encodeURIComponent(villaId));if(isCurrent()){setState({...data,documents:data.documents??[],history:data.history??[]});setError('');setLoading(false)}}
 useEffect(()=>{let current=true;setState(null);setError('');setLoading(true);setReplacement('');setLocalSelection('');setPreviewId('');setRemark({});setUploadMessage('');void load(()=>current).catch(e=>{if(current){setError(e instanceof Error?e.message:translateSystem('โหลดเอกสารไม่สำเร็จ'));setLoading(false)}});return()=>{current=false}},[villaId,admin])
 async function perform(data:{action:'review'|'remove';documentId:string;status?:string;remark?:string;confirm?:boolean;reason?:string}){
  if(writeLock.current||!state)return;
  const current=state.documents.find(doc=>doc.id===data.documentId&&!doc.supersededAt&&!doc.removedAt);
  if(!current || (data.action==='review' && (current.status!=='pending' || !['accepted','changes','rejected'].includes(data.status||''))))return;
  if(data.action==='review'&&data.status!=='accepted'&&!data.remark?.trim()){setError(copy('ระบุเหตุผลสำหรับเอกสารฉบับนี้','Enter a reason for this document'));return;}
  writeLock.current=true;setBusy(true);setError('');setUploadProgress(null);setUploadMessage('');
  try {
   const result=await api<Review>(path,{...data,villaId,revision:state.revision});
   if(Array.isArray(result.documents))setState({...state,...result,history:result.history??state.history,kinds:state.kinds});
   if(data.action==='review'){
    selectDocument(current.id);
    setUploadMessage(copy('บันทึกผลเอกสาร','Document decision saved')+' · '+(current.name||t(state.kinds[current.kind]||current.kind))+' · '+t(statusKeys[data.status!]));
   }
   onChanged?.();
   await load();
  } catch(e) {
   if(e instanceof ApiError&&e.status===409)await load().catch(()=>{});
   setError(e instanceof Error?e.message:translateSystem('บันทึกไม่สำเร็จ'));
  } finally {writeLock.current=false;setBusy(false);}
 }
 async function uploadFiles(files:File[]){
  if(!files.length||!state||writeLock.current)return
  setError('');setUploadMessage('');setUploadProgress(null)
  const available=Math.max(0,10-(state.counts?.documents??0))
  if(replacement&&files.length!==1){setError(copy('การเปลี่ยนเอกสารเดิมเลือกได้ครั้งละ 1 ไฟล์','Select one file when replacing an existing document'));return}
  if(!replacement&&files.length>available){setError(copy(`เลือกได้อีก ${available} ไฟล์ โดยเอกสารรวมต้องไม่เกิน 10 ไฟล์`,`You can add ${available} more files, up to 10 documents in total`));return}
  const invalid=files.find(file=>file.size>2*1024*1024||!['application/pdf','image/jpeg','image/png'].includes(file.type))
  if(invalid){setError(invalid.name+': '+translateSystem('รองรับ PDF, JPG, PNG ไม่เกิน 2 MB'));return}
  writeLock.current=true;setBusy(true);setUploadProgress({done:0,total:files.length})
  let done=0,revision=state.revision
  try{
   for(const file of files){
    const data=await new Promise<string>((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result));reader.onerror=()=>reject(Error(translateSystem('อ่านไฟล์ไม่สำเร็จ')));reader.readAsDataURL(file)})
    const result=await api<Review>(path,{villaId,revision,action:'upload',kind,additional:!replacement,replacementDocumentId:replacement||undefined,file:{name:file.name,data}})
    revision=result.revision;done++;setUploadProgress({done,total:files.length})
   }
   await load();setReplacement('');setUploadMessage(copy(`อัปโหลดสำเร็จ ${done} ไฟล์`,`Uploaded ${done} files`))
  }catch(e){
   await load().catch(()=>{})
   const detail=e instanceof Error?e.message:translateSystem('บันทึกไม่สำเร็จ')
   setError(copy(`อัปโหลดสำเร็จ ${done}/${files.length} ไฟล์ หยุดที่ ${files[done]?.name||'การโหลดรายการ'}: ${detail} กรุณาตรวจรายการก่อนเลือกไฟล์ที่ยังไม่สำเร็จใหม่`,`Uploaded ${done}/${files.length} files. Stopped at ${files[done]?.name||'refreshing the list'}: ${detail}. Check the list before selecting the remaining files again.`))
  }finally{writeLock.current=false;setBusy(false);if(done)onChanged?.()}
 }
 const documents=state?.documents.filter(d=>typeof d.id==='string'&&d.id.length>0&&!d.supersededAt&&!d.removedAt)||[];
 const pending=documents.filter(doc=>doc.status==='pending');
 const originalId=originalDocument?.data?.match(/^\/api\/(?:admin\/)?documents\/([^/?#]+)(?:[?#]|$)/)?.[1];
 const originalAvailable=Boolean(originalId&&!state?.documents.some(doc=>doc.id===originalId));
 const requested=selectedDocumentId??localSelection;
 const selection=requested || pending[0]?.id || documents[0]?.id || (originalAvailable?originalId:'') || '';
 const originalSelected=Boolean(admin&&originalAvailable&&selection===originalId);
 const selected=documents.find(doc=>doc.id===selection);
 const shown=admin?(selected?[selected]:[]):documents;
 const currentHistory=admin?(state?.history??[]).filter(entry=>entry.documentId===selection):state?.history??[];
 const selectDocument=(id:string)=>{setLocalSelection(id);onSelectDocument?.(id);setPreviewId('');setError('');setUploadMessage('')};
 useEffect(()=>{
  onReviewReadiness?.(!loading&&state?state.documents.every(doc=>Boolean(doc.supersededAt||doc.removedAt)||doc.status==='accepted'):null);
 },[state,loading,onReviewReadiness]);
 const kindFor=(doc:Doc)=>state?.kinds[doc.kind]?t(state.kinds[doc.kind]):copy('ไม่ระบุประเภทเอกสาร','Document type not recorded');
 const titleFor=(doc:Doc)=>doc.name||(doc.id===originalId?originalDocument?.name:'')||kindFor(doc);
 const statusFor=(doc:Doc)=>statusKeys[doc.status]?t(statusKeys[doc.status]):copy('ไม่มีผลตรวจที่บันทึกไว้','No recorded decision');
 const historyRows=(entries:HistoryEntry[])=>entries.map((entry,index)=><li key={index}>
  {entry.at&&<time dateTime={entry.at}>{formatDate(entry.at,{hour:'2-digit',minute:'2-digit'})} · </time>}
  {t(entry.action==='review'?'ตรวจเอกสาร':entry.action==='resubmit'?'ส่งเอกสารใหม่':entry.action==='remove'?'นำเอกสารออกจากรายการ':'แนบเอกสาร')}
  {entry.status?' · '+t(statusKeys[entry.status]||entry.status):''}{entry.remark||entry.reason?' · '+(entry.remark||entry.reason):''}
 </li>);
 const preview=(id:string,url:string,mime:string|undefined,name:string)=>['application/pdf','image/jpeg','image/png'].includes(mime||'')&&<>
   <button type="button" className="text-button" aria-expanded={previewId===id} onClick={()=>setPreviewId(previewId===id?'':id)}>{previewId===id?copy('ปิดตัวอย่าง','Close preview'):copy('ดูตัวอย่างในหน้านี้','Preview here')}</button>
   {previewId===id&&(mime==='application/pdf'?<iframe className="pending-document-preview" title={name} src={url+'?preview=1'}/>:<PrivateDocumentPreview className="merchant-document" src={url+'?preview=1'} alt={name}/>)}
 </>;

 return <section className="merchant-panel ownership-documents" aria-labelledby={`ownership-documents-${villaId}`}>
  <h2 id={`ownership-documents-${villaId}`}>{translateSystem('เอกสารประกอบการตรวจสอบ')}</h2>
  {admin ? state&&<p role="status">{copy('เอกสารรอตรวจรายฉบับ','Documents awaiting individual review')} <strong>{formatNumber(pending.length)}</strong></p> : <p>{translateSystem('เอกสารที่ใช้งาน')} {state?formatNumber(state.counts?.documents??documents.length):'…'}/10 {translateSystem('ไฟล์')} · {translateSystem('ประวัติฉบับเก่ายังคงอยู่')}</p>}
  <p>{translateSystem('เอกสารส่วนบุคคลเปิดได้เฉพาะเจ้าของบัญชีและผู้ดูแลที่มีสิทธิ์')} {translateSystem('การติดต่อทางโทรศัพท์ไม่ใช่การอนุมัติกรรมสิทธิ์')}</p>
  {busy&&(uploadProgress
    ? <div className="vc-document-upload-progress">
      <progress aria-label={copy('เอกสารที่อัปโหลดแล้ว','Documents uploaded')} max={uploadProgress.total} value={uploadProgress.done}/>
      <p role="status">{uploadProgress.done===uploadProgress.total
        ? copy('กำลังอัปเดตรายการเอกสาร…','Updating the document list…')
        : copy('อัปโหลดแล้ว '+formatNumber(uploadProgress.done)+' จาก '+formatNumber(uploadProgress.total)+' ไฟล์',
          formatNumber(uploadProgress.done)+' of '+formatNumber(uploadProgress.total)+' files uploaded')}</p>
    </div>
    : <progress aria-label={translateSystem('กำลังบันทึกเอกสาร')}/>)}
  {uploadMessage&&<p role="status">{uploadMessage}</p>}
  {loading&&<p role="status">{translateSystem('กำลังโหลดเอกสาร…')}</p>}
  {error&&<div role="alert"><p>{error}</p><button type="button" className="outline-button" disabled={busy||loading} onClick={()=>{setLoading(true);void load().catch(e=>{setError(e instanceof Error?e.message:translateSystem('โหลดเอกสารไม่สำเร็จ'));setLoading(false)})}}>{translateSystem('ลองใหม่')}</button></div>}
  {state&&<>
   {!admin&&<PropertyWriteFieldset><div className="portal-form">
    <label>{translateSystem('ประเภทเอกสาร')}<select disabled={busy||!!replacement} value={kind} onChange={e=>setKind(e.target.value)}>{Object.entries(state.kinds).map(([id,label])=><option key={id} value={id}>{t(label)}</option>)}</select></label>
    <label>{translateSystem('การแนบเอกสาร')}<select disabled={busy} value={replacement} onChange={e=>{setReplacement(e.target.value);const document=state.documents.find(d=>d.id===e.target.value);if(document)setKind(document.kind)}}><option value="">{translateSystem('เพิ่มเอกสารใหม่')}</option>{documents.filter(d=>d.status!=='pending').map(d=><option key={d.id} value={d.id}>{translateSystem('เปลี่ยนเอกสาร')} · {d.name}</option>)}</select></label>
    <p>{replacement?copy('เปลี่ยนเอกสารเดิมครั้งละ 1 ไฟล์','Replace one document at a time'):copy(`เลือกหลายไฟล์พร้อมกันได้ · เพิ่มได้อีก ${Math.max(0,10-(state.counts?.documents??0))} ไฟล์ (รวมเอกสารเดิมไม่เกิน 10 ไฟล์)`,`Select multiple files · ${Math.max(0,10-(state.counts?.documents??0))} slots available (10 documents total, including existing files)` )}</p>
    <label>{translateSystem('แนบเอกสาร PDF, JPG หรือ PNG ไม่เกิน 2 MB')}<input type="file" disabled={busy} multiple={!replacement} accept="application/pdf,image/jpeg,image/png" onChange={e=>{const files=Array.from(e.target.files||[]);e.target.value='';void uploadFiles(files)}}/></label>
   </div></PropertyWriteFieldset>}
   {admin&&(documents.length>0||originalAvailable)&&<label className="review-document-picker">{copy('เลือกเอกสารของที่พักนี้','Select a document for this property')}
     <select disabled={busy} value={selected?.id||(originalSelected?originalId:'')} onChange={event=>selectDocument(event.target.value)}>
      {!selected&&!originalSelected&&<option value="">{copy('เลือกเอกสารที่ยังอยู่ในรายการ','Choose an available document')}</option>}
      {[...pending,...documents.filter(doc=>doc.status!=='pending')].map(doc=><option value={doc.id} key={doc.id}>{titleFor(doc)} · {statusFor(doc)}</option>)}
      {originalAvailable&&<option value={originalId}>{originalDocument?.name} · {copy('เอกสารต้นฉบับในคำขอ','Original application attachment')}</option>}
     </select></label>}
   {admin&&requested&&!selected&&!originalSelected&&<p role="status">{copy('ไม่พบเอกสารที่เลือกในคำขอปัจจุบัน กรุณาเลือกฉบับที่ต้องการตรวจ','The selected document is no longer in this application. Choose an available file.')}</p>}
   {originalSelected&&originalDocument&&originalId&&<article className="pending-review-original-document">
    <h3>{originalDocument.name}</h3><p>{copy('เอกสารต้นฉบับประกอบคำขอที่พัก พิจารณาพร้อมคำขอที่พักทั้งหลัง','This original attachment is reviewed with the whole property application.')}</p>
    {/dummy|demo|sample/i.test(originalDocument.name)&&<p className="form-message" role="note">{translateSystem('DUMMY / เอกสารจำลองสำหรับทดสอบเท่านั้น ไม่ใช่หลักฐานกรรมสิทธิ์จริง')}</p>}
    <div className="button-row"><a href={originalDocument.data+'?preview=1'} target="_blank" rel="noopener noreferrer">{copy('เปิดเอกสารต้นฉบับ','Open original attachment')}</a>
     <a href={originalDocument.data} download={originalDocument.name}>{translateSystem('ดาวน์โหลด')}</a></div>
    {preview(originalId,originalDocument.data,originalDocument.type,originalDocument.name)}
    {onPropertyDecision&&<button type="button" className="outline-button" onClick={onPropertyDecision}>{copy('ไปดูคำขอที่พักทั้งหลัง','View the property decision')}</button>}
   </article>}
   {!documents.length&&!originalAvailable&&<p className="document-empty">{translateSystem('ยังไม่มีเอกสารประกอบ')}</p>}
   <div className="document-card-list">{shown.map(document=>{
    const url=`/api/${admin?'admin/':''}documents/${document.id}`
    return <article key={document.id}>
     <div className="document-file-heading"><div><span className="kicker">{kindFor(document)}</span><h3>{titleFor(document)}</h3></div><span className={`document-status document-status-${document.status}`}>{statusFor(document)}</span></div>
     <dl className="document-file-meta"><div><dt>{translateSystem('ประเภท')}</dt><dd>{({'application/pdf':'PDF','image/jpeg':'JPEG','image/png':'PNG'} as Record<string,string>)[document.mime||'']||translateSystem('ไม่ทราบชนิดไฟล์')}</dd></div><div><dt>{translateSystem('วันที่อัปโหลด')}</dt><dd>{document.uploadedAt?formatDate(document.uploadedAt):translateSystem('ไม่พบวันที่อัปโหลดในข้อมูลเดิม')}</dd></div></dl>
     <div className="button-row"><a className="outline-button" href={url+'?preview=1'} target="_blank" rel="noopener noreferrer">{t(document.mime==='application/pdf'?'ดู PDF':'เปิดเอกสาร')}</a><a className="outline-button" href={url} download={document.name}>{translateSystem('ดาวน์โหลด')}</a></div>
     {admin&&preview(document.id,url,document.mime||(document.id===originalId?originalDocument?.type:undefined),titleFor(document))}
     {document.remark&&<p className="document-review-note"><strong>{translateSystem('ข้อแก้ไข')}: </strong>{document.remark}</p>}
     {!admin&&<PropertyWriteFieldset><button type="button" className="text-button" disabled={busy} onClick={()=>{const reason=window.prompt(translateSystem('ระบุเหตุผลนำเอกสารออกจากรายการปัจจุบัน (ประวัติและไฟล์เดิมจะยังคงอยู่)'));if(reason===null)return;if(!reason.trim()){setError(translateSystem('กรุณาระบุเหตุผลนำเอกสารออก'));return}void perform({action:'remove',documentId:document.id,confirm:true,reason:reason.trim()})}}>{translateSystem('นำเอกสารออกจากรายการ')}</button></PropertyWriteFieldset>}
     {admin&&document.status==='pending'&&<PropertyWriteFieldset>
      <label>{copy('เหตุผลสำหรับเอกสารฉบับนี้','Reason for this document')}<textarea maxLength={2000} disabled={busy} value={remark[document.id]||''} onChange={e=>setRemark({...remark,[document.id]:e.target.value})}/></label>
      <small>{copy('ระบุเหตุผลเมื่อขอแก้ไขหรือปฏิเสธ เพื่อให้ผู้ประกอบการทราบว่าต้องทำอะไรต่อ','Give a reason when requesting changes or rejecting the document so the operator can act.')}</small>
      <div className="button-row">{[['accepted',copy('อนุมัติเอกสารฉบับนี้','Approve this document')],['changes',copy('ขอแก้ไขเอกสารฉบับนี้','Request changes to this document')],['rejected',copy('ปฏิเสธเอกสารฉบับนี้','Reject this document')]].map(([status,label])=>
       <button type="button" key={status} className={status==='rejected'?'danger-button':status==='accepted'?'primary-button':'outline-button'} disabled={busy||(status!=='accepted'&&!remark[document.id]?.trim())} onClick={()=>void perform({action:'review',documentId:document.id,status,remark:remark[document.id]?.trim()||''})}>{label}</button>)}</div>
     </PropertyWriteFieldset>}
     {admin&&document.status!=='pending'&&pending.length>0&&<button type="button" className="outline-button" onClick={()=>selectDocument(pending[0].id)}>{copy('ตรวจเอกสารถัดไป','Review the next pending document')}</button>}
    </article>
   })}</div>
   {(!admin||selected)&&<details key={admin?selection:'all'} className="document-history"><summary>{admin?copy('ประวัติเอกสารฉบับนี้','History of this document'):translateSystem('ประวัติตรวจเอกสาร')} ({formatNumber(currentHistory.length)})</summary>
    {currentHistory.length?<ul>{historyRows(currentHistory)}</ul>:<p>{copy('ยังไม่มีรายการประวัติ','No history recorded.')}</p>}</details>}
   {admin&&state.history.some(entry=>entry.documentId!==selection)&&<details className="document-history"><summary>{copy('ประวัติเอกสารอื่นและฉบับก่อนหน้า','Other documents and earlier versions')}</summary>
     <ul>{state.history.filter(entry=>entry.documentId!==selection).map((entry,index)=><li key={index}>{state.documents.find(doc=>doc.id===entry.documentId)?.name||t(state.kinds[entry.kind||'']||entry.kind||'เอกสารแนบ')} · {entry.status?t(statusKeys[entry.status]||entry.status):t(entry.action==='remove'?'นำเอกสารออกจากรายการ':entry.action==='resubmit'?'ส่งเอกสารใหม่':'แนบเอกสาร')}{entry.at?' · '+formatDate(entry.at):''}{entry.remark||entry.reason?' · '+(entry.remark||entry.reason):''}</li>)}</ul></details>}
  </>}
 </section>
}
