import {createContext, useCallback, useContext, useEffect, useState, type ReactNode} from "react";
import {api} from "./api";
import {uiText} from "./uiLanguage";

type ReleaseConfig = {businessFeaturesEnabled?: boolean; unifiedAuthEnabled?: boolean; internalAdminSetup?: boolean; publicUserAccessEnabled?: boolean; releaseMode?: string; ownerEvidence?:{merchant:{read:boolean;write:boolean};staff:{read:boolean;write:boolean}}};
type ReleaseState = {config: ReleaseConfig | null; failed: boolean; retry: () => void};
const Readiness = createContext<ReleaseState>({config: null, failed: false, retry: () => {}});

export function BusinessReadinessProvider({children}: {children: ReactNode}) {
  const [config, setConfig] = useState<ReleaseConfig | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const retry = useCallback(() => {setFailed(false); setAttempt(value => value + 1);}, []);
  useEffect(() => {
    let active = true;
    const request = new AbortController();
    const timeout = window.setTimeout(() => request.abort(), 15000);
    void api<ReleaseConfig>("/config", undefined, {signal:request.signal}).then(value => {
      if (!active) return;
      if (!value || typeof value !== "object" || Array.isArray(value)) {setFailed(true); return;}
      setConfig(value);
    }).catch(() => {if (active) setFailed(true);}).finally(() => window.clearTimeout(timeout));
    return () => {active = false; window.clearTimeout(timeout); request.abort();};
  }, [attempt]);
  return <Readiness.Provider value={{config, failed, retry}}>{children}</Readiness.Provider>;
}

export function useReleaseConfiguration() {return useContext(Readiness);}

export function BusinessReadinessNotice() {
  const {config} = useReleaseConfiguration();
  return config?.businessFeaturesEnabled === false ? <p className="merchant-demo" role="status">{uiText("รอการตั้งค่าที่จำเป็น เปิดให้อ่านข้อมูลก่อน ยังไม่เปิดการบันทึกหรือทำรายการ")}</p> : null;
}

export function BusinessWriteFieldset({children}: {children: ReactNode}) {
  const {config} = useReleaseConfiguration();
  if (config && config.businessFeaturesEnabled !== false) return <>{children}</>;
  return <fieldset disabled className="business-write-fieldset" style={{border:0, margin:0, padding:0, minWidth:0}}
    aria-label={config ? uiText("การบันทึกยังไม่เปิดใช้งาน") : uiText("กำลังตรวจสอบความพร้อม")}>
    {config && <p role="status">{uiText("รอการตั้งค่าที่จำเป็น ยังไม่เปิดการบันทึกหรือทำรายการ")}</p>}{children}
  </fieldset>;
}
