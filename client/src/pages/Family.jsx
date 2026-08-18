import { useEffect, useState, useCallback } from "react";
import Avatar from "../components/Avatar.jsx";
import FamilyTree from "../components/FamilyTree.jsx";
import { useLang } from "../lib/i18n.jsx";
import { useToast } from "../state/toast.jsx";
import { useAuth } from "../state/auth.jsx";
import API from "../lib/api.js";

const RELATIONS = ["Father", "Mother", "Brother", "Sister", "Grandfather", "Grandmother", "Uncle", "Aunt", "Cousin", "Spouse", "Other"];

export default function Family() {
  const { t } = useLang();
  const { toast, errToast } = useToast();
  const { user } = useAuth();
  const [members, setMembers] = useState([]);
  const [f, setF] = useState({ name: "", relation: "", age: "", profession: "", company: "", city: "", contact: "", notes: "" });
  const [photo, setPhoto] = useState(null);
  const set = (k) => (e) => setF((s) => ({ ...s, [k]: e.target.value }));

  const load = useCallback(async () => {
    try { const { members } = await API.family(); setMembers(members); } catch (e) { errToast(e); }
  }, [errToast]);
  useEffect(() => { load(); }, [load]);

  async function onPhoto(e) {
    const file = e.target.files[0]; if (!file) return;
    try { const { url } = await API.upload(file); setPhoto(url); } catch (err) { errToast(err); }
  }
  async function add(e) {
    e.preventDefault();
    try {
      await API.addFamily({ ...f, photo });
      setF({ name: "", relation: "", age: "", profession: "", company: "", city: "", contact: "", notes: "" });
      setPhoto(null); await load();
      toast(t("Family member added 👪", "የቤተሰብ አባል ታክሏል 👪"));
    } catch (err) { errToast(err); }
  }
  async function del(id) {
    try { await API.deleteFamily(id); await load(); toast(t("Family member removed", "የቤተሰብ አባል ተወግዷል")); } catch (err) { errToast(err); }
  }

  const surname = user.name.split(" ").slice(-1)[0];

  return (
    <section className="view view--active" id="view-family">
      <div className="page__head">
        <h1>{t("My Family", "ቤተሰቤ")}</h1>
        <p>{t("Add your family members, their professions, photos and details. A complete family builds trust.", "የቤተሰብዎን አባላት ከሙያቸው፣ ፎቶቻቸውና ዝርዝሮቻቸው ጋር ያክሉ። ሙሉ ቤተሰብ መተማመንን ይገነባል።")}</p>
      </div>
      <div className="family__layout" id="familyLayout">
        <form className="card form" onSubmit={add}>
          <h3 className="form__title">{t("Add a family member", "የቤተሰብ አባል ያክሉ")}</h3>
          <div className="photofield">
            <div className="photofield__preview" id="fmPhotoPreview" style={photo ? { backgroundImage: `url('${photo}')`, backgroundSize: "cover" } : undefined}>{photo ? "" : "👤"}</div>
            <div>
              <label className="btn btn--ghost btn--sm"><span>{t("Upload photo", "ፎቶ ይስቀሉ")}</span><input type="file" accept="image/*" hidden onChange={onPhoto} /></label>
              <small className="photofield__hint">{t("JPG/PNG, up to 4MB", "JPG/PNG፣ እስከ 4MB")}</small>
            </div>
          </div>
          <div className="field"><label>{t("Full name", "ሙሉ ስም")}</label><input type="text" value={f.name} onChange={set("name")} required placeholder={t("e.g. Anita Sharma", "ለምሳሌ አበበ ከበደ")} /></div>
          <div className="field-row">
            <div className="field"><label>{t("Relation", "ዝምድና")}</label>
              <select value={f.relation} onChange={set("relation")} required>
                <option value="">{t("Select", "ይምረጡ")}</option>
                {RELATIONS.map((r) => <option key={r} value={r}>{r}</option>)}
              </select></div>
            <div className="field"><label>{t("Age", "ዕድሜ")}</label><input type="number" min="0" max="120" value={f.age} onChange={set("age")} placeholder="54" /></div>
          </div>
          <div className="field-row">
            <div className="field"><label>{t("Profession", "ሙያ")}</label><input type="text" value={f.profession} onChange={set("profession")} placeholder={t("Doctor", "ሐኪም")} /></div>
            <div className="field"><label>{t("Company / Org", "ድርጅት")}</label><input type="text" value={f.company} onChange={set("company")} placeholder={t("City Hospital", "የከተማ ሆስፒታል")} /></div>
          </div>
          <div className="field-row">
            <div className="field"><label>{t("City", "ከተማ")}</label><input type="text" value={f.city} onChange={set("city")} placeholder={t("Addis Ababa", "አዲስ አበባ")} /></div>
            <div className="field"><label>{t("Contact", "አድራሻ/ስልክ")}</label><input type="text" value={f.contact} onChange={set("contact")} placeholder={t("Phone or email", "ስልክ ወይም ኢሜይል")} /></div>
          </div>
          <div className="field"><label>{t("Notes", "ማስታወሻ")}</label><textarea rows="2" value={f.notes} onChange={set("notes")} placeholder={t("Anything else worth sharing...", "ሌላ ማካፈል የሚፈልጉት...")} /></div>
          <button type="submit" className="btn btn--primary btn--full">+ {t("Add Member", "አባል ጨምር")}</button>
        </form>
        <div className="family__list">
          <div className="family__meta"><h3 id="familyName">{t("The ", "የ") + surname + t(" Family", " ቤተሰብ")}</h3></div>
          <div className="famtree" id="famTree">
            {members.length > 0 && <FamilyTree members={members} selfName={user.name} selfEntity={user} />}
          </div>
          <div className="members" id="membersGrid">
            {members.map((m, i) => (
              <div className="member" key={m.id} style={{ animationDelay: i * 45 + "ms" }}>
                <button className="del-btn" title="Remove" onClick={() => del(m.id)}>×</button>
                <div className="member__head"><Avatar entity={m} className="member__avatar" /><div><div className="member__name">{m.name}</div><div className="member__relation">{m.relation}</div></div></div>
                <div className="member__rows">
                  {m.profession && <span><b>{t("Profession", "ሙያ")}:</b> {m.profession}</span>}
                  {m.company && <span><b>{t("Works at", "የሚሠራበት")}:</b> {m.company}</span>}
                  {m.city && <span><b>{t("City", "ከተማ")}:</b> {m.city}</span>}
                  {m.age && <span><b>{t("Age", "ዕድሜ")}:</b> {m.age}</span>}
                  {m.contact && <span><b>{t("Contact", "አድራሻ")}:</b> {m.contact}</span>}
                </div>
                {m.notes && <div className="member__notes">“{m.notes}”</div>}
              </div>
            ))}
          </div>
          {members.length === 0 && <p className="empty" id="membersEmpty">{t("No family members yet. Add your first one on the left!", "እስካሁን የቤተሰብ አባል የለም። የመጀመሪያውን በግራ በኩል ያክሉ!")}</p>}
        </div>
      </div>
    </section>
  );
}
