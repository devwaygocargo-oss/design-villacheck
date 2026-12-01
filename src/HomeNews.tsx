import {useCms, useCopy, usePresentation} from "./cms";
import {localizeArticle} from "./articleContent";
import HomeMarketingImage from "./HomeMarketingImage";
import Icon from "./Icon";
import {uiText, useUiLanguage} from "./uiLanguage";
import type {Page} from "./prototype";
import type {MouseEvent} from "react";

export default function HomeNews({go}: {go: (page: Page, item?: string) => void}) {
  const {home, articles} = useCms();
  const {newsLimit} = usePresentation();
  const {locale} = useUiLanguage();
  const t = useCopy();
  const items = articles.filter(item => item.visible).slice(0, newsLimit).map(item => localizeArticle(item, locale));
  if (!items.length) return null;

  function open(event: MouseEvent<HTMLAnchorElement>, page: Page, item?: string) {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    go(page, item);
  }

  const section = home.sections.find(item => item.id === "news");
  return <section className="home-journal container" aria-labelledby="home-news-title">
    <div className="home-section-heading">
      <h2 id="home-news-title">{section?.title ? uiText(section.title) : locale === "en" ? "News and guides" : "ข่าวสารและคู่มือ"}</h2>
      <a className="home-text-link" href="/#page=articles" onClick={event => open(event, "articles")}>{t("home.newsAll")}<Icon name="arrow" size={17}/></a>
    </div>
    <ul className="home-article-list">{items.map(item =>
      <li key={item.id}><a className="home-article-link home-news-card" href={`/#page=article-detail&item=${encodeURIComponent(item.id)}`} onClick={event => open(event, "article-detail", item.id)}>
        {item.image ? <HomeMarketingImage kind="news" src={item.image} alt=""/> : <span className="home-article-symbol"><Icon name="book" size={29}/></span>}
        <div><h3>{uiText(item.title)}</h3>{item.description && <p>{uiText(item.description)}</p>}</div>
        <Icon name="chevron-right" size={16}/>
      </a></li>
    )}</ul>
  </section>;
}
