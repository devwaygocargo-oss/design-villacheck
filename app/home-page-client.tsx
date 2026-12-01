"use client";

import dynamic from "next/dynamic";
import {usePathname} from "next/navigation";
import {useSyncExternalStore} from "react";
import RouteFeedback,{routeFeedbackVariant} from "../src/RouteFeedback";

function subscribeLocation(notify:()=>void) {
  window.addEventListener("hashchange",notify);
  window.addEventListener("popstate",notify);
  window.addEventListener("app-navigation",notify);
  return ()=>{
    window.removeEventListener("hashchange",notify);
    window.removeEventListener("popstate",notify);
    window.removeEventListener("app-navigation",notify);
  };
}
const currentHash=()=>window.location.hash;
const serverHash=()=>"";

function InitialFeedback({error,retry}:{error?:Error|null;retry?:()=>void}) {
  const pathname=usePathname();
  const hash=useSyncExternalStore(subscribeLocation,currentHash,serverHash);
  const variant=routeFeedbackVariant(pathname,hash);
  return error
    ? <RouteFeedback initial variant={variant} state="error" onRetry={retry??(()=>window.location.reload())}/>
    : <RouteFeedback initial variant={variant}/>;
}

const VillaCheck = dynamic(()=>import("../src/App"), {ssr:false,loading:InitialFeedback});

export default function HomePageClient() {
  return <VillaCheck/>;
}
