import { useState } from "react";
import { useLang } from "../lib/i18n.jsx";
import { useToast } from "../state/toast.jsx";
import API from "../lib/api.js";

// Email verification modal (exact clone of #verifyModal / .verifye).
export default function VerifyModal({ email, emailSent, onVerified, onClose }) {
  const { t } = useLang();
  const { toast } = useToast();
  const [code, setCode] = useState("");
  const [err, setErr] = useState(emailSent ? "" : t("We couldn't send the email automatically — tap Resend code.", "ኢሜይሉን በራስ-ሰር መላክ አልቻልንም — «ኮድ እንደገና ላክ» ይንኩ።"));

  async function submit(e) {
    e.preventDefault();
    try { const { token, user } = await API.verifyEmail(email, code.trim()); onVerified(token, user); }
    catch (er) { setErr(er.message); }
  }
  async function resend(e) {
    e.preventDefault();
    try { await API.resendCode(email); setErr(""); toast(t("New code sent — check your inbox.", "አዲስ ኮድ ተልኳል።")); }
    catch (er) { setErr(er.message); }
  }

  return (
    <div className="modal" id="verifyModal">
      <div className="modal__overlay" onClick={onClose}></div>
      <div className="modal__panel modal__panel--sm">
        <button className="mp__close" onClick={onClose} aria-label="Close">×</button>
        <div className="verifye">
          <div className="verifye__ic">📧</div>
          <h3>{t("Verify your email", "ኢሜይልዎን ያረጋግጡ")}</h3>
          <p>{t("We sent a 6-digit code to", "የ6-አሃዝ ኮድ ልከናል ወደ")}</p>
          <p className="verifye__email" id="verifyEmail">{email}</p>
          <form onSubmit={submit}>
            <input type="text" id="verifyCode" className="verifye__code" inputMode="numeric" autoComplete="one-time-code"
              maxLength={6} value={code} onChange={(e) => setCode(e.target.value)} placeholder="000000" required autoFocus />
            {err && <div className="auth__err" id="verifyErr">{err}</div>}
            <button type="submit" className="btn btn--primary btn--full">{t("Verify & continue", "አረጋግጥ እና ቀጥል")}</button>
          </form>
          <p className="verifye__resend">
            <span>{t("Didn't get it?", "አልደረሰዎትም?")}</span> <a href="#" onClick={resend}>{t("Resend code", "ኮድ እንደገና ላክ")}</a>
          </p>
          <p className="verifye__hint">{t("Check your spam folder if it doesn't arrive within a minute.", "በአንድ ደቂቃ ውስጥ ካልደረሰ የspam አቃፊዎን ይመልከቱ።")}</p>
        </div>
      </div>
    </div>
  );
}
