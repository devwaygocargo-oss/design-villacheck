import {createContext, useContext, useEffect, useRef, useState, type ReactNode} from "react";
import {api, ApiError, currentAccount, logout} from "./api";
import {BusinessReadinessNotice, useReleaseConfiguration} from "./BusinessReadiness";
import HomeLogoLink from "./HomeLogoLink";
import Icon from "./Icon";
import {activePortalEntry, portalMenu, type PortalEntry, type PortalRole} from "./portalMenu";
import type {Page} from "./prototype";
import LanguageSwitcher from "./publicLanguage";
import {useUiLanguage} from "./uiLanguage";
import WorkspaceNavigation, {type WorkspaceEntry} from "./WorkspaceNavigation";

type Props = {role: PortalRole; page: Page; go: (page: Page, item?: string) => void; children: ReactNode; phase1?: boolean};
const inheritedRole = createContext<PortalRole | null>(null);
const WorkspacePermissions = createContext<readonly string[]>([]);
export function useWorkspacePermissions() {return useContext(WorkspacePermissions);}
const workspaceId: Record<PortalRole, WorkspaceEntry["id"]> = {Admin:"admin", Merchant:"merchant", User:"user", "Business Owner":"owner"};
const roleNames: Record<PortalRole, [string,string]> = {Admin:["ทีมงาน VillaCheck","Staff workspace"], Merchant:["ผู้ประกอบการที่พัก","Merchant workspace"], User:["บัญชีผู้ใช้","Guest workspace"], "Business Owner":["เจ้าของกิจการ","Company owner"]};
const earlyModes = ["PRELAUNCH","PHASE1","PHASE1_PUBLIC","STAGING_INTERACTIVE","MEMBER_PREVIEW"];

export default function PortalShell(props: Props) {
  const parent = useContext(inheritedRole);
  if (parent === props.role) return <>{props.children}</>;
  return <inheritedRole.Provider value={props.role}><WorkspaceShell {...props}/></inheritedRole.Provider>;
}

function WorkspaceShell({role, page, go, children, phase1}: Props) {
  const {locale} = useUiLanguage();
  const en = locale === "en";
  const {config} = useReleaseConfiguration();
  const [permissions, setPermissions] = useState<string[]>([]);
  const [signedIn, setSignedIn] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [logoutError, setLogoutError] = useState("");
  const menuButton = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    let active = true, revision = 0;
    const refresh = () => {
      const request = ++revision;
      void currentAccount().then(account => {
        if (active && request === revision) {setSignedIn(true); setPermissions(account.businessPermissions ?? []);}
      }).catch(() => {if (active && request === revision) {setPermissions([]); setSignedIn(false);}});
    };
    const changed = () => {setPermissions([]); setSignedIn(false); refresh();};
    refresh();
    window.addEventListener("auth-session-changed", changed);
    window.addEventListener("focus", refresh);
    return () => {active = false; window.removeEventListener("auth-session-changed", changed); window.removeEventListener("focus", refresh);};
  }, [role]);

  useEffect(() => {setMenuOpen(false);}, [page]);
  useEffect(() => {
    if (!menuOpen) return;
    const close = (event: KeyboardEvent) => {
      if (event.key === "Escape") {setMenuOpen(false); menuButton.current?.focus();}
    };
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [menuOpen]);

  const navigate = (target: Page) => {setMenuOpen(false); go(target);};
  async function signOut() {
    if (signingOut) return;
    setSigningOut(true); setLogoutError("");
    try {await logout();}
    catch (error) {
      if (!(error instanceof ApiError && error.status === 401)) {
        setSigningOut(false); setLogoutError(en ? "Could not sign out. Try again." : "ออกจากระบบไม่สำเร็จ ลองอีกครั้ง"); return;
      }
    }
    if (role === "Admin") window.location.replace("/admin/login");
    else navigate("login");
  }

  const groups = portalMenu(role, permissions, phase1 ?? (!config || earlyModes.includes(config.releaseMode ?? "")));
  const active = activePortalEntry(page);
  const sectionId = groups.find(group => group.entries.some(([target]) => target === active))?.id;
  const name = roleNames[role][en ? 1 : 0];
  const renderEntry = ([target, thai, english, icon]: PortalEntry) => <button key={target} data-page={target} type="button"
    className={active === target ? "ops-nav-link active" : "ops-nav-link"} aria-current={active === target ? "page" : undefined} onClick={() => navigate(target)}>
    <Icon name={icon} size={18}/><span>{en ? english : thai}</span>
  </button>;

  return <main className={`portal-page vc-workspace ${role === "User" ? "portal-user" : role === "Merchant" ? "portal-merchant" : "portal-admin"}`}>
    <aside className={`portal-side${menuOpen ? " portal-menu-open" : ""}`}>
      <div className="portal-mobile-bar">
        <HomeLogoLink className="portal-brand" onNavigate={() => navigate("home")}/>
        <span className="ops-mobile-role">{name}</span>
        <button type="button" ref={menuButton} className="portal-menu-toggle" aria-expanded={menuOpen} aria-controls="portal-menu-panel"
          onClick={() => setMenuOpen(open => !open)}><Icon name={menuOpen ? "close" : "menu"} size={18}/>{menuOpen ? (en ? "Close menu" : "ปิดเมนู") : (en ? "Menu" : "เมนู")}</button>
      </div>
      <div id="portal-menu-panel" className="ops-sidebar-body">
        <p className="ops-workspace-name">{name}</p>
        <nav id="portal-menu" key={role + ":" + sectionId} aria-label={(en ? "Menu " : "เมนู ") + role}>
          {groups.map(group => {
            const title = group.title[en ? 1 : 0];
            if (role === "Admin" && group.id !== "main") return <details key={group.id} className="ops-nav-group" open={sectionId === group.id}>
              <summary>{title}<Icon name="chevron-down" size={15}/></summary>
              <div>{group.entries.map(renderEntry)}</div>
            </details>;
            return <div key={group.id} className="ops-nav-list" role="group" aria-label={title}>
              {groups.length > 1 && <span className="ops-group-title">{title}</span>}
              {group.entries.map(renderEntry)}
            </div>;
          })}
        </nav>
        <div className="ops-session">
          <WorkspaceNavigation current={workspaceId[role]}/>
          <div className="ops-account-row"><div className="portal-locale"><LanguageSwitcher compact/></div>
            {signedIn && role !== "Business Owner" && <button type="button" className="portal-logout" disabled={signingOut} onClick={() => void signOut()}>
              <Icon name="logout" size={15}/>{en ? "Sign out" : "ออกจากระบบ"}</button>}
          </div>
          {logoutError && <p role="alert">{logoutError}</p>}
        </div>
      </div>
    </aside>
    <section className="portal-content"><BusinessReadinessNotice/><WorkspacePermissions.Provider value={permissions}>{children}</WorkspacePermissions.Provider></section>
  </main>;
}
