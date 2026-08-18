import { useLang } from "../lib/i18n.jsx";

export default function About() {
  const { t } = useLang();
  return (
    <section className="view view--active" id="view-about">
      <div className="page__head">
        <h1>{t("About Family", "ስለ Family")}</h1>
        <p>{t("A trusted marriage and family counselling service, bringing hearts and families together.", "ልቦችንና ቤተሰቦችን አንድ ላይ የሚያገናኝ የታመነ የትዳርና የቤተሰብ ምክር አገልግሎት።")}</p>
      </div>
      <div className="prose">
        <p>{t("Family helps individuals and families find compatible life partners through verified profiles, intelligent compatibility matching, and family-to-family connections. We are built on trust, privacy and respect for the values that matter to you.", "Family በተረጋገጡ ፕሮፋይሎች፣ በብልህ የተስማሚነት ማጣጣምና በቤተሰብ-ለ-ቤተሰብ ግንኙነት አማካኝነት ግለሰቦችና ቤተሰቦች ተስማሚ የትዳር አጋር እንዲያገኙ ይረዳል። በመተማመን፣ በግላዊነትና ለእርስዎ አስፈላጊ የሆኑ እሴቶችን በማክበር ላይ ተመስርተናል።")}</p>
        <div className="about-stats">
          <div className="about-stat"><span className="stat__num" data-count="25000">0</span><span>{t("Members", "አባላት")}</span></div>
          <div className="about-stat"><span className="stat__num" data-count="8400">0</span><span>{t("Matches Made", "የተፈጠሩ ትዳሮች")}</span></div>
          <div className="about-stat"><span className="stat__num" data-count="40">0</span><span>{t("Countries", "ሀገራት")}</span></div>
        </div>
        <div className="values">
          <div className="value"><div className="feature__icon">🔒</div><h3>{t("Privacy first", "ግላዊነት ቅድሚያ")}</h3><p>{t("Your details are visible only to people you approve.", "ዝርዝሮችዎ የሚታዩት ለፈቀዱላቸው ሰዎች ብቻ ነው።")}</p></div>
          <div className="value"><div className="feature__icon">✅</div><h3>{t("Verified profiles", "የተረጋገጡ ፕሮፋይሎች")}</h3><p>{t("Real people, real families, verified for trust.", "እውነተኛ ሰዎች፣ እውነተኛ ቤተሰቦች፣ ለመተማመን የተረጋገጡ።")}</p></div>
          <div className="value"><div className="feature__icon">👪</div><h3>{t("Family-centred", "ቤተሰብ-ተኮር")}</h3><p>{t("Families connect with families — the way it should be.", "ቤተሰቦች ከቤተሰቦች ጋር ይገናኛሉ — እንደሚገባው።")}</p></div>
        </div>
      </div>
    </section>
  );
}
