// Mixed operational dashboards may include financial records even when no payment route is called.
const privateFields=new Set([
 'bank','bankname','bankaccount','bankaccountname','bankaccountnumber','accountname','accountnumber',
 'maskedbankaccount','receivingbank','paymentbankqrimage','paymentinstructions','proof','proofid','slip','amountsatang',
 'totalsatang','vatsatang','netsatang','amount','revenue','payments','paymentstatus','paymentpending','financeapprovalreference',
]);
const fieldKey=name=>name.toLowerCase().replaceAll('_','');
const financeEvent=value=>typeof value==='string' && /(?:payment|invoice|bank[_\-.]|finance|settlement|slip|company_decision)/i.test(value);
export function forDocumentStaff(value){
 if(Array.isArray(value))return value.filter(entry=>!entry||typeof entry!=='object'||(
  !financeEvent(entry.action)&&entry.kind!=='PAYMENT'&&entry.resourceType!=='BANK_IDENTITY'&&
  !(entry.field&&privateFields.has(fieldKey(String(entry.field))))
 )).map(forDocumentStaff);
 if(value===null||typeof value!=='object')return value;
 const result=Object.create(null);
 for(const [key,entry] of Object.entries(value)){
  if(privateFields.has(fieldKey(key)))continue;
  if(['orders','invoices','transactions'].includes(key)){result[key]=[];continue;}
  if(['financialActionsEnabled','paymentConfigured'].includes(key)){result[key]=false;continue;}
  result[key]=forDocumentStaff(entry);
 }
 return result;
}

export function staffCmsView(value){
 const result=structuredClone(value);
 for(const release of [result.draft,result.published]){
  if(release?.content?.site){
   release.content.site.paymentQrImage='';
   release.content.site.paymentInstructions='';
  }
 }
 return result;
}

export async function isReviewDocument(db,file){
 if(/^registry-bank-proof:|^receiving-bank-qr:/.test(file.name))return false;
 if(await db.prepare('SELECT id FROM invoices WHERE proof_id=? LIMIT 1').get(file.id))return false;
 if(await db.prepare('SELECT id FROM villas WHERE owner_id=? AND document_id=? LIMIT 1').get(file.owner_id,file.id))return true;
 const marker=await db.prepare('SELECT value FROM system_settings WHERE key=?').get('private_document:'+file.id);
 if(marker){
  const info=JSON.parse(marker.value);
  if(info.ownerId===file.owner_id && ['ownership','title_deed','house_registration','rental_agreement'].includes(info.kind))return true;
 }
 const records=await db.prepare("SELECT s.value FROM villas v JOIN system_settings s ON s.key='owner_verification:'||v.id WHERE v.owner_id=?").all(file.owner_id);
 return records.some(row=>{
  const evidence=JSON.parse(row.value);
  return [evidence.files?.face,evidence.files?.house,...(evidence.fileHistory||[])].some(item=>item?.id===file.id);
 });
}
