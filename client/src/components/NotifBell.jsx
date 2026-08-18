import { useEffect, useState, useRef, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import Avatar from "./Avatar.jsx";
import { timeAgo } from "../lib/ui.js";
import { useLang } from "../lib/i18n.jsx";
import { useAppUI } from "../state/appui.jsx";
import API from "../lib/api.js";

function notifText(n, t) {
  const nm = n.from ? n.from.name.split(" ")[0] : t("Someone", "አንድ ሰው");
  switch (n.type) {
    case "interest": return "💕 " + nm + t(" sent you a love request.", " የፍቅር ጥያቄ ላከ/ች።");
    case "interest_accepted": return "🎉 " + nm + t(" accepted your interest — view their full profile.", " ፍላጎትዎን ተቀበለ/ች።");
    case "connection_request": return "🔗 " + nm + t(" wants to connect families.", " ቤተሰቦችን ማገናኘት ይፈልጋል/ጋለች።");
    case "connection_accepted": return "🤝 " + nm + t(" accepted your family connection.", " የቤተሰብ ግንኙነትዎን ተቀበለ/ች።");
    case "chosen": return "💍 " + nm + t(" has chosen a match — please arrange their appointment.", " ተዛማጅ መርጧል።");
    case "chosen_you": return "💍 " + nm + t(" has chosen you! Your matchmaker will set up a meeting.", " እርስዎን መርጧል!");
    case "appointment": return "📅 " + t("Your appointment has been set — see Appointments for the details.", "ቀጠሮዎ ተይዟል።");
    case "course": return "🎓 " + t("Your guided course was updated — see Appointments.", "የተመራ ኮርስዎ ተዘምኗል።");
    case "matchmaker": return "🧑‍🤝‍🧑 " + nm + t(" is now your matchmaker.", " አሁን አገናኝዎ ነው።");
    case "assigned": return "🧑‍🤝‍🧑 " + t("A couple was assigned to you.", "አንድ ጥንድ ተመድቦልዎታል።");
    case "newReligion": return "🔔 " + t("New religion submitted", "አዲስ ሃይማኖት ቀርቧል") + (n.religion ? ": " + n.religion : "") + " — " + nm;
    default: return t("New notification", "አዲስ ማሳወቂያ");
  }
}

export default function NotifBell() {
  const { t } = useLang();
  const nav = useNavigate();
  const { openProfile } = useAppUI();
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState([]);
  const [unread, setUnread] = useState(0);
  const ref = useRef(null);

  const refresh = useCallback(async () => {
    try { const { notifications, unread } = await API.notifications(); setItems(notifications); setUnread(unread); }
    catch (e) {}
  }, []);

  useEffect(() => {
    refresh();
    const id = setInterval(refresh, 20000);
    return () => clearInterval(id);
  }, [refresh]);

  useEffect(() => {
    const onDoc = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    document.addEventListener("click", onDoc);
    return () => document.removeEventListener("click", onDoc);
  }, []);

  async function toggle(e) {
    e.stopPropagation();
    const next = !open;
    setOpen(next);
    if (next) {
      await refresh();
      try { await API.markNotificationsRead(); setUnread(0); } catch (e) {}
    }
  }

  const needsAction = (n) => (n.type === "interest" || n.type === "connection_request") && n.from;

  return (
    <div className="notif" id="notif" ref={ref}>
      <button className="icon-btn" id="notifBtn" title="Notifications" aria-label="Notifications" onClick={toggle}>
        🔔 <span className="badge badge--float" id="notifBadge" hidden={unread === 0}>{unread}</span>
      </button>
      {open && (
        <div className="notif__pop" id="notifPop">
          <div className="notif__head"><span>{t("Notifications", "ማሳወቂያዎች")}</span></div>
          <div className="notif__list" id="notifList">
            {items.length === 0 ? (
              <p className="notif__empty">{t("No notifications yet.", "እስካሁን ማሳወቂያ የለም።")}</p>
            ) : items.map((n) => (
              <div key={n.id} className={"notif__item" + (n.read ? "" : " unread")}>
                <div className="notif__row" onClick={() => { if (n.from) { setOpen(false); openProfile(n.from.id); } }}>
                  {n.from ? <Avatar entity={n.from} className="notif__av" /> : <span className="notif__av notif__av--sys">🔔</span>}
                  <div className="notif__body">
                    <div dangerouslySetInnerHTML={{ __html: notifText(n, t) }} />
                    <div className="notif__time">{timeAgo(n.createdAt)}</div>
                    {needsAction(n) && (
                      <a className="notif__cta" onClick={(e) => { e.stopPropagation(); setOpen(false); nav("/requests"); }}>
                        {t("Open Requests", "ጥያቄዎችን ክፈት")} →
                      </a>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
