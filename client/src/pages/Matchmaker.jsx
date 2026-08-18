import { useEffect, useState, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import Avatar from "../components/Avatar.jsx";
import CourseChat from "../components/CourseChat.jsx";
import { useLang } from "../lib/i18n.jsx";
import { useToast } from "../state/toast.jsx";
import { useAuth } from "../state/auth.jsx";
import API from "../lib/api.js";

const WEEKDAYS = [["Sun", "እሁድ"], ["Mon", "ሰኞ"], ["Tue", "ማክሰ"], ["Wed", "ረቡዕ"], ["Thu", "ሐሙስ"], ["Fri", "ዓርብ"], ["Sat", "ቅዳሜ"]];
const MATERIAL_KINDS = [["doc", ["Document", "ሰነድ"]], ["slide", ["Slides", "ስላይዶች"]], ["video", ["Video", "ቪዲዮ"]], ["link", ["Link", "አገናኝ"]]];
const MATERIAL_ICON = { doc: "📄", slide: "📊", video: "🎬", link: "🔗" };
const isoToLocal = (iso) => { const d = new Date(iso); if (isNaN(d.getTime())) return ""; const p = (n) => String(n).padStart(2, "0"); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`; };

function PersonChip({ p }) {
  return <div className="appt__person"><Avatar entity={p} className="appt__av" /><div><b>{p.name}</b>{p.birthPlace && <small>📍 {p.birthPlace}</small>}</div></div>;
}

function Scheduler({ availability, waiting, onReload }) {
  const { t } = useLang();
  const { toast, errToast } = useToast();
  const av = availability || { days: [], time: "15:00", place: "", available: true };
  const [days, setDays] = useState(av.days || []);
  const [time, setTime] = useState(av.time || "15:00");
  const [place, setPlace] = useState(av.place || "");
  const [available, setAvailable] = useState(av.available !== false);

  const toggleDay = (i) => setDays((d) => (d.includes(i) ? d.filter((x) => x !== i) : [...d, i]));
  const collect = () => ({ days, time, place: place.trim(), available });

  async function save() { try { await API.setAvailability(collect()); toast(t("Availability saved.", "ተገኝነት ተቀምጧል።")); } catch (e) { errToast(e); } }
  async function run() {
    try { await API.setAvailability(collect()); const { scheduled } = await API.autoSchedule();
      toast("⚡ " + (scheduled ? t("Scheduled " + scheduled + " couple(s).", scheduled + " ጥንድ ተይዟል።") : t("No couples waiting.", "የሚጠብቁ ጥንዶች የሉም።"))); onReload(); }
    catch (e) { errToast(e); }
  }

  return (
    <div className="sched">
      <div className="sched__head">📅 {t("Smart scheduling", "ብልጥ መርሐ ግብር")}</div>
      <label className="sched__toggle"><input type="checkbox" checked={available} onChange={(e) => setAvailable(e.target.checked)} /> <span>{t("I'm available to take couples", "ጥንዶችን ለመቀበል ተገኝ ነኝ")}</span></label>
      <p className="sched__sub">{t("Pick the weekdays you hold sessions. Auto-schedule assigns waiting couples by priority (Pro first).", "ክፍለ ጊዜ የሚይዙባቸውን ቀናት ይምረጡ።")}</p>
      <div className="sched__days">
        {WEEKDAYS.map((d, i) => (
          <label className="sched__day" key={i}><input type="checkbox" checked={days.includes(i)} onChange={() => toggleDay(i)} /> {t(d[0], d[1])}</label>
        ))}
      </div>
      <div className="sched__row">
        <label>{t("Time", "ሰዓት")} <input type="time" value={time} onChange={(e) => setTime(e.target.value)} /></label>
        <input type="text" placeholder={t("Place (e.g. Family office, Bole)", "ቦታ")} value={place} onChange={(e) => setPlace(e.target.value)} />
      </div>
      <div className="sched__actions">
        <button className="btn btn--ghost btn--sm" onClick={save}>{t("Save availability", "ተገኝነት አስቀምጥ")}</button>
        <button className="btn btn--primary btn--sm" onClick={run}>⚡ {t("Auto-schedule", "በራስ-ሰር አስይዝ")} {waiting ? "(" + waiting + ")" : ""}</button>
      </div>
    </div>
  );
}

function CoupleCard({ c, onReload }) {
  const { t } = useLang();
  const { toast, errToast } = useToast();
  const a = c.appointment;
  const [when, setWhen] = useState(a ? a.when : "");
  const [place, setPlace] = useState(a ? a.place : "");
  const [note, setNote] = useState(a ? a.note || "" : "");

  async function submit(e) {
    e.preventDefault();
    try { await API.createAppointment({ choiceId: c.id, when: when.trim(), place: place.trim(), note: note.trim() });
      toast("📅 " + t("Appointment set — both people have been notified.", "ቀጠሮ ተይዟል — ሁለቱም ተነግሯቸዋል።")); onReload(); }
    catch (er) { errToast(er); }
  }
  return (
    <div className={"mm__card" + (a ? " mm__card--done" : "")}>
      {c.priority && <span className="mm__prio">⭐ {t("Priority (Pro)", "ቅድሚያ (ፕሮ)")}</span>}
      <div className="appt__pair"><PersonChip p={c.groom} /><span className="appt__amp">💍</span><PersonChip p={c.bride} /></div>
      {a && <div className="mm__done">✅ {t("Appointment set:", "ቀጠሮ ተይዟል፡")} <b>{a.when}</b> · {a.place}{a.auto ? <> · <span className="mm__auto">{t("auto", "በራስ-ሰር")}</span></> : null}</div>}
      <form className="mm__form" onSubmit={submit}>
        <input type="text" placeholder={t("Date & time (e.g. Sat 15 Aug, 3 PM)", "ቀንና ሰዓት")} value={when} onChange={(e) => setWhen(e.target.value)} required />
        <input type="text" placeholder={t("Place (e.g. Family office)", "ቦታ")} value={place} onChange={(e) => setPlace(e.target.value)} required />
        <input type="text" placeholder={t("Note (optional)", "ማስታወሻ (አማራጭ)")} value={note} onChange={(e) => setNote(e.target.value)} />
        <button type="submit" className="btn btn--primary btn--sm">{a ? t("Update appointment", "ቀጠሮ አዘምን") : t("Set appointment", "ቀጠሮ ያዙ")}</button>
      </form>
    </div>
  );
}

function Materials({ course, onReload }) {
  const { t } = useLang();
  const { toast, errToast } = useToast();
  const [kind, setKind] = useState("doc");
  const [title, setTitle] = useState("");
  const [url, setUrl] = useState("");

  async function add(e) {
    e.preventDefault();
    try { await API.addCourseMaterial(course.id, { kind, title: title.trim(), url: url.trim() }); setTitle(""); setUrl("");
      toast("📚 " + t("Material shared with the couple.", "ቁሳቁስ ለጥንዶቹ ተጋርቷል።")); onReload(); }
    catch (er) { errToast(er); }
  }
  async function remove(mid) { try { await API.removeCourseMaterial(course.id, mid); onReload(); } catch (e) { errToast(e); } }

  return (
    <div className="mats">
      <div className="mats__head">📚 {t("Course materials", "የኮርስ ቁሳቁሶች")}</div>
      <ul className="mats__list">
        {(course.materials || []).length === 0
          ? <li className="mats__empty">{t("No materials yet — share docs, slides, videos or links below.", "እስካሁን ቁሳቁስ የለም።")}</li>
          : course.materials.map((m) => (
            <li className="mat" key={m.id}>
              <a className="mat__link" href={m.url} target="_blank" rel="noopener noreferrer">{MATERIAL_ICON[m.kind] || "🔗"} {m.title}</a>
              <button className="mat__rm" onClick={() => remove(m.id)} title={t("Remove", "አስወግድ")}>×</button>
            </li>
          ))}
      </ul>
      <form className="mats__form" onSubmit={add}>
        <select value={kind} onChange={(e) => setKind(e.target.value)}>{MATERIAL_KINDS.map((m) => <option key={m[0]} value={m[0]}>{t(m[1][0], m[1][1])}</option>)}</select>
        <input placeholder={t("Title", "ርዕስ")} value={title} onChange={(e) => setTitle(e.target.value)} />
        <input type="url" placeholder={t("https:// link", "https:// አገናኝ")} value={url} onChange={(e) => setUrl(e.target.value)} />
        <button type="submit" className="btn btn--primary btn--sm">{t("Share", "አጋራ")}</button>
      </form>
    </div>
  );
}

function CourseCard({ c, onReload }) {
  const { t } = useLang();
  const { toast, errToast } = useToast();
  const [zoom, setZoom] = useState(c.zoomLink || "");
  const [sessions, setSessions] = useState(c.schedule.map(isoToLocal));

  async function saveZoom(e) {
    e.preventDefault();
    try { await API.setCourseLink(c.id, zoom.trim()); toast(t("Zoom link saved — the couple has been notified.", "የዙም አገናኝ ተቀምጧል።")); onReload(); }
    catch (er) { errToast(er); }
  }
  async function saveSessions() {
    const list = sessions.filter(Boolean);
    if (!list.length) { toast(t("Add at least one session.", "ቢያንስ አንድ ክፍለ ጊዜ ጨምር።")); return; }
    try { await API.setCourseSchedule(c.id, list); toast("📅 " + t("Custom sessions saved.", "ብጁ ክፍለ ጊዜዎች ተቀምጠዋል።")); onReload(); }
    catch (er) { errToast(er); }
  }
  async function auto() {
    try { await API.autoCourseSchedule(c.id); toast("⚡ " + t("Auto-generated the schedule.", "መርሐ ግብር በራስ-ሰር ተመንጭቷል።")); onReload(); }
    catch (er) { errToast(er); }
  }

  return (
    <div className="mm__card">
      <div className="appt__pair"><PersonChip p={c.groom} /><span className="appt__amp">💍</span><PersonChip p={c.bride} /></div>
      <p className="course__sub">{c.perWeek} {t("Zoom classes/week", "የዙም ክፍሎች/ሳምንት")} · {c.schedule.length} {t("sessions", "ክፍለ ጊዜዎች")} · {c.scheduleMode === "manual" ? t("Custom", "ብጁ") : t("Automatic", "በራስ-ሰር")}</p>
      <form className="mm__form" onSubmit={saveZoom}>
        <input type="url" placeholder={t("Zoom meeting link", "የዙም አገናኝ")} value={zoom} onChange={(e) => setZoom(e.target.value)} />
        <button type="submit" className="btn btn--primary btn--sm">{c.zoomLink ? t("Update link", "አገናኝ አዘምን") : t("Set Zoom link", "የዙም አገናኝ ያዙ")}</button>
      </form>
      <div className="course-sched">
        <div className="course-sched__head">📅 {t("Sessions", "ክፍለ ጊዜዎች")}</div>
        <div className="course-sched__list">
          {sessions.map((s, i) => (
            <div className="cs-row" key={i}>
              <input type="datetime-local" className="cs-input" value={s} onChange={(e) => setSessions((arr) => arr.map((x, j) => (j === i ? e.target.value : x)))} />
              <button type="button" className="cs-rm" onClick={() => setSessions((arr) => arr.filter((_, j) => j !== i))} title={t("Remove", "አስወግድ")}>×</button>
            </div>
          ))}
        </div>
        <div className="course-sched__actions">
          <button type="button" className="btn btn--ghost btn--sm" onClick={() => setSessions((arr) => [...arr, ""])}>+ {t("Add session", "ክፍለ ጊዜ ጨምር")}</button>
          <button type="button" className="btn btn--primary btn--sm" onClick={saveSessions}>{t("Save sessions", "ክፍለ ጊዜዎችን አስቀምጥ")}</button>
          <button type="button" className="btn btn--gold btn--sm" onClick={auto}>⚡ {t("Auto-generate from availability", "ከተገኝነት በራስ-ሰር")}</button>
        </div>
      </div>
      <Materials course={c} onReload={onReload} />
      <div className="mm__chats">
        {[c.groom, c.bride].map((p) => <div className="mm__chatbox" key={p.id}><CourseChat otherId={p.id} otherName={p.name} /></div>)}
      </div>
    </div>
  );
}

export default function Matchmaker() {
  const { t } = useLang();
  const { errToast } = useToast();
  const { user } = useAuth();
  const nav = useNavigate();
  const [data, setData] = useState(null);
  const [courses, setCourses] = useState([]);

  const load = useCallback(async () => {
    try { setData(await API.matchmakerCouples()); } catch (e) { errToast(e); }
    try { const r = await API.course(); setCourses(r.courses || []); } catch (e) { setCourses([]); }
  }, [errToast]);

  useEffect(() => {
    if (user.role !== "matchmaker") { nav("/"); return; }
    load();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  if (!data) return <div className="view view--active"><section className="section container"><div className="motd__loading">…</div></section></div>;

  return (
    <section className="view view--active" id="view-matchmaker">
      <div className="page__head">
        <h1>👤 {t("Matchmaker dashboard", "የአገናኝ ዳሽቦርድ")}</h1>
        <p id="mmSub">
          {t("Couples chosen in the " + data.religion + " community. Set your available days, then auto-schedule by priority.",
            "በ" + data.religion + " ማህበረሰብ የተመረጡ ጥንዶች።")}
        </p>
      </div>

      <div className="mm-sched" id="mmSched">
        <Scheduler availability={data.availability} waiting={data.waiting} onReload={load} />
      </div>

      <div className="mm" id="mmList">
        {data.couples.map((c) => <CoupleCard key={c.id} c={c} onReload={load} />)}
      </div>
      {data.couples.length === 0 && <p className="empty" id="mmEmpty">{t("No couples waiting right now.", "አሁን የሚጠብቁ ጥንዶች የሉም።")}</p>}

      <div id="mmCourses">
        {courses.length > 0 && (
          <>
            <h3 className="conn2__title" style={{ marginTop: "1.6rem" }}>🎓 {t("Guided courses", "የተመሩ ኮርሶች")}</h3>
            {courses.map((c) => <CourseCard key={c.id} c={c} onReload={load} />)}
          </>
        )}
      </div>
    </section>
  );
}
