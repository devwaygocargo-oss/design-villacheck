import {useEffect, useRef, useState, type ReactNode} from "react";
import {ApiError, currentAccount} from "./api";
import PortalShell from "./PortalShell";
import RouteFeedback from "./RouteFeedback";
import type {Page} from "./prototype";
import {useUiLanguage} from "./uiLanguage";

const restrictedReads: Partial<Record<Page,string>> = {
  "admin-payments":"payments.review", "admin-receiving-bank":"bank.manage",
  "admin-subscriptions":"subscriptions.configure", "admin-settings":"system.configure",
};

export default function AdminAccess({page, go, children}: {page:Page; go: (page: Page) => void; children: ReactNode}) {
  const [state, setState] = useState<"checking" | "allowed" | "error">("checking");
  const [permissions,setPermissions]=useState<string[]>([]);
  const en=useUiLanguage().locale==="en";
  const [attempt, setAttempt] = useState(0);
  const navigate = useRef(go);
  useEffect(() => {navigate.current = go;}, [go]);
  useEffect(() => {
    let active = true, revision = 0;
    const check = async () => {
      const request = ++revision;
      setState("checking");
      try {
        const account = await currentAccount();
        if (!active || request !== revision) return;
        if (account.role === "admin") {setPermissions(account.businessPermissions ?? []); setState("allowed");}
        else navigate.current("admin-login");
      } catch (error) {
        if (!active || request !== revision) return;
        if (error instanceof ApiError && (error.status === 401 || error.status === 403)) navigate.current("admin-login");
        else setState("error");
      }
    };
    void check();
    window.addEventListener("auth-session-changed", check);
    return () => {active = false; window.removeEventListener("auth-session-changed", check);};
  }, [attempt]);
  if (state === "allowed") {
    const required=restrictedReads[page];
    if (required && !permissions.includes(required)) return <PortalShell role="Admin" page={page} go={go}>
      <section className="ops-owner-panel"><h1>{en?"Access required":"พื้นที่นี้ต้องใช้สิทธิ์เพิ่มเติม"}</h1>
        <p>{en?"Open the staff overview to continue with the tasks available to your account.":"กลับไปภาพรวมทีมงานเพื่อทำงานที่บัญชีของคุณได้รับสิทธิ์"}</p>
        <button className="outline-button" type="button" onClick={()=>go("admin-dashboard")}>{en?"Staff overview":"กลับภาพรวมทีมงาน"}</button></section>
    </PortalShell>;
    return <>{children}</>;
  }
  return state === "error"
    ? <RouteFeedback initial variant="private" state="error" onRetry={() => setAttempt(value => value + 1)}/>
    : <RouteFeedback initial variant="private"/>;
}
