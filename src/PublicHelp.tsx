import {useId, useState} from "react";
import {helpQuestions} from "../server/public-guide-copy.mjs";
import type {CmsFaq} from "./cms";
import {usePublicLanguage} from "./publicLanguage";

const groups = [
  {id: "guest", th: "สำหรับผู้จอง", en: "For guests"},
  {id: "merchant", th: "สำหรับเจ้าของที่พัก", en: "For property owners"},
  {id: "general", th: "คำถามทั่วไป", en: "General questions"},
];

export default function PublicHelp({faqs}: {faqs: CmsFaq[]}) {
  const {locale, text} = usePublicLanguage(), inputId = useId();
  const [query, setQuery] = useState("");
  const rows = faqs.length ? faqs : helpQuestions.map(q => ({id: q.id, question: q.th[0], answer: q.th[1], visible: true}));
  const term = query.trim().toLocaleLowerCase();
  const matches = rows.filter(row => row.visible).map(row => {
    const initial = helpQuestions.find(q => q.id === row.id);
    return {
      id: row.id, audience: initial?.audience || "general",
      question: initial && row.question === initial.th[0] ? initial[locale][0] : text(row.question),
      answer: initial && row.answer === initial.th[1] ? initial[locale][1] : text(row.answer),
    };
  }).filter(row => !term || (row.question + " " + row.answer).toLocaleLowerCase().includes(term));
  const th = locale === "th";
  return <section className="public-help">
    <h2>{th ? "คำถามที่พบบ่อย" : "Frequently asked questions"}</h2>
    <div role="search" aria-label={th ? "ค้นหาคำถาม" : "Search help"}>
      <label htmlFor={inputId}>{th ? "ค้นหาคำถามหรือคำตอบ" : "Search questions and answers"}</label>
      <input id={inputId} className="standalone-field" type="search" value={query} onChange={event => setQuery(event.target.value)}/>
    </div>
    <p role="status">{matches.length
      ? th ? `พบ ${matches.length} คำถาม` : `${matches.length} ${matches.length === 1 ? "question" : "questions"}`
      : th ? "ไม่พบคำถาม ลองเปลี่ยนคำค้นหาหรือติดต่อทีมงาน" : "No matching questions. Try another search or contact our team."}</p>
    {groups.map(group => {
      const questions = matches.filter(row => row.audience === group.id);
      return questions.length ? <section key={group.id}>
        <h3>{group[locale]}</h3>
        {questions.map(row => <details className="cms-faq" key={row.id}>
          <summary>{row.question}</summary><p className="cms-prose">{row.answer}</p>
        </details>)}
      </section> : null;
    })}
  </section>;
}
