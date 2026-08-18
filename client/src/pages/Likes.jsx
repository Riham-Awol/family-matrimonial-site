import { useEffect, useState, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import ProfileCard from "../components/ProfileCard.jsx";
import { useLang } from "../lib/i18n.jsx";
import { useToast } from "../state/toast.jsx";
import { useAppUI } from "../state/appui.jsx";
import { color, rainHearts } from "../lib/ui.js";
import API from "../lib/api.js";

export default function Likes() {
  const { t } = useLang();
  const { toast, errToast } = useToast();
  const { openProfile } = useAppUI();
  const nav = useNavigate();
  const [data, setData] = useState(null);

  const load = useCallback(async () => {
    try { setData(await API.interestsReceived()); } catch (e) { errToast(e); }
  }, [errToast]);
  useEffect(() => { load(); }, [load]);

  async function accept(id) {
    try { await API.acceptInterest(id); toast("🎉 " + t("You matched! They can now see your full profile.", "ተዛምዷል!")); rainHearts(); load(); }
    catch (e) { errToast(e); }
  }
  async function decline(id) {
    try { await API.declineInterest(id); toast(t("Declined.", "አልተቀበሉም።")); load(); } catch (e) { errToast(e); }
  }

  if (!data) return <section className="view view--active" id="view-likes"><div className="page__head"><h1>💕 {t("Who likes you", "ማን ወደዳችሁ")}</h1></div><div className="motd__loading">…</div></section>;

  return (
    <section className="view view--active" id="view-likes">
      <div className="page__head">
        <h1>💕 {t("Who likes you", "ማን ወደዳችሁ")}</h1>
        <p>{t("Members who expressed interest in you — accept to reveal your full profile to each other.", "ፍላጎት የገለጹላችሁ አባላት — ሙሉ ፕሮፋይላችሁን ለመግለጥ ተቀበሉ።")}</p>
      </div>
      {data.locked ? (
          <div className="vis-lock card">
            <div className="vis-lock__count">{data.count || 0}</div>
            <div className="vis-lock__label">{t("people like you", "ሰዎች ወደውዎታል")}</div>
            <div className="vis-lock__row">
              {(data.preview || []).map((v, i) => <span key={i} className="vis-blur" style={{ background: color(v.color) }} />)}
              {Math.max(0, (data.count || 0) - (data.preview || []).length) > 0 && <span className="vis-blur vis-blur--more">+{(data.count || 0) - (data.preview || []).length}</span>}
            </div>
            <p className="vis-lock__note">{t("Upgrade to Premium to see who likes you — and accept them to match.", "ማን እንደወደዳችሁ ለማየትና ለመቀበል ወደ ፕሪሚየም ያሳድጉ።")}</p>
            <button className="btn btn--primary" onClick={() => nav("/pricing")}>👑 {t("Unlock with Premium", "በፕሪሚየም ይክፈቱ")}</button>
          </div>
        ) : !data.profiles || !data.profiles.length ? (
          <p className="empty">{t("No one has liked you yet.", "እስካሁን ማንም አልወደዳችሁም።")}</p>
        ) : (
          <div className="profiles" id="likesGrid">
            {data.profiles.map((p, i) => (
              <ProfileCard key={p.id} p={p} index={i} onOpen={openProfile}
                extra={
                  p.interestStatus === "pending" ? (
                    <div className="pcard__likeacts">
                      <button className="btn btn--primary btn--sm" onClick={() => accept(p.id)}>✓ {t("Accept", "ተቀበል")}</button>
                      <button className="btn btn--ghost btn--sm" onClick={() => decline(p.id)}>{t("Decline", "አትቀበል")}</button>
                    </div>
                  ) : (
                    <div className="pcard__viewed">
                      {p.interestStatus === "accepted" ? <><span className="pill pill--new">{t("Matched", "ተዛምዷል")}</span> {t("You accepted", "ተቀብለዋል")}</> : t("Declined", "አልተቀበሉም")}
                    </div>
                  )
                } />
            ))}
          </div>
        )}
    </section>
  );
}
