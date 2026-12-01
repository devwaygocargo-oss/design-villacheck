// Only aggregate public tasks. Never put a QR, account, phone, search term, result value or email in analytics.
const routes:Record<string,string>={home:"/",directory:"/search",detail:"/villa",verify:"/villa",scan:"/scan","user-precheck":"/check"};
type Signal="search"|"open_property"|"start_precheck"|"view_result";
type MetricEvent={url:string;type:"event"|"pageview"|"vital"};
type VercelClient=Window & {
 va?:(...args:unknown[])=>void; vaq?:unknown[][];
 si?:(...args:unknown[])=>void; siq?:unknown[][];
};
const enabled=process.env.NEXT_PUBLIC_VILLACHECK_METRICS==="1";
let activeRoute="";
function routeFor(input:string){
 const u=new URL(input,window.location.origin);
 if(u.origin!==window.location.origin)return "";
 const page=new URLSearchParams(u.hash.slice(1)).get("page");
 if(page && (u.pathname==="/"||u.pathname==="/dashboard"&&page==="user-precheck"))return Object.prototype.hasOwnProperty.call(routes,page)?routes[page]:"";
 if(u.pathname.startsWith("/villa/"))return "/villa";
 return !page && ["/","/search"].includes(u.pathname)?u.pathname:"";
}
function scrub(e:MetricEvent){
 try{
  const route=routeFor(e.url);
  if(!activeRoute||!route||!routeFor(window.location.href)||!["event","pageview","vital"].includes(e.type))return null;
  return {type:e.type,url:new URL(route,window.location.origin).href,route,path:route,referrer:""};
 }catch{return null;}
}
function start(client:VercelClient){
 for(const [key,queue,src] of [["va","vaq","/_vercel/insights/script.js"],["si","siq","/_vercel/speed-insights/script.js"]] as const){
  if(document.querySelector('script[data-villacheck-metrics="'+key+'"]'))continue;
  client[key]??=(...args:unknown[])=>{(client[queue]??=[]).push(args);};
  client[key]?.("beforeSend",scrub);
  const script=document.createElement("script");
  script.src=src;script.defer=true;script.referrerPolicy="no-referrer";script.dataset.villacheckMetrics=key;
  if(key==="va")script.dataset.disableAutoTrack="1";
  document.head.appendChild(script);
 }
}
export function markPublicScreen(page:string){
 if(!enabled)return;
 const route=Object.prototype.hasOwnProperty.call(routes,page)?routes[page]:"";
 if(!route){activeRoute="";return;}
 const client=window as VercelClient;
 start(client);activeRoute=route;
 client.va?.("pageview",{route,path:route});
 if(page==="directory")markPublicAction("search");
 if(page==="detail"||page==="verify")markPublicAction("open_property");
 if(page==="user-precheck")markPublicAction("start_precheck");
}
export function markPublicAction(name:Signal){
 if(enabled&&activeRoute)(window as VercelClient).va?.("event",{name});
}
