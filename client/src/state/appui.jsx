import { createContext, useContext, useState, useCallback, useEffect, useMemo } from "react";
import ProfileModal from "../components/ProfileModal.jsx";
import { useAuth, roleOf } from "./auth.jsx";
import { useToast } from "./toast.jsx";
import { useLang } from "../lib/i18n.jsx";
import { rainHearts } from "../lib/ui.js";
import API from "../lib/api.js";

const AppUIContext = createContext(null);

export function AppUIProvider({ children }) {
  const { user, setUser } = useAuth();
  const { toast, errToast } = useToast();
  const { t } = useLang();
  const [modalId, setModalId] = useState(null);
  const [myChoice, setMyChoice] = useState(null);
  const [changeTick, setChangeTick] = useState(0);

  // Complete a PayPal redirect if we just came back from one (?ppreturn / ?ppcancel).
  useEffect(() => {
    const q = new URLSearchParams(location.search);
    const clean = () => history.replaceState(null, "", location.pathname + location.hash);
    if (q.get("ppcancel")) { clean(); toast(t("Payment cancelled.", "ክፍያ ተሰርዟል።")); return; }
    if (!q.get("ppreturn")) return;
    const item = q.get("item"), orderID = q.get("token");
    clean();
    if (!item || !orderID || !API.isAuthed()) return;
    (async () => {
      try {
        const res = await API.payCapture(orderID, item);
        if (item === "course") {
          toast("🎓 " + t("Course purchased — your matchmaker will set the Zoom classes.", "ኮርስ ተገዝቷል።"));
          rainHearts();
        } else if (res.user) {
          setUser(res.user);
          toast("👑 " + t((item === "pro" ? "Pro" : "Plus") + " plan active!", (item === "pro" ? "ፕሮ" : "ፕላስ") + " ዕቅድ ንቁ ሆኗል!"));
          rainHearts();
        }
      } catch (e) { errToast(e); }
    })();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const refreshMyChoice = useCallback(async () => {
    if (!user || roleOf(user) === "matchmaker" || roleOf(user) === "admin") { setMyChoice(null); return; }
    try { setMyChoice((await API.myChoice()).choice || null); }
    catch (e) { setMyChoice(null); }
  }, [user]);

  useEffect(() => { refreshMyChoice(); }, [refreshMyChoice]);

  const openProfile = useCallback((id) => setModalId(id), []);
  const closeProfile = useCallback(() => setModalId(null), []);
  // Bump a tick any list can watch to reload after an action inside the modal.
  const notifyChanged = useCallback(() => { setChangeTick((n) => n + 1); refreshMyChoice(); }, [refreshMyChoice]);

  const value = useMemo(
    () => ({ openProfile, myChoice, hasChosen: !!myChoice, refreshMyChoice, changeTick, notifyChanged }),
    [openProfile, myChoice, refreshMyChoice, changeTick, notifyChanged]
  );

  return (
    <AppUIContext.Provider value={value}>
      {children}
      {modalId && (
        <ProfileModal
          profileId={modalId}
          hasChosen={!!myChoice}
          onClose={closeProfile}
          onChanged={notifyChanged}
        />
      )}
    </AppUIContext.Provider>
  );
}

export function useAppUI() {
  const ctx = useContext(AppUIContext);
  if (!ctx) throw new Error("useAppUI must be used within AppUIProvider");
  return ctx;
}
