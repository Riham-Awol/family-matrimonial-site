import { useEffect, useState, useCallback } from "react";
import Avatar from "../components/Avatar.jsx";
import CourseChat from "../components/CourseChat.jsx";
import { CourseCard as MatchmakerCourseCard } from "./Matchmaker.jsx";
import { useLang } from "../lib/i18n.jsx";
import { useToast } from "../state/toast.jsx";
import { useAuth } from "../state/auth.jsx";
import { redirectToPayPal } from "../lib/pay.js";
import { rainHearts } from "../lib/ui.js";
import API from "../lib/api.js";

const MATERIAL_ICON = { doc: "📄", slide: "📊", video: "🎬", link: "🔗" };

// The member (groom/bride) view of the guided course: buy, join, schedule,
// materials and chat with the matchmaker — the single home for everything course.
function MemberCourse({ course, cfg, onReload }) {
  const { t } = useLang();
  const { toast, errToast } = useToast();
  const cur = course ? (course.currency === "USD" ? "$" : "") + course.price + (course.currency !== "USD" ? " " + course.currency : "") : "";

  async function buy() {
    if (cfg && cfg.configured && cfg.paypalClientId) {
      try { await redirectToPayPal("course"); } catch (e) { errToast(e); }
    } else {
      try { await API.buyCourse(); toast("🎓 " + t("Course purchased — your matchmaker will set the Zoom classes.", "ኮርስ ተገዝቷል።")); rainHearts(); onReload(); }
      catch (e) { errToast(e); }
    }
  }

  if (!course || !course.hasChoice) {
    return <p className="empty">{t("Guided courses unlock once you've chosen a match. Choose someone from your matches to get started.", "የተመሩ ኮርሶች ተዛማጅ ከመረጡ በኋላ ይከፈታሉ።")}</p>;
  }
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
    if (!mm) return <p className="empty">{t("Your matchmaker will be assigned soon.", "አገናኝዎ በቅርቡ ይመደባል።")}</p>;
    return (
      <div className="course">
        <div className="course__mm"><Avatar entity={mm} className="course__mmav" /><div><small>{t("Your matchmaker", "አገናኝዎ")}</small><b>{mm.name}</b></div></div>
        <CourseChat otherId={mm.id} otherName={mm.name} />
      </div>
    );
  }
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

export default function Courses() {
  const { t } = useLang();
  const { errToast } = useToast();
  const { user } = useAuth();
  const [course, setCourse] = useState(null);
  const [cfg, setCfg] = useState(null);
  const [loaded, setLoaded] = useState(false);
  const isMatchmaker = user && user.role === "matchmaker";

  const load = useCallback(async () => {
    try { setCourse(await API.course()); } catch (e) { setCourse(null); }
    try { setCfg(await API.billingConfig()); } catch (e) { setCfg({ configured: false }); }
    setLoaded(true);
  }, []);
  useEffect(() => { load(); }, [load]);

  return (
    <section className="view view--active" id="view-courses">
      <div className="page__head">
        <h1>🎓 {t("Courses", "ኮርሶች")}</h1>
        <p>{isMatchmaker
          ? t("Manage the guided Zoom courses for your couples — schedule sessions, share the Zoom link and upload materials.", "ለጥንዶችዎ የተመሩ የዙም ኮርሶችን ያስተዳድሩ።")
          : t("Everything about your guided course lives here — buy it, join the Zoom classes, see the schedule and materials, and chat with your matchmaker.", "ስለ የተመራ ኮርስዎ ሁሉም ነገር እዚህ ነው።")}</p>
      </div>
      {!loaded ? <div className="motd__loading">…</div> : isMatchmaker ? (
        <div id="mmCourses">
          {(course && course.courses && course.courses.length > 0) ? (
            course.courses.map((c) => <MatchmakerCourseCard key={c.id} c={c} onReload={load} />)
          ) : (
            <p className="empty">{t("No active courses yet. When a couple buys the guided course it appears here.", "እስካሁን ንቁ ኮርስ የለም።")}</p>
          )}
        </div>
      ) : (
        <MemberCourse course={course} cfg={cfg} onReload={load} />
      )}
    </section>
  );
}
