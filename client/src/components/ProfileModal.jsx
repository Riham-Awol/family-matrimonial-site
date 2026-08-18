import { useEffect, useState, useCallback } from "react";
import Avatar from "./Avatar.jsx";
import { color } from "../lib/ui.js";
import { useLang } from "../lib/i18n.jsx";
import { useToast } from "../state/toast.jsx";
import { useConfirm } from "./ConfirmModal.jsx";
import { useAuth, roleOf } from "../state/auth.jsx";
import { rainHearts } from "../lib/ui.js";
import API from "../lib/api.js";

export default function ProfileModal({ profileId, hasChosen, onClose, onChanged }) {
  const { t } = useLang();
  const { toast, errToast } = useToast();
  const confirm = useConfirm();
  const { user } = useAuth();
  const [p, setP] = useState(null);

  const load = useCallback(async () => {
    try { const { profile } = await API.profile(profileId); setP(profile); }
    catch (e) { errToast(e); onClose(); }
  }, [profileId, errToast, onClose]);

  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    const onKey = (e) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => { document.removeEventListener("keydown", onKey); document.body.style.overflow = ""; };
  }, [onClose]);

  if (!p) return null;

  const canChoose = user && roleOf(user) !== "matchmaker" && !hasChosen && !p.isSelf
    && (p.matched || p.canSeeDetails || p.interestStatus === "accepted")
    && p.gender && p.gender !== user.gender;
  const iAmGroom = user && roleOf(user) === "groom";
  const fam = p.family || [];

  async function shortlist() {
    try { await API.toggleShortlist(p.id); await load(); onChanged && onChanged(); }
    catch (e) { errToast(e); }
  }
  async function sendInterest() {
    try { await API.sendInterest(p.id); toast(t("Request sent to ", "ጥያቄ ተልኳል ወደ ") + p.name.split(" ")[0] + "! 💕"); await load(); }
    catch (e) { errToast(e); }
  }
  async function accept() {
    try { await API.acceptInterest(p.id); toast(t("You accepted — they can now see your full profile.", "ተቀብለዋል።")); rainHearts(); await load(); onChanged && onChanged(); }
    catch (e) { errToast(e); }
  }
  async function decline() {
    try { await API.declineInterest(p.id); toast(t("Declined.", "አልተቀበሉም።")); await load(); onChanged && onChanged(); }
    catch (e) { errToast(e); }
  }
  async function choose() {
    const first = (p.name || "").split(" ")[0];
    const ok = await confirm({
      icon: "💍",
      title: t("Choose " + first + "?", first + "ን ይምረጡ?"),
      message: t("You'll be committed to each other exclusively, no one else can contact either of you, and your matchmaker will arrange an in-person meeting.",
        "እርስ በርስ ብቻ ትጣመዳላችሁ፣ አገናኛችሁም የአካል ግንኙነት ቀጠሮ ያዘጋጃል።"),
      confirmText: t("Yes, choose " + first, "አዎ፣ " + first + "ን ምረጥ"),
    });
    if (!ok) return;
    try {
      await API.choose(p.id);
      toast("💍 " + t("Chosen! Your matchmaker has been notified.", "ተመርጧል! አገናኝዎ ተነግሮታል።"));
      rainHearts(); onChanged && onChanged(); onClose();
    } catch (e) { errToast(e); }
  }

  return (
    <div id="profileModal" className="modal">
      <div className="modal__overlay" onClick={onClose}></div>
      <div className="modal__panel" id="modalPanel">
        <div className="mp__cover" style={{ background: color(p.color) }}>
          <Avatar entity={p} className="mp__avatar" />
          <button className="mp__close" onClick={onClose} aria-label="Close">×</button>
        </div>
        <div className="mp__body">
          <div className="mp__name">
            {p.name} {p.verified && <span className="pcard__verified" style={{ position: "static" }}>✓ {t("Verified", "የተረጋገጠ")}</span>}
          </div>
          <div className="mp__meta">{p.age} {t("yrs", "ዓመት")} · {p.gender === "Female" ? t("Bride", "ሙሽሪት") : t("Groom", "ሙሽራ")} · {p.city}</div>
          <p className="mp__about">{p.about || t("No description provided.", "መግለጫ አልተሰጠም።")}</p>
          <div className="mp__grid">
            <div className="mp__item"><span>{t("Profession", "ሙያ")}</span><b>{p.profession}</b></div>
            <div className="mp__item"><span>{t("Community", "ማህበረሰብ")}</span><b>{p.community || "—"}</b></div>
            <div className="mp__item"><span>{t("Location", "አድራሻ")}</span><b>{p.city}</b></div>
            <div className="mp__item"><span>{t("Age", "ዕድሜ")}</span><b>{p.age} {t("years", "ዓመት")}</b></div>
          </div>

          {p.canSeeDetails ? (
            <>
              {p.photos && p.photos.length > 0 && (
                <div className="mp__section">
                  <h4>{t("Gallery", "ማዕከል")}</h4>
                  <div className="mp__gallery">
                    {p.photos.map((u, i) => <div key={i} className="mp__gphoto" style={{ backgroundImage: `url('${u}')` }} />)}
                  </div>
                </div>
              )}
              {p.details && Object.keys(p.details).length > 0 && (
                <div className="mp__section">
                  <h4>{t("More details", "ተጨማሪ ዝርዝሮች")}</h4>
                  <div className="mp__grid">
                    {Object.entries(p.details)
                      .filter(([, v]) => v != null && v !== "" && !(Array.isArray(v) && !v.length))
                      .map(([k, v]) => (
                        <div key={k} className="mp__item"><span>{k}</span><b>{Array.isArray(v) ? v.join(", ") : String(v)}</b></div>
                      ))}
                  </div>
                </div>
              )}
              {fam.length > 0 && (
                <div className="mp__section">
                  <h4>{t("Family", "ቤተሰብ")} ({fam.length})</h4>
                  <div className="mp__chips">
                    {fam.map((m, i) => <span key={i} className="mp__chip">{m.name} · {m.relation}{m.profession ? " · " + m.profession : ""}</span>)}
                  </div>
                </div>
              )}
            </>
          ) : user && !p.isSelf ? (
            <div className="mp__locked">
              <div className="mp__locked-ic">🔒</div>
              <p>{p.interestStatus === "pending"
                ? t("Interest sent — you'll see the full profile once they accept.", "ፍላጎት ተልኳል — ሲቀበሉ ሙሉ ፕሮፋይሉን ያያሉ።")
                : t("Express interest to request the full profile. It unlocks when they accept.", "ሙሉ ፕሮፋይሉን ለማየት ፍላጎትዎን ይግለጹ።")}</p>
            </div>
          ) : null}

          <div className="mp__actions" id="mpActions">
            {!user ? (
              <button className="btn btn--primary" onClick={onClose}>{t("Sign in to connect", "ለመገናኘት ይግቡ")}</button>
            ) : p.isSelf ? (
              <span className="mp__self">{t("This is your profile.", "ይህ የእርስዎ ፕሮፋይል ነው።")}</span>
            ) : (
              <>
                {p.theyInterested === "pending" && (
                  <>
                    <button className="btn btn--primary btn--sm" onClick={accept}>✓ {t("Accept love", "ፍቅርን ተቀበል")}</button>
                    <button className="btn btn--ghost btn--sm" onClick={decline}>{t("Decline", "አትቀበል")}</button>
                  </>
                )}
                {canChoose && <button className="btn btn--gold" onClick={choose}>💍 {t("Choose", "ምረጥ")}</button>}
                {iAmGroom && !p.isSelf && (
                  hasChosen ? <button className="btn btn--outline" disabled>💍 {t("You've chosen someone", "አንድ ሰው መርጠዋል")}</button>
                    : p.interestStatus === "accepted" ? <button className="btn btn--outline" disabled>✓ {t("She accepted", "ተቀብላለች")}</button>
                    : p.interestStatus === "pending" ? <button className="btn btn--outline" disabled>⏳ {t("Awaiting reply", "ምላሽ በመጠበቅ ላይ")}</button>
                    : <button className="btn btn--outline" onClick={sendInterest}>💕 {t("Send request", "ጥያቄ ላክ")}</button>
                )}
                <button className={"heart-btn " + (p.shortlisted ? "active" : "")} onClick={shortlist} title={t("Add to favourites", "ወደ ተወዳጆች ጨምር")}>
                  {p.shortlisted ? "❤" : "♡"}
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
