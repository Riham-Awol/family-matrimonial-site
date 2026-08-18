import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { BrandLogo } from "../components/Avatar.jsx";
import { useLang } from "../lib/i18n.jsx";
import { useToast } from "../state/toast.jsx";
import { useAuth, homeRouteForRole } from "../state/auth.jsx";
import VerifyModal from "../components/VerifyModal.jsx";

export default function SignIn() {
  const { t } = useLang();
  const { toast } = useToast();
  const { login, finishAuth } = useAuth();
  const nav = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [err, setErr] = useState("");
  const [verify, setVerify] = useState(null);

  async function submit(e) {
    e.preventDefault();
    setErr("");
    try {
      const res = await login(email, password);
      if (res.requiresVerification) { setVerify({ email: res.email || email, emailSent: res.emailSent !== false }); return; }
      toast(t("Welcome back, ", "እንኳን ደህና መጡ ") + res.user.name.split(" ")[0] + "! 👋");
      nav(homeRouteForRole(res.user));
    } catch (e) { setErr(e.message); }
  }
  const useDemo = (e, p) => { setEmail(e); setPassword(p); };

  return (
    <section className="view view--active" id="view-signin">
      <div className="authpage">
        <div className="authpage__art">
          <div className="hero__heart hero__heart--art" aria-hidden="true"></div>
          <div className="authpage__artcopy">
            <BrandLogo className="brand__logo brand__logo--lg" />
            <h2>{t("Find the one, together with family.", "ከቤተሰብ ጋር ተስማሚዎን ያግኙ።")}</h2>
            <p>{t("Sign in to see your matches, message families and manage your profile.", "ተዛማጆችዎን ለማየት፣ ከቤተሰቦች ጋር ለመወያየትና ፕሮፋይልዎን ለማስተዳደር ይግቡ።")}</p>
          </div>
        </div>
        <div className="authpage__form">
          <div className="authpage__card">
            <div className="auth__brand"><h3>{t("Welcome back", "እንኳን ደህና መጡ")}</h3><p>{t("Sign in to your Family account", "ወደ Family መለያዎ ይግቡ")}</p></div>
            <form onSubmit={submit}>
              <div className="field"><label>{t("Email", "ኢሜይል")}</label>
                <input type="email" id="lgEmail" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="username" placeholder="you@email.com" /></div>
              <div className="field"><label>{t("Password", "የይለፍ ቃል")}</label>
                <input type="password" id="lgPassword" value={password} onChange={(e) => setPassword(e.target.value)} required autoComplete="current-password" placeholder={t("Your password", "የይለፍ ቃልዎ")} /></div>
              <button type="submit" className="btn btn--primary btn--full">{t("Sign In", "ግባ")}</button>
              {err && <p className="auth__err" id="authErr">{err}</p>}
            </form>
            <p className="auth__alt"><span>{t("New to Family?", "አዲስ ነዎት?")}</span> <Link to="/create">{t("Create a profile", "ፕሮፋይል ይፍጠሩ")}</Link></p>
            <div className="demo-box">
              <div className="demo-box__title">👋 {t("Try a demo account", "የማሳያ መለያ ይሞክሩ")}</div>
              <div className="demo-accts">
                <button type="button" className="demo-acct" onClick={() => useDemo("ananya@entewawek.demo", "password123")}>
                  <span className="demo-acct__badge demo-acct__badge--prem">👑 <span>{t("Premium", "ፕሪሚየም")}</span></span>
                  <span className="demo-acct__email">ananya@entewawek.demo</span>
                  <span className="demo-acct__use">{t("Use this", "ይህን ተጠቀም")}</span>
                </button>
                <button type="button" className="demo-acct" onClick={() => useDemo("rohan@entewawek.demo", "password123")}>
                  <span className="demo-acct__badge">☆ <span>{t("Free", "ነጻ")}</span></span>
                  <span className="demo-acct__email">rohan@entewawek.demo</span>
                  <span className="demo-acct__use">{t("Use this", "ይህን ተጠቀም")}</span>
                </button>
              </div>
              <div className="demo-box__pass"><span>{t("Password for both:", "ለሁለቱም የይለፍ ቃል፦")}</span> <b>password123</b></div>
            </div>
          </div>
        </div>
      </div>
      {verify && (
        <VerifyModal
          email={verify.email}
          emailSent={verify.emailSent}
          onClose={() => setVerify(null)}
          onVerified={(token, user) => {
            finishAuth(token, user);
            setVerify(null);
            toast(t("Email verified! Welcome, ", "ኢሜይል ተረጋግጧል! እንኳን ደህና መጡ ") + user.name.split(" ")[0] + " ✅");
            nav(homeRouteForRole(user));
          }}
        />
      )}
    </section>
  );
}
