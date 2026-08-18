import { useState, useEffect, useCallback, useMemo } from "react";
import { useLang } from "../lib/i18n.jsx";
import { useToast } from "../state/toast.jsx";
import { FORM_SCHEMA, CHECK_FIELDS, splitValues } from "../lib/formschema.js";
import { AVATAR_COLORS } from "../lib/ui.js";
import API from "../lib/api.js";

const DRAFT_KEY = "fk_draft";
const PHOTO_STEP = FORM_SCHEMA.length; // index of the synthetic final step

function Field({ f, value, onChange, t }) {
  const label = t(f.en, f.am) + (f.required ? " *" : "");
  const ph = f.ph ? t(f.ph.en, f.ph.am) : undefined;
  const common = { id: "d_" + f.id, required: f.required };
  let control;
  if (f.type === "select") {
    control = (
      <select {...common} value={value || ""} onChange={(e) => onChange(f.id, e.target.value)}>
        <option value="">{t("Select", "ይምረጡ")}</option>
        {f.options.map((o) => <option key={o.value} value={o.value}>{t(o.en, o.am)}</option>)}
      </select>
    );
  } else if (f.type === "textarea") {
    control = <textarea {...common} rows="3" placeholder={ph} value={value || ""} onChange={(e) => onChange(f.id, e.target.value)} />;
  } else if (f.type === "checks") {
    const arr = Array.isArray(value) ? value : [];
    control = (
      <div className="checks">
        {f.options.map((o) => (
          <label className="chk" key={o.value}>
            <input type="checkbox" checked={arr.includes(o.value)}
              onChange={(e) => { const next = e.target.checked ? [...arr, o.value] : arr.filter((x) => x !== o.value); onChange(f.id, next); }} />
            <span>{t(o.en, o.am)}</span>
          </label>
        ))}
      </div>
    );
  } else {
    const type = f.type === "number" ? "number" : f.type === "email" ? "email" : f.type === "password" ? "password" : f.type === "tel" ? "tel" : "text";
    control = <input type={type} {...common} min={f.min} max={f.max} placeholder={ph} value={value || ""} onChange={(e) => onChange(f.id, e.target.value)} />;
  }
  return (
    <div className={"field" + (f.span === 2 ? " field--wide" : "")} data-field={f.id}>
      <label>{label}</label>
      {control}
    </div>
  );
}

