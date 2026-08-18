import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useLang } from "../lib/i18n.jsx";
import { useToast } from "../state/toast.jsx";
import { useConfirm } from "../components/ConfirmModal.jsx";
import { useAuth } from "../state/auth.jsx";
import { AVATAR_COLORS } from "../lib/ui.js";
import API from "../lib/api.js";

export default function Account() {
  const { t } = useLang();
  const { toast, errToast } = useToast();
  const confirm = useConfirm();
  const { user, setUser, logout } = useAuth();
  const nav = useNavigate();
  const [f, setF] = useState({
    name: user.name || "", age: user.age || "", gender: user.gender || "Female",
    profession: user.profession || "", city: user.city || "", community: user.community || "", about: user.about || "",
  });
  const [color, setColor] = useState(user.color || 0);
  const [photo, setPhoto] = useState(user.photo || null);
  const set = (k) => (e) => setF((s) => ({ ...s, [k]: e.target.value }));

  async function onPhoto(e) {
    const file = e.target.files[0]; if (!file) return;
    try { const { url } = await API.upload(file); setPhoto(url); } catch (err) { errToast(err); }
  }
  // Verify via national-ID photo (Premium). The ID is stored privately and
  // never shown in any profile — the server only flips the verified flag.
  async function verifyId(e) {
    const file = e.target.files[0]; if (!file) return;
    try {
      const { url } = await API.upload(file);
      const { user: u } = await API.verify(url);
      setUser(u);
      toast("✓ " + t("Your profile is now verified!", "ፕሮፋይልዎ አሁን ተረጋግጧል!"));
    } catch (err) {
      if (/premium|upgrade/i.test(err.message)) { errToast(err); nav("/pricing"); }
      else errToast(err);
    }
  }
  const canVerify = !!(user.isPro || user.plan === "premium" || user.tier === "pro");
  async function save(e) {
    e.preventDefault();
    try {
      const { user: u } = await API.updateMe({ ...f, color, photo, photos: user.photos || [] });
      setUser(u);
      toast(t("Profile updated ", "ፕሮፋይል ተዘምኗል ") + "✨");
    } catch (err) { errToast(err); }
  }
  async function del() {
    const ok = await confirm({
      danger: true, icon: "⚠",
      title: t("Delete your profile?", "ፕሮፋይልዎን ይሰርዙ?"),
      message: t("This removes your account, family, connections and messages. This cannot be undone.", "ይህ መለያዎን፣ ቤተሰብዎን፣ ግንኙነቶችንና መልእክቶችን ያስወግዳል። ሊቀለበስ አይችልም።"),
      confirmText: t("Delete permanently", "እስከመጨረሻው ሰርዝ"),
    });
    if (!ok) return;
    try { await API.deleteMe(); logout(); toast(t("Your profile has been deleted.", "ፕሮፋይልዎ ተሰርዟል።")); nav("/"); }
    catch (err) { errToast(err); }
  }

  return (
    <section className="view view--active" id="view-account">
      <div className="page__head">
        <h1>{t("Edit your profile", "ፕሮፋይልዎን ያስተካክሉ")}</h1>
        <p>{t("Update your details, photo and preferences.", "ዝርዝሮችዎን፣ ፎቶዎንና ምርጫዎችዎን ያዘምኑ።")}</p>
      </div>
      <div className="account-wrap">
        <form className="card form" onSubmit={save}>
          <div className="field-row">
            <div className="field"><label>{t("Full name", "ሙሉ ስም")}</label><input value={f.name} onChange={set("name")} required /></div>
            <div className="field"><label>{t("Age", "ዕድሜ")}</label><input type="number" value={f.age} onChange={set("age")} /></div>
          </div>
          <div className="field-row">
            <div className="field"><label>{t("Registering as", "የሚመዘገቡት እንደ")}</label>
              <select value={f.gender} onChange={set("gender")}><option value="Female">{t("Bride", "ሙሽሪት")}</option><option value="Male">{t("Groom", "ሙሽራ")}</option></select></div>
            <div className="field"><label>{t("Profession", "ሙያ")}</label><input value={f.profession} onChange={set("profession")} /></div>
          </div>
          <div className="field-row">
            <div className="field"><label>{t("City", "ከተማ")}</label><input value={f.city} onChange={set("city")} /></div>
            <div className="field"><label>{t("Community", "ማህበረሰብ")}</label><input value={f.community} onChange={set("community")} /></div>
          </div>
          <div className="field"><label>{t("About you", "ስለ እርስዎ")}</label><textarea rows="3" value={f.about} onChange={set("about")} /></div>
          <div className="field"><label>{t("Avatar accent", "የምስል ቀለም")}</label>
            <div className="swatches">
              {AVATAR_COLORS.map((c, i) => <button type="button" key={i} className={"swatch" + (i === color ? " active" : "")} style={{ background: c }} onClick={() => setColor(i)} />)}
            </div>
          </div>
          <div className="field"><label>{t("Photo", "ፎቶ")}</label><input type="file" accept="image/*" onChange={onPhoto} />
            {photo && <img src={photo} alt="" style={{ width: 64, height: 64, borderRadius: "50%", objectFit: "cover", marginTop: 8 }} />}</div>
          <button className="btn btn--primary btn--full" type="submit">{t("Save Changes", "ለውጦችን አስቀምጥ")}</button>

          <div className="verify-box" id="verifyBox">
            <div className="verify-box__head">
              <span className="verify-box__ic">🛡️</span>
              <div>
                <b>{t("Verify your profile", "ፕሮፋይልዎን ያረጋግጡ")}</b>
                <small>{t("Upload a photo of your national ID to earn a verified badge (Premium). Your ID is kept private and never shown to anyone.", "የተረጋገጠ ምልክት ለማግኘት የብሔራዊ መታወቂያዎን ፎቶ ይስቀሉ (ፕሪሚየም)። መታወቂያዎ በሚስጥር ይጠበቃል፣ ለማንም ፈጽሞ አይታይም።")}</small>
              </div>
            </div>
            <div className="verify-box__actions" id="verifyActions">
              {user.verified ? (
                <span className="verify-ok">✓ {t("Verified", "የተረጋገጠ")}</span>
              ) : !canVerify ? (
                <button type="button" className="btn btn--ghost btn--sm" onClick={() => nav("/pricing")}>👑 {t("Upgrade to verify", "ለማረጋገጥ ያሳድጉ")}</button>
              ) : (
                <label className="btn btn--outline btn--sm">📷 {t("Upload ID photo", "የመታወቂያ ፎቶ ይስቀሉ")}<input type="file" accept="image/*" hidden onChange={verifyId} /></label>
              )}
            </div>
          </div>

          <div className="editp__danger">
            <div><b>{t("Delete profile", "ፕሮፋይል ሰርዝ")}</b><small>{t("Permanently remove your account, family, connections and messages.", "መለያዎን፣ ቤተሰብዎን፣ ግንኙነቶችዎን እና መልዕክቶችዎን በቋሚነት ያስወግዳል።")}</small></div>
            <button className="btn btn--danger btn--sm" type="button" onClick={del}>{t("Delete", "ሰርዝ")}</button>
          </div>
        </form>
      </div>
    </section>
  );
}
