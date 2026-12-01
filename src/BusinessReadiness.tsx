import {uiText} from "./uiLanguage";
import {createContext,useContext,useEffect,useState} from "react";
import {api} from "./api";
const Readiness=createContext<boolean|null>(null);
export function BusinessReadinessProvider({children}:{children:React.ReactNode}) {
 const [enabled,setEnabled]=useState<boolean|null>(null);
 useEffect(()=>{let active=true;void api<{businessFeaturesEnabled?:boolean}>("/config").then(c=>{if(active)setEnabled(c.businessFeaturesEnabled!==false)}).catch(()=>{if(active)setEnabled(false)});return()=>{active=false}},[]);
 return <Readiness.Provider value={enabled}>{children}</Readiness.Provider>;
}
export function BusinessReadinessNotice(){const enabled=useContext(Readiness);return enabled===false?<p className="merchant-demo" role="status">{uiText("รอการตั้งค่าที่จำเป็น เปิดให้อ่านข้อมูลก่อน ยังไม่เปิดการบันทึกหรือทำรายการ")}</p>:null;}
export function BusinessWriteFieldset({children}:{children:React.ReactNode}) {const enabled=useContext(Readiness);return enabled===true?<>{children}</>:<fieldset disabled className="business-write-fieldset" style={{border:0,margin:0,padding:0,minWidth:0}} aria-label={enabled===null?uiText("กำลังตรวจสอบความพร้อม"):uiText("การบันทึกยังไม่เปิดใช้งาน")}>{enabled===false&&<p role="status">{uiText("รอการตั้งค่าที่จำเป็น ยังไม่เปิดการบันทึกหรือทำรายการ")}</p>}{children}</fieldset>}
