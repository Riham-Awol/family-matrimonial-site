import { useEffect, useState, useCallback, useRef } from "react";
import ProfileCard from "../components/ProfileCard.jsx";
import { useLang } from "../lib/i18n.jsx";
import { useToast } from "../state/toast.jsx";
import { useConfirm } from "../components/ConfirmModal.jsx";
import { useAuth, roleOf } from "../state/auth.jsx";
import { useAppUI } from "../state/appui.jsx";
import { rainHearts } from "../lib/ui.js";
import { COUNTRIES } from "../lib/countries.js";
import API from "../lib/api.js";

const EMPTY = { q: "", religion: "", lifestage: "", familyLifestyle: "", country: "", city: "", community: "", verified: false, sort: "compatibility" };

export default function Matches() {
  const { t } = useLang();
  const { toast, errToast } = useToast();
  const confirm = useConfirm();
  const { user } = useAuth();
  const { openProfile, hasChosen, refreshMyChoice, changeTick, notifyChanged } = useAppUI();
  const [filters, setFilters] = useState(EMPTY);
  const [profiles, setProfiles] = useState([]);
  const [facets, setFacets] = useState({ professions: [], cities: [], communities: [] });
  const [loading, setLoading] = useState(true);
  const timer = useRef(null);

  const load = useCallback(async () => {
    setLoading(true);
    await refreshMyChoice();
    try {
      const params = { ...filters, verified: filters.verified ? "true" : "" };
      const { profiles, facets } = await API.profiles(params);
      setProfiles(profiles); setFacets(facets);
    } catch (e) { errToast(e); }
    finally { setLoading(false); }
  }, [filters, errToast, refreshMyChoice]);

  useEffect(() => { clearTimeout(timer.current); timer.current = setTimeout(load, 220); return () => clearTimeout(timer.current); }, [filters, load]);
  useEffect(() => { load(); /* eslint-disable-next-line */ }, [changeTick]);

  const set = (k) => (e) => setFilters((s) => ({ ...s, [k]: e.target.value }));
  const setChk = (k) => (e) => setFilters((s) => ({ ...s, [k]: e.target.checked }));

  function canChoose(p) {
    return user && roleOf(user) !== "matchmaker" && !hasChosen && p && !p.isSelf
      && (p.matched || p.canSeeDetails || p.interestStatus === "accepted")
      && p.gender && p.gender !== user.gender;
  }
  async function shortlist(id) {
    try { const { shortlisted } = await API.toggleShortlist(id);
      toast(shortlisted ? "❤ " + t("Added to shortlist", "ወደ ተወዳጆች ታክሏል") : t("Removed from shortlist", "ከተወዳጆች ተወግዷል")); load(); }
    catch (e) { errToast(e); }
  }
  async function choose(p) {
    const first = (p.name || "").split(" ")[0];
    const ok = await confirm({ icon: "💍", title: t("Choose " + first + "?", first + "ን ይምረጡ?"),
      message: t("You'll be committed to each other exclusively, and your matchmaker will arrange an in-person meeting.", "እርስ በርስ ብቻ ትጣመዳላችሁ፣ አገናኛችሁም የአካል ግንኙነት ቀጠሮ ያዘጋጃል።"),
      confirmText: t("Yes, choose " + first, "አዎ፣ " + first + "ን ምረጥ") });
    if (!ok) return;
    try { await API.choose(p.id); toast("💍 " + t("Chosen! Your matchmaker has been notified.", "ተመርጧል! አገናኝዎ ተነግሮታል።")); rainHearts(); notifyChanged(); }
    catch (e) { errToast(e); }
  }
  async function surprise() {
    try {
      const { profiles } = await API.profiles({});
      if (!profiles.length) return toast(t("No profiles to surprise you with yet.", "እስካሁን የሚያስገርም ፕሮፋይል የለም።"));
      const pick = profiles[Math.floor(Math.random() * profiles.length)];
      toast("✨ " + t("Surprise! Meet ", "አስገራሚ! ይተዋወቁ ") + pick.name.split(" ")[0]);
      openProfile(pick.id);
    } catch (e) { errToast(e); }
  }

  return (
    <section className="view view--active" id="view-matches">
      <div className="page__head">
        <h1 id="matchesTitle">{t("Discover Family Matches", "የቤተሰብ ተዛማጆችን ያግኙ")}</h1>
        <p id="matchesSub">{t("Know the Family. Discover the Person. Matrimonial matches based on faith, values, culture, and life stage.", "ቤተሰቡን ይወቁ። ሰውን ያግኙ። በእምነት፣ በእሴቶች፣ በባህልና በሕይወት ደረጃ ላይ የተመሰረቱ ተዛማጆች።")}</p>
      </div>
      <div className="filters" id="matchFilters">
        <div className="filters__search">
          <input type="text" id="searchInput" value={filters.q} onChange={set("q")}
            placeholder={t("Search by family origin, ethnicity, city, profession...", "በቤተሰብ መነሻ፣ በብሔር፣ በከተማ፣ በሙያ ይፈልጉ...")} />
        </div>

        <select id="religionFilter" value={filters.religion} onChange={set("religion")}>
          <option value="">{t("Any Religion", "ማንኛውም ሃይማኖት")}</option>
          <option value="Islam">Islam</option>
          <option value="Christianity">Christianity</option>
          <option value="Other">Other</option>
        </select>

        <select id="lifestageFilter" value={filters.lifestage} onChange={set("lifestage")}>
          <option value="">{t("Any Life Stage", "ማንኛውም የሕይወት ደረጃ")}</option>
          <option value="now">{t("Ready Now", "አሁን ዝግጁ")}</option>
          <option value="1year">{t("Within 1 Year", "በ1 ዓመት ውስጥ")}</option>
          <option value="1to2">{t("Within 1–2 Years", "በ1-2 ዓመታት ውስጥ")}</option>
          <option value="exploring">{t("Exploring Seriously", "በእውነት በመፈለግ ላይ")}</option>
        </select>

        <select id="countryFilter" value={filters.country} onChange={set("country")}>
          <option value="">{t("Any Country", "ማንኛውም ሀገር")}</option>
          {COUNTRIES.map((v) => <option key={v}>{v}</option>)}
        </select>
        <select id="cityFilter" value={filters.city} onChange={set("city")}>
          <option value="">{t("Any City", "ማንኛውም ከተማ")}</option>
          {facets.cities.map((v) => <option key={v}>{v}</option>)}
        </select>
        <select id="communityFilter" value={filters.community} onChange={set("community")}>
          <option value="">{t("Any Ethnicity", "ማንኛውም ብሔር")}</option>
          {facets.communities.map((v) => <option key={v}>{v}</option>)}
        </select>

        <label className="chk"><input type="checkbox" id="verifiedFilter" checked={filters.verified} onChange={setChk("verified")} /> <span>{t("Verified families only", "የተረጋገጡ ቤተሰቦች ብቻ")}</span></label>
        
        <select id="sortSelect" value={filters.sort} onChange={set("sort")}>
          <option value="compatibility">{t("Sort: Highest Family Compatibility", "ደርድር፦ ከፍተኛ የቤተሰብ ተስማሚነት")}</option>
          <option value="recent">{t("Sort: Recent Profiles", "ደርድር፦ የቅርብ ጊዜ")}</option>
          <option value="name">{t("Name: A–Z", "ስም፦ ሀ–ፐ")}</option>
        </select>
        <button className="btn btn--ghost btn--sm" id="surpriseBtn" onClick={surprise}>✨ {t("Surprise me", "አስገራሚ")}</button>
        <button className="btn btn--ghost btn--sm" id="clearFilters" onClick={() => setFilters(EMPTY)}>{t("Clear", "አጽዳ")}</button>
      </div>

      <div className="profiles" id="profilesGrid">
        {!loading && profiles.map((p, i) => (
          <ProfileCard key={p.id} p={p} index={i} canChoose={canChoose(p)} onOpen={openProfile} onShortlist={shortlist} onChoose={choose} />
        ))}
      </div>
      {!loading && profiles.length === 0 && (
        <p className="empty" id="profilesEmpty">{t("No profiles match your filters. Try adjusting them.", "ከማጣሪያዎችዎ ጋር የሚስማማ ፕሮፋይል የለም። ማስተካከል ይሞክሩ።")}</p>
      )}
    </section>
  );
}

