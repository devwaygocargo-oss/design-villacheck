import {useEffect, useState} from "react";
import {api} from "./api";
import {onPublicVillaRefresh} from "./publicVillaRefresh";
import {publishedProvinces} from "./publishedProvinces";

type ProvinceRow = {province: string; qrStatus: string; isDemo?: boolean};

export default function usePublishedProvinces(completeSample?: readonly ProvinceRow[]) {
  const [rows, setRows] = useState<ProvinceRow[]>([]);
  useEffect(() => {
    if (completeSample !== undefined) return;
    let active = true;
    let sequence = 0;
    const load = () => {
      const request = ++sequence;
      void api<{villas: ProvinceRow[]}>("/public/villas?view=selector").then(data => {
        if (active && request === sequence) setRows(data.villas);
      }).catch(() => {if (active && request === sequence) setRows([]);});
    };
    load();
    const unsubscribe = onPublicVillaRefresh(load);
    return () => {active = false; unsubscribe();};
  }, [completeSample]);
  return publishedProvinces((completeSample ?? rows).filter(villa => !villa.isDemo));
}
