import {useId} from "react";
import Icon from "./Icon";
import {useUiLanguage} from "./uiLanguage";
export default function VillaPagination({items,selectedId,onSelect,disabled=false,label,compact=false}:{items:{id:string;name:string}[];selectedId:string;onSelect:(id:string)=>void;disabled?:boolean;label:string;compact?:boolean}){
 const {locale}=useUiLanguage(),en=locale==="en";
 const positionId=useId();
 if(!items.length)return null;
 const index=Math.max(0,items.findIndex(item=>item.id===selectedId));
 return <nav className={compact?"villa-pagination villa-pagination-compact":"villa-pagination"} aria-label={label}>
  <button type="button" className="outline-button" disabled={disabled||index===0} aria-label={compact?(en?"Previous property":"ที่พักก่อนหน้า"):undefined} onClick={()=>onSelect(items[index-1].id)}>
   {compact?<Icon name="chevron-left" size={18}/>:en?"Previous":"ก่อนหน้า"}
  </button>
  <label><span className={compact?"pending-queue-sr":undefined}>{en?"Select Villa":"เลือก Villa"}</span><select value={items[index].id} disabled={disabled} aria-describedby={compact?positionId:undefined} onChange={event=>onSelect(event.target.value)}>{items.map((item,i)=><option key={item.id} value={item.id}>{i+1}. {item.name}</option>)}</select></label>
  <span id={positionId} className={compact?"pending-queue-sr":undefined} role="status">{en?`Villa ${index+1} of ${items.length}`:`Villa ${index+1} จาก ${items.length}`}</span>
  <button type="button" className="outline-button" disabled={disabled||index===items.length-1} aria-label={compact?(en?"Next property":"ที่พักถัดไป"):undefined} onClick={()=>onSelect(items[index+1].id)}>
   {compact?<Icon name="chevron-right" size={18}/>:en?"Next":"ถัดไป"}
  </button>
 </nav>;
}
