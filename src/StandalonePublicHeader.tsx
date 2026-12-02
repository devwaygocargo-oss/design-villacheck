"use client";

import {useEffect, useState} from "react";
import {currentAccount} from "./api";
import {BusinessReadinessProvider, useReleaseConfiguration} from "./BusinessReadiness";
import {CmsProvider} from "./cms";
import type {Account} from "./merchantStore";
import type {Page} from "./prototype";
import PublicHeader from "./PublicHeader";

function go(page: Page, item = "") {
  if (page === "home" || page === "directory") {
    window.location.assign(page === "home" ? "/" : "/search");
    return;
  }
  const params = new URLSearchParams({page});
  if (item) params.set("item", item);
  window.location.assign(`${page.startsWith("admin-") ? "/admin" : "/"}#${params}`);
}

function Navigation() {
  const [account, setAccount] = useState<Account | null>(null);
  const {config} = useReleaseConfiguration();
  useEffect(() => {
    let active = true;
    void currentAccount().then(value => {
      if (active) setAccount(value);
    }).catch(() => {});
    return () => { active = false; };
  }, []);
  return <PublicHeader account={account} go={go} unified={config?.unifiedAuthEnabled === true}/>;
}

export default function StandalonePublicHeader() {
  return <BusinessReadinessProvider><CmsProvider manageMetadata={false}><Navigation/></CmsProvider></BusinessReadinessProvider>;
}
