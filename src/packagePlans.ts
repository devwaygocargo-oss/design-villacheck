import { useEffect, useState } from "react";
import { api } from "./api";
export type PackagePlan = {
 phase1DisplayOnly?:boolean; activationBlocked?:boolean;
 regularAmount?: number; discountAmount?: number|null; netAmount?: number|null; pricingPending?:boolean; promotion?: {code:string;percent:number;revision:number}|null;
 id: string; name: string; slug: string; amount: number; capacity: number; description: string;
 currency: string; billingCycle: string; trialMonths: number; features: string[];
 maximumVerificationLevel: string; showPremiumBanner: boolean; isActive: boolean; sort_order: number;
};
export const packageIntentKey = "villacheck-package-intent";
export const billingLabel = (cycle: string) => ({MONTHLY:"เดือน",QUARTERLY:"3 เดือน",YEARLY:"ปี"})[cycle] || "รอบ";
export function usePackages(admin=false) {
 const [plans,setPlans]=useState<PackagePlan[]>([]);
 const [error,setError]=useState("");
 useEffect(()=>{ let active=true; const refresh=()=>void api<{packages:PackagePlan[]}>(admin?"/admin/packages":"/packages").then(v=>{if(active){setPlans(v.packages);setError("");}}).catch(e=>{if(active)setError(e.message);}); refresh(); const timer=window.setInterval(refresh,10000);return()=>{active=false;clearInterval(timer);};},[admin]);
 return {plans,error};
}
