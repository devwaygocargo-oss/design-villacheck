import {uiText} from "./uiLanguage";
import {localizeArticle,articleContentBlocks} from "./articleContent";
import type {BannerEnglish} from "./BannerEnglishEditor";
import {usePublicLanguage} from "./publicLanguage";
import {cmsPublishStorageKey} from "./cms-publish-sync"
import { homepageMetadata } from "./site-metadata"
import {presentationConfig,copyDefaults} from "../server/cms-presentation.mjs"
import {
  Children,
  Fragment,
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react"
import { api } from "./api"
import { cmsDefaults } from "../server/cms-defaults.mjs"
import { configureSupport, openSupport } from "./support"
import ContactLead from "./ContactLead"
import PublicHelp from "./PublicHelp"
import {pageCopy} from "../server/public-guide-copy.mjs"
import {readableStatusBlocks} from "./statusGuideText"
import type { Page } from "./prototype"

export type CmsBlock = {
  id: string
  type: "text" | "image" | "cta"
  visible: boolean
  title: string
  body: string
  image: string
  alt: string
  label: string
  href: string
}
export type CmsPage = {
  slug: string
  kicker: string
  title: string
  description: string
  body: string
  blocks: CmsBlock[]
}
export type CmsArticle = {
  author?:string; publishedOn?:string;
  detailImage?:string;alt?:string;detailAlt?:string;en?:Partial<Record<"title"|"description"|"body"|"alt"|"detailAlt"|"image"|"detailImage",string>> & {blocks?:CmsBlock[]};
  blocks?: CmsBlock[]
  id: string
  title: string
  description: string
  body: string
  image: string
  visible: boolean
}
export type CmsFaq = {
  id: string
  question: string
  answer: string
  visible: boolean
}
export type CmsHomeSection = {
  image?:string
  id: string
  visible: boolean
  title: string
  description: string
}
export type HomeBannerItem = { en?:BannerEnglish; demo?:boolean; id:string; image:string; mobileImage:string; title:string; description:string; href:string; label:string; visible:boolean; sponsored:boolean; startsAt:string; endsAt:string };
export type ShortcutIconName = "find" | "scan" | "transfer" | "status" | "owner" | "contact";
export type HomeShortcut = {id:string;icon:ShortcutIconName;label:string;href:string;description:string;visible:boolean;image:string};
export type HomeDiscovery = {visible:boolean;searchVisible:boolean;heading:string;placeholder:string;buttonLabel:string;showProvinceHint:boolean;provinceHint:string;showFreeHint:boolean;freeHint:string;background:string;iconColor:string;accentColor:string;shortcuts:HomeShortcut[]};
export type CmsPresentation = {copy:Record<string,string>;bannerSource:"advertisers-first"|"editorial-first"|"mixed";showcaseLimit:number;newsLimit:number;footerAdLimit:number;footerVisible:boolean;footerAdsVisible:boolean;cta:{qr:string;merchant:string};provinces:string[];services:{id:string;visible:boolean;number:string;icon:string;title:string;description:string;label:string;href:string;image:string;imageEn?:string}[];footerColumns:{id:string;title:string;visible:boolean;links:{id:string;label:string;href:string;visible:boolean}[]}[]}
export type CmsContent = {
  presentation?:CmsPresentation
  schemaVersion: number
  business: {emailOtpSubject:string;emailOtpBody:string;smsOtpBody:string;emailOtpTemplateId:string;facebookLoginEnabled:boolean;monthlyInitialMonths:number;monthlyRenewalMonths:number;paymentEmailSubject:string;paymentEmailIntro:string}
  site: {
    legalName?:string; registrationNumber?:string; registeredAddress?:string; teamContact?:string;
    name: string
    description: string
    email: string
    phone: string
    facebook: string
    instagram: string
    line: string
    hours: string
    paymentQrImage: string
    paymentInstructions: string
    logo: string
    accent: string
  }
  home: {
    introVisible?: boolean
    introImage?: string
    introMobileImage?: string
    en?: BannerEnglish
    discovery?: HomeDiscovery
    buttonLabel?: string
    buttonHref?: string
    banners?: HomeBannerItem[]
    slideIntervalMs?: number
    eyebrow: string
    title: string
    description: string
    images: string[]
    blocks: CmsBlock[]
    sections: CmsHomeSection[]
  }
  pages: CmsPage[]
  articles: CmsArticle[]
  faqs: CmsFaq[]
  navigation: { id: string; label: string; href: string; visible: boolean }[]
}
export type CmsVersion = {
  revision: number
  content: CmsContent
  updatedAt: string | null
  updatedBy: string | null
}
export type CmsState = {
  draft: CmsVersion
  published: CmsVersion
  history: Omit<CmsVersion,"content">[]
}
export const defaultContent = cmsDefaults as CmsContent
const Context = createContext<CmsContent>(defaultContent)
export const useCms = () => useContext(Context)
export const usePresentation = () => presentationConfig(useCms().presentation) as CmsPresentation
export function useCopy(){const p=usePresentation(),{text}=usePublicLanguage();return (key:string)=>{const value=p.copy[key]??copyDefaults[key]??key;return text(value);};}
export function CmsScope({
  content,
  children,
}: {
  content: CmsContent
  children: React.ReactNode
}) {
  return (
    <Context.Provider value={content}>
      <div
        style={{ "--cms-accent": content.site.accent } as React.CSSProperties}
      >
        {children}
      </div>
    </Context.Provider>
  )
}
export function CmsHomeLayout({ children }: { children: React.ReactNode }) {
  const { home } = useCms(),
    nodes = Children.toArray(children)
  const ids = defaultContent.home.sections.map((s) => s.id)
  return (
    <>
      {home.sections
        .filter((s) => s.visible && !["promotion","pricing"].includes(s.id))
        .map((s) => (
          <Fragment key={s.id}>{nodes[ids.indexOf(s.id)]}</Fragment>
        ))}
    </>
  )
}
export function CmsProvider({ children, manageMetadata = true }: { children: React.ReactNode; manageMetadata?: boolean }) {
  const [content, setContent] = useState(defaultContent)
  const revision = useRef(-1),carouselVersion=useRef(-1)
  useEffect(() => {
    let active=true,loading=false,reload=false
    const load=async()=>{
      if(loading){reload=true;return}
      loading=true
      try{
        do{
          reload=false
          const r=await api<{revision:number;carouselTimingVersion?:number;content:CmsContent}>("/public/cms")
          if(active&&(r.revision>revision.current||r.revision===revision.current&&(r.carouselTimingVersion??0)>carouselVersion.current)){revision.current=r.revision;carouselVersion.current=r.carouselTimingVersion??0;configureSupport(r.content.site);setContent(r.content)}
        }while(active&&reload)
      }catch{/* Retain the last published content until the next refresh. */}finally{loading=false}
    }
    const refresh=()=>{void load()}
    const stored=(event:StorageEvent)=>{if(event.key===cmsPublishStorageKey)refresh()}
    const visible=()=>{if(document.visibilityState==="visible")refresh()}
    refresh()
    const timer=window.setInterval(()=>{if(document.visibilityState==="visible")refresh()},30000)
    window.addEventListener("cms-published",refresh)
    window.addEventListener("storage",stored)
    window.addEventListener("focus",refresh)
    document.addEventListener("visibilitychange",visible)
    return()=>{active=false;clearInterval(timer);window.removeEventListener("cms-published",refresh);window.removeEventListener("storage",stored);window.removeEventListener("focus",refresh);document.removeEventListener("visibilitychange",visible)}
  }, [])
  useEffect(() => {
    if (!manageMetadata) return
    const update = () => {
      const params = new URLSearchParams(window.location.hash.slice(1)),
        page = params.get("page"),
        item = params.get("item")
      const isHomepage = window.location.pathname === "/" && (!page || page === "home")
      const info =
        page === "article-detail"
          ? content.articles.find((a) => a.id === item || a.title === item)
          : content.pages.find(
              (p) => p.slug === (page === "cms-page" ? item : page),
            )
      document.title = isHomepage
        ? homepageMetadata.title
        : info ? `${info.title} | ${content.site.name}` : content.site.name
      let meta = document.querySelector<HTMLMetaElement>(
        'meta[name="description"]',
      )
      if (!meta) {
        meta = document.createElement("meta")
        meta.name = "description"
        document.head.append(meta)
      }
      meta.content = isHomepage
        ? homepageMetadata.description
        : info?.description || content.site.description
      document.querySelectorAll('meta[name="description"]').forEach((element,index)=>{if(index>0)element.remove();})
    }
    update()
    window.addEventListener("hashchange", update)
    window.addEventListener("popstate", update)
    window.addEventListener("app-navigation", update)
    return () => {
      window.removeEventListener("hashchange", update)
      window.removeEventListener("popstate", update)
      window.removeEventListener("app-navigation", update)
    }
  }, [content, manageMetadata])
  return <Context.Provider value={content}>{children}</Context.Provider>
}
export function CmsBlocks({ blocks }: { blocks: CmsBlock[] }) {
  return (
    <div className="cms-blocks">
      {blocks
        .filter((b) => b.visible)
        .map((b) => (
          <section key={b.id} className="cms-content-block">
            {b.title && <h2>{uiText(b.title)}</h2>}
            {b.image && (
              <img src={b.image} alt={b.alt || b.title} loading="lazy" />
            )}
            {b.body && <p className="cms-prose">{uiText(b.body)}</p>}
            {b.type === "cta" && b.href && (
              <a
                className="primary-button"
                href={b.href}
                {...(b.href.startsWith("https:")
                  ? { target: "_blank", rel: "noopener noreferrer" }
                  : {})}
              >
                {uiText(b.label || uiText("ดูเพิ่มเติม"))}
              </a>
            )}
          </section>
        ))}
    </div>
  )
}
export function CmsPublicPage({
  page,
  item = "",
  go,
  content: override,
  preview = false,
}: {
  page: string
  item?: string
  go: (p: Page, item?: string) => void
  content?: CmsContent
  preview?: boolean
}) {
  const {text,locale}=usePublicLanguage();
  const localArticle=(a:CmsArticle)=>localizeArticle(a,locale);
  const live = useCms(),
    content = override || live
  const article = content.articles.find(
    (a) => (a.id === item || a.title === item) && a.visible,
  )
  const info = content.pages.find(
    (p) => p.slug === (page === "cms-page" ? item : page),
  )
  const guide = page === "about" || page === "verification-standard" ? pageCopy[page] : undefined;
  const guideText = (field: "body" | "description") => {
    const value = info?.[field] || "", defaults = guide?.[field];
    return defaults && (value === defaults[0] || value === defaults[1])
      ? defaults[locale === "en" ? 2 : 1] : text(value);
  };
  if (page === "home")
    return (
      <div className="cms-preview-home">
        <div className="page-hero">
          <span className="kicker">{content.home.eyebrow}</span>
          <h1 className="cms-prose">{content.home.title}</h1>
          <p>{content.home.description}</p>
        </div>
        <div className="cms-preview-images">
          {content.home.images.map((url, i) => (
            <img key={`${url}-${i}`} src={url} alt={uiText(`ภาพหน้าแรก ${i + 1}`)} />
          ))}
        </div>
        <CmsBlocks blocks={content.home.blocks} />
      </div>
    )
  if (page === "articles")
    return (
      <main className="page-bg public-info-page">
        <div className="page-hero container">
          <h1>{uiText("บทความและข่าวสาร")}</h1>
        </div>
        <div className="container info-article-list">
          {content.articles
            .filter((a) => a.visible)
            .map(localArticle).map((a) => (
              <article key={a.id}>
                {a.image && (
                  <img
                    className="cms-article-image"
                    src={a.image}
                    alt={uiText(a.title)}
                  />
                )}
                <h2>{uiText(a.title)}</h2>
                <p>{uiText(a.description)}</p>
                <button
                  className="text-button"
                  onClick={() => go("article-detail", a.id)}
                >{uiText("อ่านบทความ →")}</button>
              </article>
            ))}
          {!content.articles.some((a) => a.visible) && <p>{uiText("ยังไม่มีบทความเผยแพร่")}</p>}
        </div>
      </main>
    )
  if (page === "article-detail")
    return (
      <main className="page-bg public-info-page">
        <div className="page-hero container">
          <h1>{uiText((article&&localArticle(article).title) || uiText("ไม่พบบทความ"))}</h1>
          <p>{uiText(article&&localArticle(article).description)}</p>
          {article&&(article.author||article.publishedOn)&&<p>{article.author&&<span>{locale==="en"?"By ":"โดย "}{article.author}</span>}{article.author&&article.publishedOn?" · ":""}{article.publishedOn&&<time dateTime={article.publishedOn}>{new Intl.DateTimeFormat(locale==="en"?"en-GB":"th-TH",{dateStyle:"long",timeZone:"UTC"}).format(new Date(article.publishedOn))}</time>}</p>}
        </div>
        <article className="container info-body news-detail-body">
          <CmsBlocks blocks={article?articleContentBlocks(article,locale):[]}/>
          <button className="outline-button" onClick={() => go("articles")}>{uiText("กลับไปบทความทั้งหมด")}</button>
        </article>
      </main>
    )
  return (
    <main className={`page-bg public-info-page${page==="verification-standard"?" status-guide-page":page==="contact"?" public-contact-page":""}`}>
      <div className="page-hero container">
        <span className="kicker">{text(info?.kicker || "")}</span>
        <h1>{text(info?.title || uiText("ไม่พบหน้าเว็บ"))}</h1>
        <p>{page === "contact" ? text(content.site.hours) : guideText("description")}</p>
      </div>
      <div className="container info-body">
        <p className="cms-prose">{page==="contact" && info?.body==="ฝากข้อมูลให้ทีมงานติดต่อกลับ หรือส่งอีเมลผ่านช่องทางด้านล่าง"
          ? locale==="en"?"Ask about a property or tell the team what you need help with.":"สอบถามเกี่ยวกับที่พักหรือบอกทีมงานว่าคุณต้องการความช่วยเหลือเรื่องใด"
          : guideText("body")}</p>
        <CmsBlocks blocks={page === "verification-standard" ? readableStatusBlocks(info?.blocks || [], locale) : info?.blocks || []} />
        {page === "help" && <PublicHelp faqs={content.faqs}/>}
        {page==="about"&&[content.site.legalName,content.site.registrationNumber,content.site.registeredAddress,content.site.teamContact].some(Boolean)&&<section><h2>{locale==="en"?"Company information":"ข้อมูลบริษัท"}</h2><dl>{[
          [locale==="en"?"Legal name":"ชื่อนิติบุคคล",content.site.legalName],
          [locale==="en"?"Registration number":"เลขทะเบียนนิติบุคคล",content.site.registrationNumber],
          [locale==="en"?"Registered address":"ที่อยู่จดทะเบียน",content.site.registeredAddress],
          [locale==="en"?"Responsible team":"ทีมที่รับผิดชอบ",content.site.teamContact],
        ].filter(([,value])=>value).map(([term,value])=><div key={term}><dt>{term}</dt><dd>{value}</dd></div>)}</dl></section>}
        {page === "about" && <p><a href="#page=verification-standard">{locale === "th" ? "อ่านความหมายของสถานะ" : "Understand verification statuses"}</a>{" · "}
          <a href="#page=contact">{locale === "th" ? "ติดต่อทีมงาน VillaCheck" : "Contact the VillaCheck team"}</a></p>}
        {page === "contact" && (
          <>
            {(content.site.email || content.site.phone) && <p>{[content.site.email, content.site.phone].filter(Boolean).join(" · ")}</p>}
            {!preview && <ContactLead />}
              {!preview && <button className="outline-button" onClick={()=>openSupport("email")}>{text(uiText("ส่งอีเมล"))}</button>}
          </>
        )}
        <button className="outline-button" onClick={() => go(page === "help" ? "contact" : page === "owner-guide" ? "pricing" : "home")}>
          {text(page === "help" ? uiText("ติดต่อทีมงาน") : page === "owner-guide" ? uiText("ดูแพ็กเกจ") : uiText("กลับหน้าหลัก"))}
        </button>
      </div>
    </main>
  )
}
