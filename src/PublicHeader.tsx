"use client";

import {useEffect, useRef, useState} from "react";
import {publicNavigation} from "../server/cms-home-config.mjs";
import {logout} from "./api";
import {useCms, useCopy} from "./cms";
import HomeLogoLink from "./HomeLogoLink";
import Icon from "./Icon";
import {translateMenu} from "./menuLanguage";
import type {Account} from "./merchantStore";
import type {Page} from "./prototype";
import LanguageSwitcher, {usePublicLanguage} from "./publicLanguage";
import {uiText} from "./uiLanguage";

type Props = {
  account: Account | null;
  go: (page: Page, item?: string) => void;
  page?: Page;
  overHero?: boolean;
  preview?: boolean;
  unified?: boolean;
};

const signInLinks = new Set(["#page=login", "#page=owner-auth", "#page=admin-login"]);
export function accountHome(account: Account): Page {
  if (account.role === "admin") return "admin-dashboard";
  return account.role === "merchant" && !account.unifiedAuthEnabled ? "owner-dashboard" : "user-dashboard";
}

export function accountLabel(account: Account) {
  return `บัญชี ${account.role === "admin" ? "ผู้ดูแลระบบ" : account.role === "merchant" ? "ผู้ประกอบการ" : "ผู้ใช้งาน"}`;
}

export default function PublicHeader({page, go, account, overHero = false, preview = false, unified = false}: Props) {
  const t = useCopy();
  const {locale} = usePublicLanguage();
  const menuText = (value: string) => translateMenu(value, locale);
  const {navigation, home} = useCms();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [logoutError, setLogoutError] = useState("");
  const [atHeroTop, setAtHeroTop] = useState(false);
  const header = useRef<HTMLElement>(null);
  const accountMenu = useRef<HTMLDivElement>(null);
  const menuToggle = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const app = header.current?.parentElement;
    const marker = overHero && app?.querySelector(".home-page > .home-masthead:first-child .home-nav-marker");
    if (!app || !marker || !("IntersectionObserver" in window)) return;
    const update = () => {
      const top = marker.getBoundingClientRect().top;
      setAtHeroTop(top >= 0 && top <= 12 && !app.querySelector(":scope > .demo-notice"));
    };
    update();
    const observer = new IntersectionObserver(update);
    observer.observe(marker);
    const noticeChanges = new MutationObserver(update);
    noticeChanges.observe(app, {childList: true});
    return () => {
      observer.disconnect();
      noticeChanges.disconnect();
      setAtHeroTop(false);
    };
  }, [overHero, home.sections, home.discovery?.visible]);

  useEffect(() => {
    setAccountMenuOpen(false);
    setLogoutError("");
  }, [page, account?.id]);
  useEffect(() => { setMobileMenuOpen(false); }, [page]);
  useEffect(() => {
    const outside = (event: PointerEvent) => {
      if (!accountMenu.current?.contains(event.target as Node)) setAccountMenuOpen(false);
    };
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, []);

  useEffect(() => {
    if (!accountMenuOpen && !mobileMenuOpen) return;
    const close = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      if (accountMenuOpen) {
        setAccountMenuOpen(false);
        accountMenu.current?.querySelector<HTMLButtonElement>(".nav-account-button")?.focus();
      } else {
        setMobileMenuOpen(false);
        menuToggle.current?.focus();
      }
    };
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [accountMenuOpen, mobileMenuOpen]);
  function navigate(next: Page, item?: string) {
    setMobileMenuOpen(false);
    if (!preview) go(next, item);
  }
  function follow(href: string) {
    if (preview) return;
    if (href.startsWith("https:")) {
      setMobileMenuOpen(false);
      window.open(href, "_blank", "noopener,noreferrer");
      return;
    }
    if (!href.startsWith("#")) return;
    // Route through the app instead of changing only the hash on /search or /villa/*.
    const target = new URLSearchParams(href.slice(1));
    const next = target.get("page");
    if (next) navigate(next as Page, target.get("item") ?? "");
  }
  async function signOut() {
    setLoggingOut(true);
    setLogoutError("");
    try {
      await logout();
      setAccountMenuOpen(false);
      go("home");
    } catch (error) {
      setLogoutError(error instanceof Error ? error.message : "ออกจากระบบไม่สำเร็จ กรุณาลองอีกครั้ง");
    } finally {
      setLoggingOut(false);
    }
  }

  const visibleLinks = publicNavigation(navigation).filter(({visible, href}) =>
    visible && !(unified && /^#page=(?:owner-auth|owner-registration)(?:&|$)/.test(href))
    && !(account && signInLinks.has(href)));
  const transparent = overHero && atHeroTop;
  return <header ref={header} className={`header vc-v2-header public-editorial-header${overHero ? " home-hero-header" : ""}${transparent ? " is-hero-top" : ""}`}>
    <div className="container nav">
      <HomeLogoLink className="logo-button" onNavigate={() => navigate("home")}/>
      <nav id="public-menu" className={mobileMenuOpen ? "mobile-open" : ""} aria-label={locale === "en" ? "Main menu" : "เมนูหลัก"}>
        {visibleLinks.map(({id, label, href}) => {
          const active = href === `#page=${page}`;
          return <button key={id} type="button" className={active ? "active" : ""} aria-current={active ? "page" : undefined} onClick={() => follow(href)}>{menuText(label)}</button>;
        })}
        <div className="vc-v2-mobile-languages"><LanguageSwitcher compact/></div>
      </nav>
      <div className="nav-actions">
        <div className="vc-v2-desktop-languages"><LanguageSwitcher compact/></div>
        {account && <div className="nav-account" ref={accountMenu}>
          <button type="button" className="outline-button nav-account-button" title={`${account.name} · ${accountLabel(account)}`} aria-expanded={accountMenuOpen} aria-controls="account-dropdown" onClick={() => setAccountMenuOpen(open => !open)}>
            <span className="nav-session-status" role="status"><span aria-hidden="true">●</span> {menuText(uiText("เข้าสู่ระบบอยู่"))}</span>
            <strong>{menuText(accountLabel(account))} <span aria-hidden="true">▾</span></strong>
          </button>
          {accountMenuOpen && <div id="account-dropdown" className="account-dropdown">
            <strong>{account.name}</strong>
            <button type="button" onClick={() => navigate(accountHome(account))}>{locale === "en" ? "Go to account" : uiText("ไปยังบัญชี")}</button>
            <button type="button" disabled={loggingOut} onClick={() => void signOut()}>{menuText(loggingOut ? uiText("กำลังออกจากระบบ…") : uiText("ออกจากระบบ"))}</button>
            {logoutError && <p role="alert">{logoutError}</p>}
          </div>}
        </div>}
        <button type="button" aria-label={menuText(t("header.qr"))} className="primary-button nav-qr-button" onClick={() => navigate("scan")}><Icon name="qr" size={17}/><span>{menuText(t("header.qr"))}</span></button>
        <button type="button" ref={menuToggle} className="mobile-menu-button" aria-label={menuText(mobileMenuOpen ? uiText("ปิดเมนู") : uiText("เปิดเมนู"))} aria-expanded={mobileMenuOpen} aria-controls="public-menu" onClick={() => setMobileMenuOpen(open => !open)}><Icon name={mobileMenuOpen ? "close" : "menu"} size={22}/></button>
      </div>
    </div>
  </header>;
}
