import { useEffect, useState, useCallback } from "react";
import ProfileCard from "../components/ProfileCard.jsx";
import { useLang } from "../lib/i18n.jsx";
import { useToast } from "../state/toast.jsx";
import { useAppUI } from "../state/appui.jsx";
import API from "../lib/api.js";

export default function MyMatch() {
  const { t } = useLang();
  const { errToast } = useToast();
  const { openProfile } = useAppUI();
  const [matches, setMatches] = useState([]);
  const [loaded, setLoaded] = useState(false);

  const load = useCallback(async () => {
    try { const { matches } = await API.matches(); setMatches(matches); } catch (e) { errToast(e); }
    finally { setLoaded(true); }
  }, [errToast]);
  useEffect(() => { load(); }, [load]);

  return (
    <section className="view view--active" id="view-mymatch">
      <div className="page__head">
        <h1>{t("My Match", "የኔ ተዛማጅ")}</h1>
        <p>{t("Tell us what matters to you and we'll rank your most compatible profiles.", "ለእርስዎ ምን አስፈላጊ እንደሆነ ይንገሩን፣ በጣም የሚስማሙ ፕሮፋይሎችዎን እናደራድራለን።")}</p>
      </div>
      <div className="match__layout match__layout--noform" id="matchLayout">
        <div className="match__results">
          <div className="match__meta"><h3 id="matchCount">{t("Your top matches", "የላቁ ተዛማጆችዎ")} ({matches.length})</h3></div>
          <div className="profiles" id="matchGrid">
            {matches.map((p, i) => <ProfileCard key={p.id} p={p} index={i} onOpen={openProfile} />)}
          </div>
          {loaded && matches.length === 0 && (
            <p className="empty" id="matchEmpty">{t("No matches yet. Adjust your preferences to widen the search.", "እስካሁን ተዛማጅ የለም። ፍለጋውን ለማስፋት ምርጫዎችዎን ያስተካክሉ።")}</p>
          )}
        </div>
      </div>
    </section>
  );
}
