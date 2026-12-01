import {useEffect,useId,useLayoutEffect,useRef,useState} from 'react';
import {api,ApiError,currentAccount} from './api';
import {useLocale} from './locale';
import {registryText,type RegistryCopyKey} from './registryPrecheckCopy';
import './registry-precheck.css';

type Bank={bankName:string;accountName:string;accountNumber:string;source?:string|null;revision?:number|string|null};
type Evidence={villaId:string;propertyName:string;bank:Bank;verification:{status:string;lastVerifiedAt:string|null};revision:number;record:{
 status:string;evidenceType:string;evidenceName:string;evidenceUrl:string;uploadedAt:string;reviewedAt:string|null;reason:string;
}|null};
type Action='upload'|'accept'|'revoke';
type Props={villaId:string;onSaved?:()=>void};
const path='/admin/registry-bank-verification';
const checkLabels=[['accountNumberMatched','numberCheck'],['accountHolderMatched','holderCheck'],['bankMatched','bankCheck']] as const;
const emptyChecks={accountNumberMatched:false,accountHolderMatched:false,bankMatched:false};
const validStatuses=new Set(['VERIFIED','PENDING_VERIFICATION','REGISTERED_NOT_INDEPENDENTLY_VERIFIED','NO_REGISTERED_INFORMATION','SUSPENDED_UNAVAILABLE']);

async function readEvidence(villaId:string,signal:AbortSignal) {
 const latest=await api<Evidence>(path+'?villaId='+encodeURIComponent(villaId),undefined,{signal});
 if(latest.villaId!==villaId)throw new Error('Mismatched evidence response');
 return latest;
}
const complete=(bank:Bank)=>Boolean(bank.bankName?.trim()&&bank.accountName?.trim()&&/^\d{6,30}$/.test(bank.accountNumber||''));
const sameAccount=(a:Bank,b:Bank)=>a.source===b.source&&a.revision===b.revision&&a.bankName===b.bankName&&a.accountName===b.accountName&&a.accountNumber===b.accountNumber;
function staleRecord(data:Evidence) {
 const status=data.record?.status;
 return (status==='pending'&&(data.verification.status!=='PENDING_VERIFICATION'||!complete(data.bank)))||
   (status==='accepted'&&(data.verification.status!=='VERIFIED'||!complete(data.bank)));
}
function errorKey(error:unknown,fallback:RegistryCopyKey):RegistryCopyKey {
 if(!(error instanceof ApiError))return fallback;
 switch(error.status){
  case 401:return 'adminSession';
  case 403:return 'adminForbidden';
  case 404:return 'adminMissing';
  case 413:case 415:return 'adminFileInvalid';
  case 429:return 'adminRateLimited';
  default:return fallback;
 }
}
function conflictMessage(submitted:Evidence,latest:Evidence,action:Action,error:ApiError):RegistryCopyKey {
 if(!complete(latest.bank))return 'adminNoAccount';
 if(staleRecord(latest))return 'adminEvidenceStale';
 if(!sameAccount(submitted.bank,latest.bank))return 'adminAccountChanged';
 if(latest.revision!==submitted.revision||latest.record?.evidenceUrl!==submitted.record?.evidenceUrl)return 'adminRevisionChanged';
 if(error.message.includes('หลักฐานไม่ตรงกับฉบับที่อัปโหลด'))return 'adminEvidenceStale';
 // Generic localized 409s do not distinguish document access from a changed revision.
 // Compare the fresh server view before asking the reviewer to open this same file.
 if(action==='accept'&&latest.record?.status==='pending'&&latest.verification.status==='PENDING_VERIFICATION')return 'adminOpenFirst';
 return 'adminRevisionChanged';
}

export default function RegistryBankVerification(props:Props) {
 return <BankEvidenceForm key={props.villaId} {...props}/>;
}

