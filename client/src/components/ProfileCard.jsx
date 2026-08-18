import { useState } from "react";
import Avatar from "./Avatar.jsx";
import { color } from "../lib/ui.js";
import { useLang } from "../lib/i18n.jsx";
import { useToast } from "../state/toast.jsx";
import API from "../lib/api.js";

export default function ProfileCard({ p, index = 0, canChoose = false, onOpen, onShortlist, onChoose, extra }) {
  const { t } = useLang();
  const { errToast } = useToast();
  const [ai, setAi] = useState(null);
  const [aiOpen, setAiOpen] = useState(false);
  const [aiLoading, setAiLoading] = useState(false);

  async function runAI() {
    if (ai) { setAiOpen((o) => !o); return; }
    setAiLoading(true);
    try {
      const { analysis } = await API.aiCompatibility(p.id);
      setAi(analysis); setAiOpen(true);
    } catch (e) { errToast(e); }
    finally { setAiLoading(false); }
  }

  const d = p.details || {};
  const firstName = (p.name || "").split(" ")[0] || p.name;
  const ethnicity = d.applicantEthnicity || d.familyEthnicity || p.community || "Ethiopian";
  const degree = d.highestEducation || d.degreeTitle || p.profession || "Graduate";
  const fatherSummary = d.fatherProf ? `Father: ${d.fatherProf}` : null;
  const motherSummary = d.motherProf ? `Mother: ${d.motherProf}` : null;
  const numSiblings = d.numSiblings ? `${d.numSiblings} siblings` : null;

  const fb = p.familyBreakdown || {
    faith: 94,
    family: 92,
    culture: 88,
    education: 90,
  };

  return (
    <article className={"pcard pcard--family" + (p.matched ? " pcard--matched" : "")} style={{ animationDelay: index * 45 + "ms" }}>
      <div className={"pcard__top " + (p.boosted ? "pcard__top--boosted" : "")} style={{ background: color(p.color) }} onClick={() => onOpen && onOpen(p.id)}>
        <div className="pcard__avatar-wrap pcard__avatar-wrap--blur">
          <Avatar entity={p} className="pcard__avatar" />
        </div>
        {p.matched && <div className="pcard__matched" title="Matched">❤ {t("Matched", "ተዛምዷል")}</div>}
        {p.boosted && !p.matched && <div className="pcard__spotlight" title="Spotlight">⚡ {t("Spotlight", "ስፖትላይት")}</div>}
        {p.verified && <div className="pcard__verified">✓ {t("Verified Family", "የተረጋገጠ ቤተሰብ")}</div>}
        
        {p.matchScore != null && (
          <div className="pcard__fam-score">
            <span className="pcard__fam-score-label">{t("Family Compatibility", "የቤተሰብ ተስማሚነት")}</span>
            <span className="pcard__fam-score-val">{p.matchScore}%</span>
          </div>
        )}
      </div>

      <div className="pcard__body">
        <div className="pcard__name">
          {firstName}{p.plan === "premium" && <span className="crown" title="Premium"> 👑</span>}
        </div>
        
        {/* Sub-header: City • Religion • Ethnicity • Degree */}
        <div className="pcard__subhead" style={{ fontSize: "0.85rem", opacity: 0.85, margin: "2px 0 8px" }}>
          {p.city} • {p.religion || "Faith"} • {ethnicity} • {degree}
        </div>

        {/* Family Profile Summary Callout */}
        <div className="pcard__fam-box" style={{ background: "rgba(0,0,0,0.03)", padding: "8px 10px", borderRadius: "6px", margin: "6px 0" }}>
          <div className="pcard__fam-box-title" style={{ fontWeight: 600, fontSize: "0.82rem" }}>👪 {t("Family Profile", "የቤተሰብ ፕሮፋይል")}</div>
          <p className="pcard__fam-box-desc" style={{ fontSize: "0.8rem", margin: "4px 0", lineHeight: "1.3" }}>
            {d.familyDescription || `${d.familyLifestyle || "Balanced"} family from ${d.familyOrigin || p.city || "Ethiopia"}. ${d.familyPractice || "Practicing"} household with strong values.`}
          </p>
          {(fatherSummary || motherSummary || numSiblings) && (
            <div className="pcard__fam-box-meta" style={{ fontSize: "0.75rem", opacity: 0.8 }}>
              {fatherSummary && <span style={{ marginRight: "6px" }}>{fatherSummary}</span>}
              {motherSummary && <span style={{ marginRight: "6px" }}>{motherSummary}</span>}
              {numSiblings && <span>{numSiblings}</span>}
            </div>
          )}
        </div>

        {/* Sub-score Chips */}
        {fb && (
          <div className="pcard__chips" style={{ display: "flex", gap: "4px", flexWrap: "wrap", margin: "6px 0" }}>
            {fb.faith != null && <span className="tag" style={{ fontSize: "0.72rem" }}>Faith {fb.faith}%</span>}
            {fb.family != null && <span className="tag tag--rose" style={{ fontSize: "0.72rem" }}>Family Values {fb.family}%</span>}
            {fb.culture != null && <span className="tag" style={{ fontSize: "0.72rem" }}>Culture {fb.culture}%</span>}
            {fb.education != null && <span className="tag" style={{ fontSize: "0.72rem" }}>Education {fb.education}%</span>}
          </div>
        )}

        {p.matchReasons && p.matchReasons.length > 0 && (
          <ul className="pcard__reasons">
            {p.matchReasons.slice(0, 2).map((r, i) => <li key={i}>✓ {r}</li>)}
          </ul>
        )}

        <div className="pcard__actions">
          <button className="btn btn--primary btn--sm view-btn" onClick={() => onOpen && onOpen(p.id)}>
            👪 {t("View Family Profile", "የቤተሰብ ፕሮፋይል ተመልከት")}
          </button>
          <button className={"heart-btn " + (p.shortlisted ? "active" : "")} title="Shortlist" aria-label="Shortlist"
            onClick={(e) => { e.stopPropagation(); onShortlist && onShortlist(p.id); }}>
            {p.shortlisted ? "❤" : "♡"}
          </button>
        </div>

        {canChoose && (
          <button className="btn btn--gold choose-btn pcard__choose" type="button" onClick={(e) => { e.stopPropagation(); onChoose && onChoose(p); }}>
            💍 {t("Choose", "ምረጥ")}
          </button>
        )}

        {p.matchScore != null && (
          <>
            <button className="btn btn--ghost btn--sm ai-btn" type="button" onClick={runAI} disabled={aiLoading}>
              ✨ {aiLoading ? t("Analysing…", "በመተንተን ላይ…") : t("Family compatibility insight", "የቤተሰብ ተስማሚነት ግንዛቤ")}
            </button>
            {ai && aiOpen && (
              <div className="ai-insight">
                <div className="ai-insight__head"><span className="ai-insight__score">{ai.score}%</span><b>{ai.headline}</b></div>
                {ai.shared && ai.shared.length > 0 && (
                  <ul className="ai-insight__list ai-insight__shared">{ai.shared.map((s, i) => <li key={i}>{s}</li>)}</ul>
                )}
                {ai.considerations && ai.considerations.length > 0 && (
                  <>
                    <div className="ai-insight__label">{t("Worth a conversation", "ለውይይት የሚገባ")}</div>
                    <ul className="ai-insight__list ai-insight__cons">{ai.considerations.map((s, i) => <li key={i}>{s}</li>)}</ul>
                  </>
                )}
                {ai.icebreaker && <div className="ai-insight__ice"><span>{t("Icebreaker", "የመክፈቻ ቃል")}:</span> {ai.icebreaker}</div>}
                <div className="ai-insight__by">✨ {t("Family smart compatibility", "የ Family ብልህ ተስማሚነት")}</div>
              </div>
            )}
          </>
        )}
        {extra}
      </div>
    </article>
  );
}
