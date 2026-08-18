import { useEffect, useState, useCallback } from "react";
import ProfileCard from "../components/ProfileCard.jsx";
import Avatar from "../components/Avatar.jsx";
import { useLang } from "../lib/i18n.jsx";
import { useToast } from "../state/toast.jsx";
import { useAppUI } from "../state/appui.jsx";
import { rainHearts, timeAgo } from "../lib/ui.js";
import API from "../lib/api.js";

export default function Requests() {
  const { t } = useLang();
  const { toast, errToast } = useToast();
  const { openProfile } = useAppUI();
  const [data, setData] = useState({ love: [], family: [] });

  const load = useCallback(async () => { try { setData(await API.requests()); } catch (e) { errToast(e); } }, [errToast]);
  useEffect(() => { load(); }, [load]);

  async function accept(id) { try { await API.acceptInterest(id); toast("🎉 " + t("You matched! Full profiles are now unlocked.", "ተዛምዷል! ሙሉ ፕሮፋይሎች ተከፍተዋል።")); rainHearts(); load(); } catch (e) { errToast(e); } }
  async function decline(id) { try { await API.declineInterest(id); toast(t("Declined.", "አልተቀበሉም።")); load(); } catch (e) { errToast(e); } }
  async function acceptFam(uid) { try { await API.acceptConnection(uid); toast(t("Connected! 🎉", "ተገናኝቷል! 🎉")); load(); } catch (e) { errToast(e); } }
  async function declineFam(uid) { try { await API.declineConnection(uid); load(); } catch (e) { errToast(e); } }

  const love = data.love || [], fam = data.family || [];
  const allEmpty = love.length + fam.length === 0;

  return (
    <section className="view view--active" id="view-requests">
      <div className="page__head">
        <h1>📨 {t("Requests", "ጥያቄዎች")}</h1>
        <p>{t("People who want to connect with you — accept a love interest to reveal your full profiles, or accept a family to link up.", "ከእርስዎ ጋር መገናኘት የሚፈልጉ ሰዎች — ሙሉ ፕሮፋይል ለመግለጥ ፍቅርን ይቀበሉ፣ ወይም ለመገናኘት ቤተሰብን ይቀበሉ።")}</p>
      </div>
      <div className="conn2">
        <div className="conn2__section">
          <h3 className="conn2__title"><span>💕 {t("Love requests", "የፍቅር ጥያቄዎች")}</span> <span className="pill">{love.length}</span></h3>
          <div className="profiles" id="reqLove">
            {love.map((p, i) => (
              <ProfileCard key={p.id} p={p} index={i} onOpen={openProfile}
                extra={<div className="pcard__likeacts">
                  <button className="btn btn--primary btn--sm" onClick={() => accept(p.id)}>✓ {t("Accept", "ተቀበል")}</button>
                  <button className="btn btn--ghost btn--sm" onClick={() => decline(p.id)}>{t("Decline", "አትቀበል")}</button>
                </div>} />
            ))}
          </div>
          {love.length === 0 && <p className="empty">{t("No love requests right now.", "አሁን የፍቅር ጥያቄ የለም።")}</p>}
        </div>

        <div className="conn2__section">
          <h3 className="conn2__title"><span>👪 {t("Family connection requests", "የቤተሰብ ግንኙነት ጥያቄዎች")}</span> <span className="pill">{fam.length}</span></h3>
          <div className="fam-grid" id="reqFam">
            {fam.map((f) => (
              <div className="fam-card" key={f.user.id}>
                <div className="fam-card__head">
                  <Avatar entity={f.user} className="fam-card__avatar" />
                  <div><div className="fam-card__name">{f.family}</div>
                    <div className="fam-card__meta">{f.user.name} · {f.user.city} · {f.familyCount} {t("members", "አባላት")}{f.at ? " · " + timeAgo(f.at) : ""}</div></div>
                </div>
                <div className="fam-card__foot">
                  <button className="btn btn--ghost btn--sm" onClick={() => openProfile(f.user.id)}>{t("View profile", "ፕሮፋይል ተመልከት")}</button>
                  <button className="btn btn--primary btn--sm" onClick={() => acceptFam(f.user.id)}>✓ {t("Accept", "ተቀበል")}</button>
                  <button className="btn btn--ghost btn--sm" onClick={() => declineFam(f.user.id)}>{t("Decline", "አትቀበል")}</button>
                </div>
              </div>
            ))}
          </div>
          {fam.length === 0 && <p className="empty">{t("No family connection requests right now.", "አሁን የቤተሰብ ግንኙነት ጥያቄ የለም።")}</p>}
        </div>

        {allEmpty && <p className="empty">🎉 {t("You're all caught up! No pending requests.", "ሁሉንም አጠናቅቀዋል! ምንም በመጠበቅ ላይ ያለ ጥያቄ የለም።")}</p>}
      </div>
    </section>
  );
}