// Schema-driven, step-by-step registration wizard (port of the classic wizard).
export default function DetailWizard({ onSubmit }) {
  const { t } = useLang();
  const { toast } = useToast();
  const [values, setValues] = useState(() => {
    try { const d = JSON.parse(localStorage.getItem(DRAFT_KEY) || "null"); return d && typeof d === "object" ? d : {}; }
    catch (e) { return {}; }
  });
  const [hadDraft] = useState(() => { try { const d = JSON.parse(localStorage.getItem(DRAFT_KEY) || "null"); return !!(d && Object.keys(d).length); } catch (e) { return false; } });
  const [draftNote, setDraftNote] = useState(hadDraft);
  const [step, setStep] = useState(0);
  const [maxStep, setMaxStep] = useState(0);
  const [color, setColor] = useState(0);
  const [photo, setPhoto] = useState(null);

  const totalSteps = FORM_SCHEMA.length + 1;

  const onChange = useCallback((id, val) => setValues((v) => ({ ...v, [id]: val })), []);

  // Autosave draft (excluding password) whenever values change.
  useEffect(() => {
    const t = setTimeout(() => {
      const { password, ...rest } = values;
      try { localStorage.setItem(DRAFT_KEY, JSON.stringify(rest)); } catch (e) {}
    }, 300);
    return () => clearTimeout(t);
  }, [values]);

  const go = useCallback((i) => {
    const n = Math.max(0, Math.min(totalSteps - 1, i));
    setStep(n); setMaxStep((m) => Math.max(m, n));
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, [totalSteps]);

  // Visible fields for a section (respect showIf).
  const visibleFields = (sec) => sec.fields.filter((f) => !f.showIf || values[Object.keys(f.showIf)[0]] === f.showIf[Object.keys(f.showIf)[0]]);

  function stepValid(i) {
    if (i >= FORM_SCHEMA.length) return true;
    for (const f of visibleFields(FORM_SCHEMA[i])) {
      if (f.required && (!values[f.id] || !String(values[f.id]).trim())) {
        toast(t("Please fill this field to continue.", "ለመቀጠል ይህን መስክ ይሙሉ።"));
        const el = document.getElementById("d_" + f.id); if (el) el.focus();
        return false;
      }
    }
    return true;
  }
  function next() { if (stepValid(step)) go(step + 1); }

  async function onPhoto(e) {
    const file = e.target.files[0]; if (!file) return;
    try { const { url } = await API.upload(file); setPhoto(url); } catch (err) { toast("⚠️ " + err.message); }
  }

  function clearDraft() {
    try { localStorage.removeItem(DRAFT_KEY); } catch (e) {}
    setValues({}); setDraftNote(false); go(0);
  }

  function submit(e) {
    e.preventDefault();
    if (step !== PHOTO_STEP) { next(); return; }
    const { details, core } = splitValues(values);
    
    // Process private DOB for age calculation if present
    if (values.dob) {
      const yr = parseInt(String(values.dob).slice(0, 4), 10);
      if (!isNaN(yr) && yr > 1920 && yr < 2010) {
        core.age = new Date().getFullYear() - yr;
      } else {
        core.age = 28;
      }
    } else {
      core.age = 28;
    }

    if (core.religion === "Other") {
      const custom = (values.religionOther || "").trim();
      if (!custom) { toast(t("Please write your religion.", "እባክዎ ሃይማኖትዎን ይጻፉ።")); firstMissing(["religion"]); return; }
      core.religion = custom;
    }
    delete details.religionOther;
    
    const missing = ["name", "email", "password", "gender", "religion", "city"].filter((k) => !core[k]);
    if (missing.length) { toast(t("Please complete the required (*) fields.", "እባክዎ አስፈላጊ (*) መስኮችን ይሙሉ።")); firstMissing(missing); return; }
    try { localStorage.removeItem(DRAFT_KEY); } catch (e) {}
    onSubmit({ core, details, color, photo });
  }

  // Jump to the first step containing a missing required core field.
  const coreToStep = useMemo(() => {
    const map = {}; FORM_SCHEMA.forEach((sec, si) => sec.fields.forEach((f) => { if (f.core) map[f.core] = si; })); return map;
  }, []);
  function firstMissing(cores) { const idx = Math.min(...cores.map((c) => coreToStep[c] ?? 0)); if (Number.isFinite(idx)) go(idx); }

  const pct = Math.round(((step + 1) / totalSteps) * 100);
  const sec = step < FORM_SCHEMA.length ? FORM_SCHEMA[step] : null;
  const stepLabel = t("Step ", "ደረጃ ") + (step + 1) + t(" of ", " ከ ") + totalSteps + (sec ? " · " + t(sec.en, sec.am) : " · " + t("Photo & finish", "ፎቶ እና ማጠናቀቅ"));

  return (
    <div className="wiz">
      <div className="wiz__head">
        <h1>{t("Tell us about your family", "ስለ ቤተሰብዎ ይንገሩን")}</h1>
        <p className="pledge">{t("Two families. Two hearts. One future. Know the Family. Discover the Person.", "ሁለት ቤተሰቦች። ሁለት ልቦች። አንድ መፃኢ። ቤተሰቡን ይወቁ። ሰውን ያግኙ።")}</p>
        <div className="wiz__progress"><div className="wiz__bar" id="wizBar" style={{ width: pct + "%" }} /></div>
        <div className="wiz__meta"><span className="wiz__steplabel">{stepLabel}</span><span className="wiz__pct">{pct}%</span></div>
        <div className="wiz__dots">
          {Array.from({ length: totalSteps }).map((_, i) => (
            <button type="button" key={i} className={"wiz__dot" + (i === step ? " active" : "") + (i < step ? " done" : "")}
              onClick={() => { if (i <= maxStep) go(i); }} aria-label={"Step " + (i + 1)} />
          ))}
        </div>
        {draftNote && (
          <p className="wiz__draft">💾 <span>{t("Draft restored.", "ረቂቅ ተመልሷል።")}</span> <a href="#" onClick={(e) => { e.preventDefault(); clearDraft(); }}>{t("Start fresh", "ከመጀመሪያ ጀምር")}</a></p>
        )}
      </div>

      <form onSubmit={submit}>
        {sec ? (
          <fieldset className="fs">
            <legend><span>{t(sec.en, sec.am)}</span></legend>
            {sec.note && <p className="fs__note">{t(sec.note.en, sec.note.am)}</p>}
            <div className="fs__grid">
              {visibleFields(sec).map((f) => <Field key={f.id} f={f} value={values[f.id]} onChange={onChange} t={t} />)}
            </div>
          </fieldset>
        ) : (
          <fieldset className="fs" id="wizPhotoStep">
            <legend><span>{t("Photo & finish", "ፎቶ እና ማጠናቀቅ")}</span></legend>
            <div className="photofield photofield--lg">
              <div className="photofield__preview" id="rgPhotoPreview" style={photo ? { backgroundImage: `url('${photo}')`, backgroundSize: "cover" } : undefined}>{photo ? "" : "📷"}</div>
              <div>
                <label className="btn btn--ghost btn--sm"><span>{t("Upload profile photo", "የፕሮፋይል ፎቶ ይስቀሉ")}</span><input type="file" accept="image/*" hidden onChange={onPhoto} /></label>
                <small className="photofield__hint">{t("Optional · Photos are kept private until mutual interest", "አማራጭ · ፎቶዎች በሁለቱም ፍላጎት እስኪረጋገጥ በምስጢር ይጠበቃሉ")}</small>
              </div>
            </div>
            <div className="field"><label>{t("Avatar accent", "የምስል ቀለም")}</label>
              <div className="swatches">
                {AVATAR_COLORS.map((c, i) => <button type="button" key={i} className={"swatch" + (i === color ? " active" : "")} style={{ background: c }} onClick={() => setColor(i)} />)}
              </div>
            </div>
          </fieldset>
        )}

        <div className="wiz__nav">
          <button type="button" className="btn btn--ghost" onClick={() => go(step - 1)} disabled={step === 0}>← {t("Back", "ተመለስ")}</button>
          {step < totalSteps - 1
            ? <button type="button" className="btn btn--primary" onClick={next}>{t("Next", "ቀጣይ")} →</button>
            : <button type="submit" className="btn btn--primary">🎉 {t("Publish Profile", "ፕሮፋይል አትም")}</button>}
        </div>
      </form>
    </div>
  );
}

