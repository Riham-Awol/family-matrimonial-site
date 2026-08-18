import { useEffect, useState, useCallback, useRef } from "react";
import { useNavigate } from "react-router-dom";
import ProfileCard from "../components/ProfileCard.jsx";
import { useLang } from "../lib/i18n.jsx";
import { useToast } from "../state/toast.jsx";
import { useAppUI } from "../state/appui.jsx";
import API from "../lib/api.js";

export default function MatchOfDay() {
  const { t } = useLang();
  const { errToast } = useToast();
  const { openProfile } = useAppUI();
  const nav = useNavigate();
  const [state, setState] = useState({ loading: true });
  const [countdown, setCountdown] = useState("");
  const timer = useRef(null);

  const load = useCallback(async () => {
    setState({ loading: true });
    try { const { match, resetAt, locked } = await API.matchOfTheDay(); setState({ loading: false, match, resetAt, locked }); }
    catch (e) { errToast(e); setState({ loading: false }); }
  }, [errToast]);
  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    clearInterval(timer.current);
    if (!state.resetAt) return;
    const target = new Date(state.resetAt).getTime();
    const tick = () => {
      let d = Math.max(0, Math.floor((target - Date.now()) / 1000));
      if (d <= 0) { clearInterval(timer.current); load(); return; }
      const h = String(Math.floor(d / 3600)).padStart(2, "0");
      const m = String(Math.floor((d % 3600) / 60)).padStart(2, "0");
      const s = String(d % 60).padStart(2, "0");
      setCountdown(`${h}:${m}:${s}`);
    };
    tick(); timer.current = setInterval(tick, 1000);
    return () => clearInterval(timer.current);
  }, [state.resetAt, load]);

  return (
    <section className="view view--active" id="view-motd">
      <div className="page__head">
        <h1>💘 {t("Match of the Day", "የዕለቱ ተዛማጅ")}</h1>
        <p>{t("Every day we hand-pick one specially compatible member just for you. Come back tomorrow for a new one!", "በየቀኑ ለእርስዎ ተስማሚ የሆነ አንድ አባል እንመርጣለን። ነገ ለአዲስ ተመለሱ!")}</p>
      </div>
      <div className="motd">
        {state.resetAt && !state.locked && state.match && (
          <div className="motd__countdown"><span>{t("Next match in", "ቀጣይ ተዛማጅ በ")}</span> <b>{countdown}</b></div>
        )}
        <div className="motd__stage">
          {state.loading ? (
            <div className="motd__loading">💘 {t("Finding your match…", "ተዛማጅዎን በማግኘት ላይ…")}</div>
          ) : state.locked ? (
            <div className="course">
              <div className="course__head">⭐ {t("Match of the Day is a Pro feature", "የዕለቱ ተዛማጅ የፕሮ አገልግሎት ነው")}</div>
              <p className="course__sub">{t("Upgrade to Pro to get a hand-picked match every day.", "በየቀኑ የተመረጠ ተዛማጅ ለማግኘት ወደ ፕሮ ያሳድጉ።")}</p>
              <button className="btn btn--gold" onClick={() => nav("/pricing")}>{t("See Pro plan", "የፕሮ ዕቅድ ይመልከቱ")}</button>
            </div>
          ) : state.match ? (
            <ProfileCard p={state.match} index={0} onOpen={openProfile} />
          ) : null}
        </div>
        {!state.loading && !state.locked && !state.match && (
          <p className="empty">{t("No match available yet — complete your profile and preferences to unlock your daily match!", "እስካሁን ተዛማጅ የለም — የዕለት ተዛማጅዎን ለመክፈት ፕሮፋይልዎንና ምርጫዎችዎን ያሟሉ!")}</p>
        )}
      </div>
    </section>
  );
}
