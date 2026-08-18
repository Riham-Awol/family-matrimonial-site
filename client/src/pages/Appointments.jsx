import { useEffect, useState, useCallback } from "react";
import Avatar from "../components/Avatar.jsx";
import CourseChat from "../components/CourseChat.jsx";
import { useLang } from "../lib/i18n.jsx";
import { useToast } from "../state/toast.jsx";
import { redirectToPayPal } from "../lib/pay.js";
import { rainHearts } from "../lib/ui.js";
import API from "../lib/api.js";

function PersonChip({ p }) {
  return (
    <div className="appt__person">
      <Avatar entity={p} className="appt__av" />
      <div><b>{p.name}</b>{p.birthPlace && <small>📍 {p.birthPlace}</small>}</div>
    </div>
  );
}

const MATERIAL_ICON = { doc: "📄", slide: "📊", video: "🎬", link: "🔗" };

export default function Appointments() {
  const { t } = useLang();
  const { toast, errToast } = useToast();
  const [appts, setAppts] = useState([]);
  const [course, setCourse] = useState(null);
  const [cfg, setCfg] = useState(null);

  const load = useCallback(async () => {
    try { const { appointments } = await API.appointments(); setAppts(appointments); } catch (e) { errToast(e); }
    try { setCourse(await API.course()); } catch (e) { setCourse(null); }
    try { setCfg(await API.billingConfig()); } catch (e) { setCfg({ configured: false }); }
  }, [errToast]);
  useEffect(() => { load(); }, [load]);

  async function buy() {
    if (cfg && cfg.configured && cfg.paypalClientId) {
      try { await redirectToPayPal("course"); } catch (e) { errToast(e); }
    } else {
      try { await API.buyCourse(); toast("🎓 " + t("Course purchased — your matchmaker will set the Zoom classes.", "ኮርስ ተገዝቷል።")); rainHearts(); load(); }
      catch (e) { errToast(e); }
    }
  }

  const cur = course ? (course.currency === "USD" ? "$" : "") + course.price + (course.currency !== "USD" ? " " + course.currency : "") : "";

  // Couple course card: mirrors renderCoupleCourse states.
  function CourseCard() {
    if (!course || course.courses || !course.hasChoice) return null;
    const mm = course.matchmaker;
    if (course.course) {
      const c = course.course;
      return (
        <div className="course">
          <div className="course__head">🎓 {t("Guided course — active", "የተመራ ኮርስ — ንቁ")}</div>
          {mm && <div className="course__mm"><Avatar entity={mm} className="course__mmav" /><div><small>{t("Your matchmaker", "አገናኝዎ")}</small><b>{mm.name}</b></div></div>}
          {c.zoomLink
            ? <a className="btn btn--primary btn--sm" href={c.zoomLink} target="_blank" rel="noopener noreferrer">📺 {t("Join Zoom", "ዙም ተቀላቀል")}</a>
            : <p className="course__wait">{t("Your matchmaker will share the Zoom link soon.", "አገናኝዎ የዙም አገናኝ በቅርቡ ያጋራል።")}</p>}
          <div className="course__sched"><b>{t("Upcoming classes", "መጪ ክፍሎች")}:</b>
            <ul>{c.schedule.slice(0, 6).map((s, i) => <li key={i}>{new Date(s).toLocaleString([], { weekday: "short", month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })}</li>)}</ul>
          </div>
          {c.materials && c.materials.length > 0 && (
            <div className="mats"><div className="mats__head">📚 {t("Course materials", "የኮርስ ቁሳቁሶች")}</div>
              <ul className="mats__list">{c.materials.map((m) => <li className="mat" key={m.id}><a className="mat__link" href={m.url} target="_blank" rel="noopener noreferrer">{MATERIAL_ICON[m.kind] || "🔗"} {m.title}</a></li>)}</ul></div>
          )}
          {mm && <CourseChat otherId={mm.id} otherName={mm.name} />}
        </div>
      );
    }
    if (!course.eligible) {
      if (!mm) return null;
      return (
        <div className="course">
          <div className="course__mm"><Avatar entity={mm} className="course__mmav" /><div><small>{t("Your matchmaker", "አገናኝዎ")}</small><b>{mm.name}</b></div></div>
          <CourseChat otherId={mm.id} otherName={mm.name} />
        </div>
      );
    }
    // Eligible to buy
    return (
      <div className={"course" + (course.mandatory ? " course--required" : "")}>
        <div className="course__head">{course.mandatory ? "⚠ " + t("Guided course now required", "የተመራ ኮርስ አሁን ያስፈልጋል") : "🎓 " + t("Guided course — available anytime", "የተመራ ኮርስ — በማንኛውም ጊዜ ይገኛል")}</div>
        {mm && <div className="course__mm"><Avatar entity={mm} className="course__mmav" /><div><small>{t("Your matchmaker", "አገናኝዎ")}</small><b>{mm.name}</b></div></div>}
        <p className="course__sub">{t("Matchmaker-led Zoom classes with tips and guided conversation.", "በአገናኝ የሚመሩ የዙም ክፍሎች ከመመሪያ ውይይት ጋር።")}</p>
        <div className="course__price">{cur}</div>
        <div className="course__pay">
          <button className="btn btn--gold btn--full" onClick={buy}>
            {cfg && cfg.configured && cfg.paypalClientId ? "💳 " + t("Pay with PayPal", "በ PayPal ይክፈሉ") + " — " + cur : (course.mandatory ? t("Start required course", "ግዴታ ኮርስ ጀምር") : t("Buy course", "ኮርስ ግዛ"))}
          </button>
        </div>
        {mm && <CourseChat otherId={mm.id} otherName={mm.name} />}
      </div>
    );
  }

  return (
    <section className="view view--active" id="view-appointments">
      <div className="page__head">
        <h1>📅 {t("Your appointments", "ቀጠሮዎችዎ")}</h1>
        <p>{t("When a match is made, your matchmaker arranges an in-person meeting. Your scheduled meetings appear here.", "ተዛማጅ ሲፈጠር አገናኝዎ የአካል ግንኙነት ቀጠሮ ያዘጋጃል። የተያዙ ቀጠሮዎችዎ እዚህ ይታያሉ።")}</p>
      </div>
      <div id="courseSlot"><CourseCard /></div>
      <div id="apptsList" className="appts">
          {appts.length === 0 ? (
            <p className="empty" id="apptsEmpty">{t("No appointments yet. Once you choose a match, your matchmaker will set one.", "እስካሁን ቀጠሮ የለም። ተዛማጅ ሲመርጡ አገናኝዎ ያዘጋጃል።")}</p>
          ) : appts.map((a, i) => (
            <div className="appt" key={i}>
              <div className="appt__banner">
                <span className="appt__badge">✅ {a.auto ? t("Auto-scheduled", "በራስ-ሰር የተያዘ") : t("Confirmed", "የተረጋገጠ")}</span>
                <span className="appt__when">📅 {a.when}</span>
              </div>
              <div className="appt__pair"><PersonChip p={a.groom} /><span className="appt__amp">💍</span><PersonChip p={a.bride} /></div>
              <div className="appt__meta">
                <div><span className="appt__ic">📍</span> {a.place}</div>
                {a.note && <div><span className="appt__ic">📝</span> {a.note}</div>}
                <div className="appt__by">{t("Arranged by", "ያዘጋጀው")} <b>{a.matchmaker ? a.matchmaker.name : "—"}</b></div>
              </div>
            </div>
          ))}
        </div>
    </section>
  );
}
