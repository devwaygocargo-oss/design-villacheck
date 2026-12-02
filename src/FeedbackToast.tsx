import {createContext,useCallback,useContext,useEffect,useState,type ReactNode} from "react";
import Icon from "./Icon";

const ToastContext=createContext<(message:string)=>void>(()=>{});
const toastDuration=4000;

export function useSuccessToast() {
  return useContext(ToastContext);
}

export function FeedbackToastProvider({children}:{children:ReactNode}) {
  const [message,setMessage]=useState("");
  const notify=useCallback((text:string)=>setMessage(text),[]);

  useEffect(()=>{
    if(!message)return;
    const timer=window.setTimeout(()=>setMessage(""),toastDuration);
    return ()=>window.clearTimeout(timer);
  },[message]);

  return <ToastContext.Provider value={notify}>
    {children}
    <div className="vc-toast-region" role="status" aria-atomic="true">
      {message&&<div className="vc-toast" key={message}><Icon name="check" size={18}/><span>{message}</span></div>}
    </div>
  </ToastContext.Provider>;
}
