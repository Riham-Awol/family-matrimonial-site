import { useEffect, useState, useCallback } from "react";
import Avatar from "../components/Avatar.jsx";
import FamilyTree from "../components/FamilyTree.jsx";
import { useLang } from "../lib/i18n.jsx";
import { useToast } from "../state/toast.jsx";
import { useAppUI } from "../state/appui.jsx";
import API from "../lib/api.js";

function FamilyCard({ f, onReload }) {
  const { t } = useLang();
  const { toast, errToast } = useToast();
  const { openProfile } = useAppUI();
  const [tree, setTree] = useState(null);
  const [treeOpen, setTreeOpen] = useState(false);
  const u = f.user;

  async function req() { try { await API.requestConnection(u.id); toast(t("Connection request sent 🔗", "የግንኙነት ጥያቄ ተልኳል 🔗")); onReload(); } catch (e) { errToast(e); } }
  async function accept() { try { await API.acceptConnection(u.id); toast(t("Connected! 🎉", "ተገናኝቷል! 🎉")); onReload(); } catch (e) { errToast(e); } }
  async function decline() { try { await API.declineConnection(u.id); onReload(); } catch (e) { errToast(e); } }
  async function viewFam() {
    if (treeOpen) { setTreeOpen(false); return; }
    try { const { members } = await API.connectionFamily(u.id); setTree(members); setTreeOpen(true); } catch (e) { errToast(e); }
  }

  let action = null;
  if (f.status === "connected") action = <button className="btn btn--outline btn--sm" onClick={viewFam}>👪 {t("View family", "ቤተሰብ ተመልከት")}</button>;
  else if (f.status === "pending_out") action = <button className="btn btn--ghost btn--sm" disabled>⏳ {t("Requested", "ተጠይቋል")}</button>;
  else if (f.status === "pending_in") action = <><button className="btn btn--primary btn--sm" onClick={accept}>✓ {t("Accept", "ተቀበል")}</button><button className="btn btn--ghost btn--sm" onClick={decline}>{t("Decline", "አትቀበል")}</button></>;
  else action = <button className="btn btn--primary btn--sm" onClick={req}>🔗 {t("Connect", "ተገናኝ")}</button>;

  return (
    <div className="fam-card">
      <div className="fam-card__head">
        <Avatar entity={u} className="fam-card__avatar" />
        <div><div className="fam-card__name">{f.family}</div>
          <div className="fam-card__meta">{u.name} · {u.city} · {f.familyCount} {t("members", "አባላት")}</div></div>
      </div>
      <div className="fam-card__foot">
        <button className="btn btn--ghost btn--sm" onClick={() => openProfile(u.id)}>{t("View profile", "ፕሮፋይል ተመልከት")}</button>
        {action}
      </div>
      {treeOpen && (
        <div className="fam-card__members">
          {tree && tree.length ? <FamilyTree members={tree} selfName={u.name} selfEntity={u} /> : <p className="empty">{t("No family members listed.", "የተዘረዘሩ የቤተሰብ አባላት የሉም።")}</p>}
        </div>
      )}
    </div>
  );
}

export default function Connections() {
  const { t } = useLang();
  const { errToast } = useToast();
  const [data, setData] = useState({ families: [], connected: [], incoming: [] });

  const load = useCallback(async () => { try { setData(await API.connections()); } catch (e) { errToast(e); } }, [errToast]);
  useEffect(() => { load(); }, [load]);

  const incoming = data.incoming || [];
  const connected = data.connected || [];
  const discover = (data.families || []).filter((f) => f.status === "none" || f.status === "pending_out");

  return (
    <section className="view view--active" id="view-connections">
      <div className="page__head">
        <h1>{t("Family Connections", "የቤተሰብ ግንኙነቶች")}</h1>
        <p>{t("See other families, send a connection request, and once they accept you're connected.", "ሌሎች ቤተሰቦችን ይመልከቱ፣ የግንኙነት ጥያቄ ይላኩ፣ ሲቀበሉ ተገናኝተዋል።")}</p>
      </div>
      <div className="conn2">
        {incoming.length > 0 && (
          <div className="conn2__section">
            <h3 className="conn2__title"><span>{t("Requests to your family", "ወደ ቤተሰብዎ የመጡ ጥያቄዎች")}</span> <span className="pill">{incoming.length}</span></h3>
            <div className="fam-grid">{incoming.map((f) => <FamilyCard key={f.user.id} f={f} onReload={load} />)}</div>
          </div>
        )}
        {connected.length > 0 && (
          <div className="conn2__section">
            <h3 className="conn2__title">{t("Connected families", "የተገናኙ ቤተሰቦች")}</h3>
            <div className="fam-grid">{connected.map((f) => <FamilyCard key={f.user.id} f={f} onReload={load} />)}</div>
          </div>
        )}
        <div className="conn2__section">
          <h3 className="conn2__title">{t("Discover families", "ቤተሰቦችን ያግኙ")}</h3>
          <div className="fam-grid">{discover.map((f) => <FamilyCard key={f.user.id} f={f} onReload={load} />)}</div>
          {discover.length === 0 && <p className="empty">{t("No other families to connect with yet.", "እስካሁን የሚገናኙት ሌላ ቤተሰብ የለም።")}</p>}
        </div>
      </div>
    </section>
  );
}
