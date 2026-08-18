import { useEffect, useState, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import Avatar from "../components/Avatar.jsx";
import { useLang } from "../lib/i18n.jsx";
import { useToast } from "../state/toast.jsx";
import { useConfirm } from "../components/ConfirmModal.jsx";
import { useAuth } from "../state/auth.jsx";
import { rainHearts } from "../lib/ui.js";
import API from "../lib/api.js";

const WEEKDAYS = [["Sun", "እሁድ"], ["Mon", "ሰኞ"], ["Tue", "ማክሰ"], ["Wed", "ረቡዕ"], ["Thu", "ሐሙስ"], ["Fri", "ዓርብ"], ["Sat", "ቅዳሜ"]];

export default function Admin() {
  const { t } = useLang();
  const { toast, errToast } = useToast();
  const confirm = useConfirm();
  const { user, logout } = useAuth();
  const nav = useNavigate();
  const [sec, setSec] = useState("overview");
  const [stats, setStats] = useState(null);
  const [pay, setPay] = useState(null);
  const [mms, setMms] = useState([]);
  const [religions, setReligions] = useState([]);
  const [couples, setCouples] = useState([]);
  const [coupleMms, setCoupleMms] = useState([]);
  const [members, setMembers] = useState([]);
  const [q, setQ] = useState("");
  const [form, setForm] = useState({ name: "", email: "", religion: "", password: "" });

  const availText = useCallback((m) => {
    if (!m.availability || !m.availability.days || !m.availability.days.length) return t("no days set", "ቀናት አልተዘጋጁም");
    const days = m.availability.days.map((d) => t(WEEKDAYS[d][0], WEEKDAYS[d][1])).join(", ");
    return days + (m.availability.time ? " · " + m.availability.time : "") + (m.availability.place ? " · " + m.availability.place : "");
  }, [t]);

  const loadMembers = useCallback(async (query) => {
    try { const { members } = await API.adminMembers(query || ""); setMembers(members); } catch (e) {}
  }, []);

  const refresh = useCallback(async () => {
    try { setStats(await API.adminOverview()); } catch (e) {}
    try { setPay(await API.paypalStatus()); } catch (e) { setPay(null); }
    try { const r = await API.adminMatchmakers(); setMms(r.matchmakers); setReligions(r.religions || []); } catch (e) {}
    try { const r = await API.adminCouples(); setCouples(r.couples); setCoupleMms(r.matchmakers); } catch (e) {}
    loadMembers(q);
  }, [loadMembers, q]);

  useEffect(() => {
    if (user.role !== "admin") { nav("/"); return; }
    refresh();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { const id = setTimeout(() => loadMembers(q), 250); return () => clearTimeout(id); }, [q, loadMembers]);

  async function addMm(e) {
    e.preventDefault();
    try { await API.adminAddMatchmaker(form); setForm({ name: "", email: "", religion: "", password: "" }); toast(t("Matchmaker added.", "አገናኝ ተጨምሯል።")); refresh(); }
    catch (er) { errToast(er); }
  }
  async function removeMm(id) {
    const ok = await confirm({ danger: true, title: t("Remove this matchmaker?", "ይህን አገናኝ ያስወግዱ?"), confirmText: t("Remove", "አስወግድ") });
    if (!ok) return;
    try { await API.adminRemoveMatchmaker(id); refresh(); } catch (e) { errToast(e); }
  }
  async function assign(choiceId, matchmakerId) {
    try { await API.adminAssignMatchmaker(choiceId, matchmakerId); toast("💞 " + t("Updated — everyone notified.", "ተዘምኗል — ሁሉም ተነግሯቸዋል።")); refresh(); }
    catch (e) { errToast(e); }
  }
  async function toggleBoost(m) {
    try { if (m.boosted) await API.adminUnboost(m.id); else { await API.adminBoost(m.id); rainHearts(); } loadMembers(q); setStats(await API.adminOverview()); }
    catch (e) { errToast(e); }
  }
  async function doReset() {
    const ok = await confirm({
      danger: true, icon: "⚠",
      title: t("Reset all demo data?", "ሁሉንም የማሳያ ውሂብ ዳግም ማስጀመር?"),
      message: t("This deletes every account, couple, appointment and course and re-seeds fresh demo data. You'll be signed out.", "ይህ ሁሉንም ሰርዞ አዲሱን የማሳያ ውሂብ እንደገና ይዘራል። ከመለያዎ ይወጣሉ።"),
      confirmText: t("Reset everything", "ሁሉንም ዳግም አስጀምር"),
    });
    if (!ok) return;
    try { await API.reset(); toast("↻ " + t("Demo data reset — signing you out.", "የማሳያ ውሂብ ዳግም ተጀምሯል።")); setTimeout(() => { logout(); nav("/"); }, 900); }
    catch (e) { errToast(e); }
  }

  const tile = (n, label, subv) => (
    <div className="admin-stat" key={label}><b>{n}</b><span>{label}</span>{subv ? <em>{subv}</em> : null}</div>
  );
  const SECTIONS = [["overview", "📊", t("Overview", "አጠቃላይ እይታ")], ["couples", "💕", t("Couples", "ጥንዶች")], ["matchmakers", "🧑‍🤝‍🧑", t("Matchmakers", "አገናኞች")], ["members", "👥", t("Members", "አባላት")]];

  return (
    <section className="view view--active" id="view-admin">
      <div className="admin">
        <aside className="admin-side">
          <div className="admin-side__brand">🛠 <span>{t("Admin", "አስተዳዳሪ")}</span></div>
          <nav className="admin-side__nav">
            {SECTIONS.map(([id, icon, label]) => (
              <button key={id} className={"admin-side__link" + (sec === id ? " is-active" : "")} onClick={() => setSec(id)}>{icon} <span>{label}</span></button>
            ))}
          </nav>
        </aside>

        <div className="admin-main">
            {sec === "overview" && (
              <section className="admin-panel is-active" data-panel="overview">
                <div className="admin-panel__head admin-panel__head--row">
                  <h2>{t("Overview", "አጠቃላይ እይታ")}</h2>
                  <button className="btn btn--danger btn--sm" onClick={doReset}>↺ {t("Reset demo data", "የማሳያ ውሂብ ዳግም አስጀምር")}</button>
                </div>
                {pay && (
                  <div className={"pay-status " + (pay.auth === "ok" ? "pay-status--ok" : "pay-status--warn")}>
                    <b>{pay.auth === "ok" ? "✅ " + t("PayPal is live", "PayPal ስራ ላይ ነው") + " (" + pay.env + ")"
                      : pay.auth === "failed" ? "⚠ " + t("PayPal keys rejected", "የ PayPal ቁልፎች ተቀባይነት አላገኙም")
                      : "⚠ " + t("PayPal not configured — payments run in demo mode", "PayPal አልተዋቀረም — ክፍያዎች በማሳያ ሁነታ ናቸው")}</b>
                    {pay.hint && <span>{pay.hint}</span>}
                    {pay.error && <span className="pay-status__err">{pay.error}</span>}
                  </div>
                )}
                {stats && (
                  <div className="admin-stats">
                    {tile(stats.members, t("Members", "አባላት"), stats.verified + " " + t("verified", "የተረጋገጡ"))}
                    {tile(stats.pro, t("Pro members", "ፕሮ አባላት"), stats.plus + " " + t("Plus", "ፕላስ"))}
                    {tile(stats.boosted, t("Boosted", "የተጋሉ"))}
                    {tile(stats.matchmakers, t("Matchmakers", "አገናኞች"), stats.availableMatchmakers + " " + t("available", "ተገኝ"))}
                    {tile(stats.couples, t("Couples", "ጥንዶች"), stats.assignedCouples + " " + t("assigned", "የተመደቡ"))}
                    {tile(stats.scheduledCouples, t("Scheduled", "የተያዙ"), stats.waitingCouples + " " + t("waiting", "በመጠባበቅ"))}
                    {tile(stats.appointments, t("Appointments", "ቀጠሮዎች"))}
                    {tile(stats.courses, t("Courses", "ኮርሶች"))}
                  </div>
                )}
              </section>
            )}

            {sec === "couples" && (
              <section className="admin-panel is-active" data-panel="couples">
                <div className="admin-panel__head"><h2>{t("Couples & matchmakers", "ጥንዶችና አገናኞች")}</h2>
                  <p>{t("Assign each couple to an available matchmaker who runs their sessions.", "እያንዳንዱን ጥንድ ክፍለ ጊዜያቸውን ለሚያካሂድ ተገኝ አገናኝ መድብ።")}</p></div>
                <div className="admin-list" id="adminCouples">
                {couples.length === 0 ? <p className="empty">{t("No couples yet.", "እስካሁን ጥንዶች የሉም።")}</p> : couples.map((c) => (
                  <div className="admin-row admin-couple" key={c.id}>
                    <div className="admin-couple__pair"><Avatar entity={c.groom} className="admin-av" /><span className="admin-couple__amp">💞</span><Avatar entity={c.bride} className="admin-av" /></div>
                    <div className="admin-row__body">
                      <b>{c.groom.name} &amp; {c.bride.name} {c.priority && <span className="mm__prio">⭐ {t("Pro", "ፕሮ")}</span>}</b>
                      <small>{c.religion} · {c.appointment ? "✅ " + t("appointment set", "ቀጠሮ ተይዟል") : "⏳ " + t("waiting", "በመጠባበቅ")}{c.hasCourse ? " · 🎓 " + t("course", "ኮርስ") : ""}</small>
                      <small>{t("Matchmaker", "አገናኝ")}: {c.matchmaker ? c.matchmaker.name + (c.assignedExplicitly ? "" : " (" + t("default", "ነባሪ") + ")") : "—"}</small>
                    </div>
                    <div className="admin-couple__assign">
                      <label>{t("Assign", "መድብ")}</label>
                      <select value={c.matchmaker && c.assignedExplicitly ? c.matchmaker.id : ""} onChange={(e) => assign(c.id, e.target.value)}>
                        <option value="">{t("Auto (by religion)", "በራስ-ሰር (በሃይማኖት)")}</option>
                        {coupleMms.map((m) => <option key={m.id} value={m.id}>{m.name} · {m.religion} — {m.available ? t("available", "ተገኝ") : t("off", "ውጭ")} ({m.load})</option>)}
                      </select>
                    </div>
                  </div>
                ))}
                </div>
              </section>
            )}

            {sec === "matchmakers" && (
              <section className="admin-panel is-active" data-panel="matchmakers">
                <div className="admin-panel__head"><h2>{t("Matchmakers", "አገናኞች")}</h2>
                  <p>{t("The middlemen who teach and host the Zoom sessions.", "የዙም ክፍለ ጊዜዎችን የሚያስተምሩና የሚያስተናግዱ አገናኞች።")}</p></div>
                <form className="admin-mm-form" onSubmit={addMm}>
                  <input placeholder={t("Name", "ስም")} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
                  <input type="email" placeholder={t("Email", "ኢሜይል")} value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} required />
                  <input placeholder={t("Religion", "ሃይማኖት")} list="mmReligions" value={form.religion} onChange={(e) => setForm({ ...form, religion: e.target.value })} required />
                  <datalist id="mmReligions">{religions.map((r) => <option key={r} value={r} />)}</datalist>
                  <input type="password" placeholder={t("Password", "የይለፍ ቃል")} value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} required />
                  <button className="btn btn--primary btn--sm" type="submit">{t("Add matchmaker", "አገናኝ ጨምር")}</button>
                </form>
                <div className="admin-list" id="adminMmList">
                {mms.map((m) => (
                  <div className="admin-row" key={m.id}>
                    <Avatar entity={m} className="admin-av" />
                    <div className="admin-row__body">
                      <b>{m.name} {m.available ? <span className="pill pill--ok">● {t("Available", "ተገኝ")}</span> : <span className="pill pill--off">● {t("Off", "ውጭ")}</span>}</b>
                      <small>{m.religion} · {m.email}</small>
                      <small>{m.couples} {t("couples", "ጥንዶች")} · {m.waiting} {t("waiting", "በመጠባበቅ")} · {m.courses} {t("courses", "ኮርሶች")}</small>
                      <small className="admin-row__avail">📅 {availText(m)}</small>
                    </div>
                    <button className="btn btn--danger btn--sm" onClick={() => removeMm(m.id)}>{t("Remove", "አስወግድ")}</button>
                  </div>
                ))}
                </div>
              </section>
            )}

            {sec === "members" && (
              <section className="admin-panel is-active" data-panel="members">
                <div className="admin-panel__head"><h2>{t("Members", "አባላት")}</h2>
                  <p>{t("Search members and boost the ones you want to spotlight.", "አባላትን ይፈልጉ እና ማጉላት የሚፈልጓቸውን ያጉሉ።")}</p></div>
                <input type="search" className="admin-search" placeholder={t("Search members…", "አባላት ይፈልጉ…")} value={q} onChange={(e) => setQ(e.target.value)} />
                <div className="admin-list" id="adminMemList">
                {members.length === 0 ? <p className="empty">{t("No members found.", "አባል አልተገኘም።")}</p> : members.map((m) => (
                  <div className="admin-row" key={m.id}>
                    <Avatar entity={m} className="admin-av" />
                    <div className="admin-row__body">
                      <b>{m.name} {m.boosted && <span className="mm__prio">⚡ {t("Boosted", "ተጋልቷል")}</span>}</b>
                      <small>{m.gender || ""} · {m.religion || ""} · {m.city || ""} · {(m.tier || "free").toUpperCase()}</small>
                    </div>
                    <button className={"btn btn--sm " + (m.boosted ? "btn--ghost" : "btn--gold")} onClick={() => toggleBoost(m)}>
                      {m.boosted ? t("Unboost", "ማጉላት አቁም") : "⚡ " + t("Boost", "አጉላ")}
                    </button>
                  </div>
                ))}
                </div>
              </section>
            )}
        </div>
      </div>
    </section>
  );
}
