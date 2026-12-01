"use client";
import {useEffect,useState} from "react";
import {api} from "./api";
import {useUiLanguage} from "./uiLanguage";
export type WorkspaceEntry={id:"user"|"merchant"|"admin"|"owner";href:string};
const labels={th:{user:"บัญชีผู้ใช้",merchant:"จัดการที่พัก",admin:"ทีมงาน",owner:"เจ้าของกิจการ"},en:{user:"My account",merchant:"My properties",admin:"Staff",owner:"Company owner"}};
export async function availableWorkspaces() {
 const {workspaces}=await api<{workspaces:WorkspaceEntry[]}>("/phase2/workspaces");
 if(workspaces.some(w=>w.id==="owner"))return workspaces;
 const capability=await api<{canBindOwner?:boolean}>("/phase2/catalog").catch(()=>null);
 return capability?.canBindOwner===true?[...workspaces,{id:"owner" as const,href:"/owner?context=admin"}]:workspaces;
}
export default function WorkspaceNavigation(){
 const [items,setItems]=useState<WorkspaceEntry[]>([]);
 const {locale}=useUiLanguage();
 useEffect(()=>{
  let active=true,revision=0;
  const refresh=async()=>{
   const request=++revision;
   setItems([]);
   try{
    const entries=await availableWorkspaces();
    if(active&&request===revision)setItems(entries);
   }catch{if(active&&request===revision)setItems([]);}
  };
  const reload=()=>{void refresh();};
  reload();
  window.addEventListener("auth-session-changed",reload);
  window.addEventListener("focus",reload);
  return()=>{active=false;revision++;window.removeEventListener("auth-session-changed",reload);window.removeEventListener("focus",reload);};
 },[]);
 if(!items.length)return null;
 return <nav className="workspace-switcher" aria-label={locale==="en"?"Switch workspace":"เปลี่ยนพื้นที่ทำงาน"}><strong>{locale==="en"?"Workspaces":"พื้นที่ทำงาน"}</strong>{items.map(w=><a key={w.id} data-workspace={w.id} href={w.id==="owner"?"/owner?context=admin":w.href}>{labels[locale][w.id]}</a>)}</nav>;
}