function BankEvidenceForm({villaId,onSaved}:Props) {
 const {locale}=useLocale(),titleId=useId(),t=(key:RegistryCopyKey)=>registryText(locale,key);
 const [data,setData]=useState<Evidence|null>(null),[error,setError]=useState<RegistryCopyKey|null>(null);
 const [loading,setLoading]=useState(true),[busy,setBusy]=useState(false),[refresh,setRefresh]=useState(0);
 const [checks,setChecks]=useState(emptyChecks),[reason,setReason]=useState(''),[kind,setKind]=useState('BANK_STATEMENT');
 const [saved,setSaved]=useState<RegistryCopyKey|null>(null);
 const operation=useRef<AbortController|null>(null),reader=useRef<FileReader|null>(null);

 useLayoutEffect(()=>()=>{operation.current?.abort();if(reader.current&&reader.current.readyState===FileReader.LOADING)reader.current.abort();},[]);
 function apply(latest:Evidence) {setData(latest);setChecks(emptyChecks);setReason('');}
 useEffect(()=>{
  const request=new AbortController();
  setLoading(true);setError(null);setSaved(null);setData(null);setChecks(emptyChecks);setReason('');
  void readEvidence(villaId,request.signal).then(latest=>{if(!request.signal.aborted)setData(latest);})
    .catch(failure=>{if(!request.signal.aborted)setError(errorKey(failure,'adminLoadFailed'));})
    .finally(()=>{if(!request.signal.aborted)setLoading(false);});
  return ()=>request.abort();
 },[villaId,refresh]);

 const completeBank=Boolean(data&&complete(data.bank));
 const stale=Boolean(data&&staleRecord(data));
 const pending=completeBank&&!stale&&data?.record?.status==='pending'&&data.verification.status==='PENDING_VERIFICATION';
 const revocable=pending||(completeBank&&!stale&&data?.record?.status==='accepted'&&data.verification.status==='VERIFIED');
 const reasonValid=Boolean(reason.trim()&&reason.length<=1000&&Array.from(reason).every(char=>char.charCodeAt(0)>=32));
 const allChecked=Object.values(checks).every(Boolean);
 const reload=()=>{setLoading(true);setRefresh(value=>value+1);};

 async function act(action:Action,file?:File) {
  if(!data||loading||operation.current)return;
  setError(null);setSaved(null);
  if(!completeBank){setError('adminNoAccount');return;}
  if(action==='upload'&&(!file||!['application/pdf','image/jpeg','image/png'].includes(file.type)||file.size<12||file.size>2*1024*1024)){setError('adminFileInvalid');return;}
  if(action==='accept'&&(!pending||!allChecked)){setError(stale?'adminEvidenceStale':'adminAllChecks');return;}
  if(action==='revoke'&&(!revocable||!reasonValid)){setError(stale?'adminEvidenceStale':'adminReasonRequired');return;}
  if(action!=='upload'&&!window.confirm(t(action==='accept'?'confirm':'revoke')+(action==='revoke'?'?':'')))return;
  const request=new AbortController(),{signal}=request;
  operation.current=request;setBusy(true);
  let submitted=false;
  try {
   let payload:object;
   if(action==='upload'&&file){
    const input=new FileReader();reader.current=input;
    const contents=await new Promise<string>((resolve,reject)=>{
     input.onload=()=>typeof input.result==='string'?resolve(input.result):reject();
     input.onerror=input.onabort=()=>reject();
     input.readAsDataURL(file);
    }).catch(()=>null);
    if(signal.aborted)return;
    if(!contents){setError('adminFileReadFailed');return;}
    payload={action,evidenceType:kind,file:{name:file.name,type:file.type,data:contents}};
   }else payload=action==='accept'?{action,...checks}:{action,reason:reason.trim()};
   await currentAccount();
   if(signal.aborted)return;
   if(action==='upload'){
    const latest=await readEvidence(villaId,signal);
    if(signal.aborted)return;
    const changed=!complete(latest.bank)?'adminNoAccount':!sameAccount(data.bank,latest.bank)?'adminAccountChanged':
      latest.revision!==data.revision||latest.record?.evidenceUrl!==data.record?.evidenceUrl?'adminRevisionChanged':null;
    if(changed){apply(latest);setError(changed);return;}
   }
   submitted=true;
   const result=await api<Evidence>(path,{villaId,revision:data.revision,...payload},{signal});
   if(signal.aborted)return;
   if(result.villaId!==villaId){setData(null);setError('adminSaveFailed');return;}
   apply(result);setSaved(action==='upload'?'adminUploaded':action==='revoke'?'adminRevoked':'saved');
   try { await onSaved?.(); } catch {if(!signal.aborted)setError('adminPublicRefreshFailed');}
  }catch(failure){
   if(signal.aborted)return;
   if(submitted&&failure instanceof ApiError&&(failure.status===409||(action==='upload'&&failure.status===400))){
    try {
     const latest=await readEvidence(villaId,signal);
     if(signal.aborted)return;
     apply(latest);
     setError(failure.status===400&&complete(latest.bank)&&sameAccount(data.bank,latest.bank)&&latest.revision===data.revision
       ?'adminFileInvalid':conflictMessage(data,latest,action,failure));
    }catch(reloadFailure){
     if(signal.aborted)return;
     setData(null);setError(errorKey(reloadFailure,'adminLoadFailed'));
    }
   }else{
    const status=failure instanceof ApiError?failure.status:0;
    if([401,403,404,409].includes(status))setData(null);
    const fallback=status===409?'adminSession':status===400&&action==='upload'?'adminFileInvalid':
      status===400&&action==='accept'?'adminAllChecks':status===400&&action==='revoke'?'adminReasonRequired':'adminSaveFailed';
    setError(errorKey(failure,fallback));
   }
  }finally{
   if(!signal.aborted){reader.current=null;operation.current=null;setBusy(false);}
  }
 }

 const status=data?.verification.status??'';
 const checkedAt=data?.verification.lastVerifiedAt;
 return <section className="merchant-panel registry-bank-admin" aria-labelledby={titleId}>
  <h2 id={titleId}>{t('adminTitle')}</h2><p>{t('adminIntro')}</p>
  {loading&&<p role="status">{t('loading')}</p>}
  {error&&<div className="registry-feedback" role="alert"><p>{t(error)}</p>
    {error!=='adminOpenFirst'&&error!=='adminPublicRefreshFailed'&&<button className="outline-button" type="button" disabled={busy||loading} onClick={reload}>{t('adminReload')}</button>}</div>}
  {saved&&<p role="status">{t(saved)}</p>}
  {data&&!loading&&<>
   <p className={'registry-verification-status status-'+(validStatuses.has(status)?status:'unknown')}>{t(validStatuses.has(status)?status as RegistryCopyKey:'adminStatusUnknown')}</p>
   <dl className="registry-admin-bank">{[['bank',data.bank.bankName],['holder',data.bank.accountName],['number',data.bank.accountNumber]].map(([key,value])=><div key={key}><dt>{t(key as RegistryCopyKey)}</dt><dd>{value||t('none')}</dd></div>)}</dl>
   {stale&&error!=='adminEvidenceStale'&&<p className="registry-feedback" role="note">{t('adminEvidenceStale')}</p>}
   {data.record&&<div className="registry-bank-evidence">
    <p>{data.record.evidenceName}</p><a className="outline-button" href={data.record.evidenceUrl} target="_blank" rel="noopener noreferrer">{t(stale||data.record.status==='revoked'?'adminStoredEvidence':'openEvidence')} ↗</a>
    {checkedAt&&Number.isFinite(Date.parse(checkedAt))&&<p>{t('lastVerified')} · <time dateTime={checkedAt}>{new Date(checkedAt).toLocaleString(locale==='en'?'en-GB':'th-TH',{timeZone:'Asia/Bangkok'})}</time></p>}
    {data.record.reason&&<p>{data.record.reason}</p>}
   </div>}
   {completeBank?<div className="registry-evidence-upload">
    <label>{t('evidenceType')}<select value={kind} disabled={busy} onChange={event=>setKind(event.target.value)}><option value="BANK_STATEMENT">{t('BANK_STATEMENT')}</option><option value="BANK_CONFIRMATION">{t('BANK_CONFIRMATION')}</option></select></label>
    <label>{t('upload')}<input disabled={busy} type="file" accept="application/pdf,image/jpeg,image/png" onChange={event=>{const file=event.target.files?.[0];event.target.value='';if(file)void act('upload',file);}}/></label>
   </div>:error!=='adminNoAccount'&&<div className="registry-feedback" role="note"><p>{t('adminNoAccount')}</p>
     {!error&&<button className="outline-button" type="button" disabled={busy||loading} onClick={reload}>{t('adminReload')}</button>}</div>}
   {pending&&<form className="registry-evidence-review" onSubmit={event=>{event.preventDefault();void act('accept');}}>
    <fieldset disabled={busy}><legend>{t('adminOpenHint')}</legend>
     {checkLabels.map(([key,label])=><label key={key}><input type="checkbox" checked={checks[key]} onChange={event=>setChecks(previous=>({...previous,[key]:event.target.checked}))}/>{t(label)}</label>)}
     <button type="submit" className="primary-button" disabled={!allChecked}>{t('accept')}</button>
    </fieldset>
   </form>}
   {revocable&&<form className="registry-evidence-revoke" onSubmit={event=>{event.preventDefault();void act('revoke');}}>
    <label>{t('reason')}<textarea disabled={busy} required maxLength={1000} value={reason} aria-describedby={titleId+'-reason-help'} onChange={event=>setReason(event.target.value)}/></label>
    <small id={titleId+'-reason-help'}>{t('adminReasonRequired')}</small>
    <button type="submit" className="outline-button" disabled={busy||!reasonValid}>{t('revoke')}</button>
   </form>}
   <p className="registry-disclaimer">{t('disclaimer')}</p>
  </>}
 </section>;
}
