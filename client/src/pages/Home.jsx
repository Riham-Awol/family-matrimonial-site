import { useEffect, useRef } from "react";
import { Link } from "react-router-dom";
import Globe from "../components/Globe.jsx";
import { useLang } from "../lib/i18n.jsx";
import { rainHearts } from "../lib/ui.js";

export default function Home() {
  const { t } = useLang();
  const mascotRef = useRef(null);

  // Penguin waddles side to side across the bottom (port of initMascot).
  useEffect(() => {
    const m = mascotRef.current;
    if (!m) return;
    let x = window.innerWidth * 0.18, timer = null, start = null, cancelled = false;
    m.style.left = x + "px";
    function wander() {
      if (cancelled) return;
      const w = window.innerWidth;
      const target = 20 + Math.random() * Math.max(60, w - 110);
      m.style.setProperty("--face", target >= x ? "1" : "-1");
      const dur = Math.max(1.6, Math.abs(target - x) / 130);
      m.classList.add("mascot--walk");
      m.style.transition = `left ${dur}s ease-in-out`;
      m.style.left = target + "px";
      x = target;
      clearTimeout(timer);
      timer = setTimeout(() => { m.classList.remove("mascot--walk"); timer = setTimeout(wander, 700 + Math.random() * 1600); }, dur * 1000);
    }
    start = setTimeout(wander, 800);
    return () => { cancelled = true; clearTimeout(timer); clearTimeout(start); };
  }, []);

  function hugMascot(e) {
    rainHearts();
    const m = e.currentTarget;
    m.classList.remove("mascot--pop"); void m.offsetWidth; m.classList.add("mascot--pop");
  }

  return (
    <section className="view view--active" id="view-home">
      <div className="hero" id="hero">
        <div className="hero__zoom"></div>
        <div className="hero__heart" aria-hidden="true"></div>
        <div className="hero__content">
          <p className="hero__eyebrow reveal">{t("Trusted by thousands of families", "በሺዎች በሚቆጠሩ ቤተሰቦች የታመነ")}</p>
          <h1 className="hero__title reveal">
            {t("Where two hearts", "ሁለት ልቦችና")}<br /><span className="grad">{t("& two families", "ሁለት ቤተሰቦች")}</span> {t("unite", "የሚዋሃዱበት")}
          </h1>
          <p className="hero__sub reveal">
            {t("Find a meaningful, same-faith match, connect families, and be introduced by a trusted matchmaker — all in one beautiful place.",
              "ትርጉም ያለው፣ ተመሳሳይ-እምነት ተዛማጅ ያግኙ፣ ቤተሰቦችን ያገናኙ፣ በታመነ አገናኝ ይተዋወቁ — ሁሉም በአንድ ውብ ቦታ።")}
          </p>
          <div className="hero__cta reveal">
            <Link className="btn btn--primary" to="/create">{t("Create Your Profile", "ፕሮፋይልዎን ይፍጠሩ")}</Link>
            <Link className="btn btn--glass" to="/matches">{t("Browse Matches", "ተዛማጆችን ይመልከቱ")}</Link>
          </div>
          <div className="hero__stats reveal">
            <div className="stat"><span className="stat__num" data-count="25000">0</span><span className="stat__label">{t("Members", "አባላት")}</span></div>
            <div className="stat"><span className="stat__num" data-count="8400">0</span><span className="stat__label">{t("Matches Made", "የተፈጠሩ ትዳሮች")}</span></div>
            <div className="stat"><span className="stat__num" data-count="1200">0</span><span className="stat__label">{t("Families Joined", "የተቀላቀሉ ቤተሰቦች")}</span></div>
          </div>
        </div>
        <div className="hero__scroll" aria-hidden="true">↓</div>
      </div>

      <div className="section">
        <div className="section__head reveal">
          <h2>{t("Everything you need, thoughtfully designed", "የሚያስፈልግዎ ሁሉ፣ በጥንቃቄ የተነደፈ")}</h2>
          <p>{t("From first hello to family bonds — we cover the whole journey.", "ከመጀመሪያው ሰላምታ እስከ ቤተሰብ ትስስር — ሙሉ ጉዞውን እንሸፍናለን።")}</p>
        </div>
        <div className="features__grid features__grid--3">
          <article className="feature reveal"><div className="feature__icon">🎯</div><h3>{t("Compatibility & Matching", "ተስማሚነትና ማገናኘት")}</h3><p>{t("Set your preferences and get ranked, same-faith matches with a compatibility score, reasons, and a Match of the Day — introduced by a dedicated matchmaker.", "ምርጫዎችዎን ያስቀምጡ እና በተስማሚነት ነጥብ፣ ምክንያቶችና የዕለቱ ተዛማጅ የተደረደሩ ተመሳሳይ-እምነት ተዛማጆችን ያግኙ — በተመደበ አገናኝ የሚተዋወቁ።")}</p></article>
          <article className="feature reveal"><div className="feature__icon">👪</div><h3>{t("Family Tree & Connection", "የቤተሰብ ሐረግና ግንኙነት")}</h3><p>{t("Build a family tree with members' details, then link families together and view each other's tree once both sides approve.", "የቤተሰብ ሐረግ ከአባላት ዝርዝሮች ጋር ይገንቡ፣ ከዚያ ቤተሰቦችን ያገናኙና ሁለቱም ሲፈቅዱ የእርስ በርስ ሐረግ ይመልከቱ።")}</p></article>
          <article className="feature reveal"><div className="feature__icon">🌐</div><h3>{t("English & Amharic", "እንግሊዝኛና አማርኛ")}</h3><p>{t("Use the whole platform in English or Amharic — every page, form and message — and switch anytime with one tap.", "መላውን መድረክ በእንግሊዝኛ ወይም በአማርኛ ይጠቀሙ — እያንዳንዱ ገጽ፣ ቅጽና መልዕክት — በአንድ ንክኪ በማንኛውም ጊዜ ይቀይሩ።")}</p></article>
        </div>
      </div>

      <div className="globe-section">
        <div className="section__head reveal">
          <h2>{t("Our members around the world", "አባሎቻችን በዓለም ዙሪያ")}</h2>
          <p>{t("Families connecting across countries and continents.", "በሀገራትና በአህጉራት መካከል የሚገናኙ ቤተሰቦች።")}</p>
        </div>
        <div className="reveal"><Globe /></div>
      </div>

      <button className="mascot" id="mascot" ref={mascotRef} type="button" aria-label="Give the penguin a hug" title="Tap me!" onClick={hugMascot}>
        <span className="mascot__bubble" aria-hidden="true">❤</span>
        <svg className="mascot__svg" viewBox="0 0 80 96" width="72" height="86" aria-hidden="true">
          <ellipse cx="40" cy="90" rx="20" ry="5" fill="rgba(0,0,0,0.12)" />
          <path d="M22 88 q-6 4 -1 6 h10 q3 -2 0 -6 z" fill="#ff9a3d" />
          <path d="M58 88 q6 4 1 6 h-10 q-3 -2 0 -6 z" fill="#ff9a3d" />
          <ellipse cx="40" cy="50" rx="26" ry="34" fill="#2b2b3a" />
          <ellipse cx="40" cy="56" rx="17" ry="26" fill="#fff" />
          <path d="M15 42 q-7 12 2 28 q4 -2 6 -10 q-6 -10 -8 -18 z" fill="#20202c" />
          <path d="M65 42 q7 12 -2 28 q-4 -2 -6 -10 q6 -10 8 -18 z" fill="#20202c" />
          <circle cx="32" cy="38" r="5.5" fill="#fff" /><circle cx="48" cy="38" r="5.5" fill="#fff" />
          <circle cx="33" cy="39" r="2.6" fill="#22222e" /><circle cx="47" cy="39" r="2.6" fill="#22222e" />
          <circle cx="26" cy="46" r="3.4" fill="#ff9db3" opacity="0.7" /><circle cx="54" cy="46" r="3.4" fill="#ff9db3" opacity="0.7" />
          <path d="M40 44 l-5 5 h10 z" fill="#ff9a3d" />
          <path d="M40 74 c-2-3-7-3-7 1 0 3 4 5 7 7 3-2 7-4 7-7 0-4-5-4-7-1z" fill="#e0447c" />
        </svg>
      </button>

      <div className="foot-cta reveal">
        <h2>{t("Ready to begin your journey?", "ጉዞዎን ለመጀመር ዝግጁ ነዎት?")}</h2>
        <Link className="btn btn--primary btn--lg" to="/create">{t("Create Your Profile", "ፕሮፋይልዎን ይፍጠሩ")}</Link>
      </div>
    </section>
  );
}
