import { useEffect, useState, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { useLang } from "../lib/i18n.jsx";
import { useToast } from "../state/toast.jsx";
import { useAuth } from "../state/auth.jsx";
import { redirectToPayPal } from "../lib/pay.js";
import API from "../lib/api.js";

const TIER_NAME = (t) => ({ free: t("Free", "ነፃ"), plus: t("Plus", "ፕላስ"), pro: t("Pro", "ፕሮ") });

export default function Pricing() {
  const { t } = useLang();
  const { toast, errToast } = useToast();
  const { user, setUser } = useAuth();
  const nav = useNavigate();
  const [cfg, setCfg] = useState(null);
  const [sub, setSub] = useState(null);

  const load = useCallback(async () => {
    let billing;
    try { billing = await API.billingConfig(); } catch (e) { billing = { configured: false, currency: "USD" }; }
    setCfg(billing);
    let s = null;
    if (API.isAuthed()) { try { s = await API.subscription(); } catch (e) { s = null; } }
    if (!s) {
      s = { currency: billing.currency || "USD", tier: null, tiers: [
        { id: "free", price: "0", perks: [t("Browse profiles", "መገለጫዎችን ያስሱ")] },
        { id: "plus", price: billing.plusPrice || "50", perks: [t("Browse profiles", "መገለጫዎችን ያስሱ"), t("Express interest / send requests", "ፍላጎት ይግለጹ / ጥያቄ ይላኩ")] },
        { id: "pro", price: billing.proPrice || "70", perks: [t("Everything in Plus", "ሁሉም በፕላስ ውስጥ"), t("Match of the Day", "የቀኑ ተዛማጅ"), t("Who viewed me", "ማን እንደተመለከተኝ"), t("Who likes you", "ማን እንደወደዳችሁ"), t("Spotlight boost", "የስፖትላይት ማጉያ"), t("Priority appointment scheduling", "ቅድሚያ የቀጠሮ መርሐ ግብር")] },
      ] };
    }
    setSub(s);
  }, [t]);

  useEffect(() => { load(); }, [load]);

  const cur = (id, price) => id === "free" ? t("Free", "ነፃ")
    : (sub.currency === "USD" ? "$" : "") + price + (sub.currency !== "USD" ? " " + sub.currency : "");

  async function pick(id) {
    if (cfg.configured && cfg.paypalClientId) {
      try { await redirectToPayPal(id); } catch (e) { errToast(e); }
    } else {
      try {
        const { user: u } = await API.subscribe(id);
        setUser(u); await load();
        toast("👑 " + t(TIER_NAME(t)[id] + " plan active!", TIER_NAME(t)[id] + " ዕቅድ ንቁ ሆኗል!"));
      } catch (e) { errToast(e); }
    }
  }

  if (!sub) return <section className="view view--active" id="view-pricing"><div className="page__head"><h1>{t("Membership plans", "የአባልነት እቅዶች")}</h1></div><div className="motd__loading">…</div></section>;

  return (
    <section className="view view--active" id="view-pricing">
      <div className="page__head">
        <h1>{t("Membership plans", "የአባልነት እቅዶች")}</h1>
        <p>{t("Browse free. Choose Plus to express interest, or Pro for priority and premium features.", "በነጻ ያስሱ። ፍላጎት ለመግለጽ ፕላስ ይምረጡ፣ ወይም ለቅድሚያና ለተጨማሪ ገጽታዎች ፕሮ ይምረጡ።")}</p>
      </div>
      <div className="pricing-body">
        <div className="plans" id="plans">
          {sub.tiers.map((tier) => {
            const current = user && (sub.tier === tier.id || (!sub.tier && tier.id === "free") || (sub.tier === "free" && tier.id === "free"));
            return (
              <div className={"plan" + (tier.id === "pro" ? " plan--featured" : "")} key={tier.id}>
                {tier.id === "pro" && <div className="plan__badge">⭐ {t("Most popular", "በጣም ተወዳጅ")}</div>}
                <div className="plan__name">{TIER_NAME(t)[tier.id]}</div>
                <div className="plan__price">{cur(tier.id, tier.price)}{tier.id !== "free" && <span> / {t("month", "ወር")}</span>}</div>
                <ul className="plan__list">{tier.perks.map((p, i) => <li className="on" key={i}>✓ {p}</li>)}</ul>
                <div className="plan__cta">
                  {tier.id === "free" ? (
                    !user
                      ? <button className="btn btn--outline btn--full" onClick={() => nav("/create")}>{t("Get started", "ይጀምሩ")}</button>
                      : <button className="btn btn--outline btn--full" disabled>{current ? t("Your base plan", "የእርስዎ መሰረታዊ እቅድ") : t("Free", "ነፃ")}</button>
                  ) : !user ? (
                    <button className={"btn " + (tier.id === "pro" ? "btn--gold" : "btn--primary") + " btn--full"} onClick={() => nav("/signin")}>
                      {t("Sign in to subscribe", "ለመመዝገብ ይግቡ")}
                    </button>
                  ) : (
                    <button className={"btn " + (tier.id === "pro" ? "btn--gold" : "btn--primary") + " btn--full"} onClick={() => pick(tier.id)}>
                      {current ? t("Extend", "አራዝም") : t("Choose", "ምረጥ")}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
        {cfg && !cfg.configured && (
          <p className="pp-note plans__note">{t("Demo mode — set PayPal keys to charge real payments.", "የማሳያ ሁነታ — ትክክለኛ ክፍያ ለመቀበል የ PayPal ቁልፎችን ያዘጋጁ።")}</p>
        )}
      </div>
    </section>
  );
}
