import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useLang } from "../lib/i18n.jsx";
import { useToast } from "../state/toast.jsx";
import { useAuth, homeRouteForRole } from "../state/auth.jsx";
import VerifyModal from "../components/VerifyModal.jsx";
import DetailWizard from "../components/DetailWizard.jsx";
import API from "../lib/api.js";

export default function Register() {
  const { t } = useLang();
  const { toast, errToast } = useToast();
  const { finishAuth } = useAuth();
  const nav = useNavigate();
  const [verify, setVerify] = useState(null);

  async function handleSubmit({ core, details, color, photo }) {
    const oppGender = core.gender === "Female" ? "Male" : "Female";
    const prefs = (details.pAgeFrom || details.pAgeTo) ? { ageMin: details.pAgeFrom, ageMax: details.pAgeTo, gender: oppGender } : null;
    try {
      const res = await API.register({
        name: core.name, email: core.email, password: core.password, gender: core.gender,
        age: core.age, religion: core.religion, birthPlace: core.birthPlace || "",
        profession: core.profession, city: core.city, community: core.community || "",
        about: core.about || "", color, photo, details,
      });
      // Email verification off → the server logs us straight in.
      if (res.token && res.user) {
        finishAuth(res.token, res.user);
        if (prefs) { try { await API.savePreferences(prefs); } catch (e) {} }
        toast(t("Welcome, ", "እንኳን ደህና መጡ ") + core.name.split(" ")[0] + t("! Your profile is live 🎉", "! ፕሮፋይልዎ ንቁ ሆኗል 🎉"));
        nav(homeRouteForRole(res.user));
        return;
      }
      setVerify({ email: res.email || core.email, emailSent: res.emailSent !== false, prefs, name: core.name });
    } catch (err) { errToast(err); }
  }

  return (
    <section className="view view--active" id="view-create">
      <DetailWizard onSubmit={handleSubmit} />
      <p className="form__hint"><span>{t("Already a member?", "አባል ነዎት?")}</span> <Link to="/signin">{t("Sign in here", "እዚህ ይግቡ")}</Link></p>
      {verify && (
        <VerifyModal
          email={verify.email}
          emailSent={verify.emailSent}
          onClose={() => setVerify(null)}
          onVerified={async (token, user) => {
            finishAuth(token, user);
            if (verify.prefs) { try { await API.savePreferences(verify.prefs); } catch (e) {} }
            setVerify(null);
            toast(t("Welcome, ", "እንኳን ደህና መጡ ") + verify.name.split(" ")[0] + t("! Your profile is live 🎉", "! ፕሮፋይልዎ ንቁ ሆኗል 🎉"));
            nav(homeRouteForRole(user));
          }}
        />
      )}
    </section>
  );
}
