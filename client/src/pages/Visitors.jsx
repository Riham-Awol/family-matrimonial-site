import { useEffect, useState, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import ProfileCard from "../components/ProfileCard.jsx";
import { useLang } from "../lib/i18n.jsx";
import { useToast } from "../state/toast.jsx";
import { useAppUI } from "../state/appui.jsx";
import { color, timeAgo } from "../lib/ui.js";
import API from "../lib/api.js";

export default function Visitors() {
  const { t } = useLang();
  const { errToast } = useToast();
  const { openProfile } = useAppUI();
  const nav = useNavigate();
  const [data, setData] = useState(null);

  const load = useCallback(async () => {
    try { setData(await API.profileVisitors()); } catch (e) { errToast(e); }
  }, [errToast]);
  useEffect(() => { load(); }, [load]);

  if (!data) return <section className="view view--active" id="view-visitors"><div className="page__head"><h1>👀 {t("Who viewed your profile", "ፕሮፋይልዎን ማን ተመለከተ")}</h1></div><div className="motd__loading">…</div></section>;

  return (
    <section className="view view--active" id="view-visitors">
      <div className="page__head">
        <h1>👀 {t("Who viewed your profile", "ፕሮፋይልዎን ማን ተመለከተ")}</h1>
        <p>{t("See the members who recently checked out your profile.", "በቅርቡ ፕሮፋይልዎን የተመለከቱ አባላትን ይመልከቱ።")}</p>
      </div>
      {data.locked ? (
          <div className="vis-lock card">
            <div className="vis-lock__count">{data.count || 0}</div>
            <div className="vis-lock__label">{t("people viewed your profile", "ሰዎች ፕሮፋይልዎን ተመልክተዋል")}</div>
            <div className="vis-lock__row">
              {(data.preview || []).map((v, i) => <span key={i} className="vis-blur" style={{ background: color(v.color) }} />)}
              {Math.max(0, (data.count || 0) - (data.preview || []).length) > 0 && <span className="vis-blur vis-blur--more">+{(data.count || 0) - (data.preview || []).length}</span>}
            </div>
            <p className="vis-lock__note">{t("Upgrade to Premium to see exactly who's interested in you.", "ማንነታቸውን ለማየት ወደ ፕሪሚየም ያሳድጉ።")}</p>
            <button className="btn btn--primary" onClick={() => nav("/pricing")}>👑 {t("Unlock with Premium", "በፕሪሚየም ይክፈቱ")}</button>
          </div>
        ) : !data.visitors || !data.visitors.length ? (
          <p className="empty">{t("No visitors yet.", "እስካሁን ጎብኚ የለም።")}</p>
        ) : (
          <div className="profiles" id="visitorsGrid">
            {data.visitors.map((v, i) => (
              <ProfileCard key={v.id} p={v} index={i} onOpen={openProfile}
                extra={<div className="pcard__viewed">{v.isNew && <span className="pill pill--new">{t("New", "አዲስ")}</span>} {t("Viewed", "የተመለከተው")} {timeAgo(v.at)}</div>} />
            ))}
          </div>
        )}
    </section>
  );
}
