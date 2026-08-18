import { useState, useRef, useEffect } from "react";
import { NavLink, Link, Outlet, useNavigate, useLocation } from "react-router-dom";
import Avatar, { BrandLogo } from "./Avatar.jsx";
import NotifBell from "./NotifBell.jsx";
import { useLang } from "../lib/i18n.jsx";
import { useAuth, roleOf, homeRouteForRole } from "../state/auth.jsx";
import { useToast } from "../state/toast.jsx";
import { runReveals } from "../lib/reveal.js";

export default function Layout() {
  const { t, lang, toggle: toggleLang } = useLang();
  const { user, logout } = useAuth();
  const { toast } = useToast();
  const nav = useNavigate();
  const loc = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);
  const [navOpen, setNavOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const menuRef = useRef(null);

  useEffect(() => {
    const onDoc = (e) => { if (menuRef.current && !menuRef.current.contains(e.target)) setMenuOpen(false); };
    const onScroll = () => setScrolled(window.scrollY > 20);
    document.addEventListener("click", onDoc);
    window.addEventListener("scroll", onScroll);
    return () => { document.removeEventListener("click", onDoc); window.removeEventListener("scroll", onScroll); };
  }, []);

  // Re-run reveal/counter observers whenever the route changes.
  useEffect(() => {
    const cleanup = runReveals();
    window.scrollTo({ top: 0, behavior: "instant" in window ? "instant" : "auto" });
    return cleanup;
  }, [loc.pathname]);

  useEffect(() => { document.body.dataset.role = user ? roleOf(user) : ""; }, [user]);

  function doLogout() { logout(); setMenuOpen(false); toast(t("Signed out. Come back soon!", "ወጡ። እንደገና ይምጡ!")); nav("/"); }

  const role = user ? roleOf(user) : null;
  const linkCls = ({ isActive }) => (isActive ? "active" : "");
  const closeNav = () => setNavOpen(false);

  return (
    <>
      <div className="announce" id="announce">
        <span className="announce__inner">
          💍 {t("Ethiopia's trusted matrimonial & family counselling service — find your match with confidence.",
            "የኢትዮጵያ የታመነ የትዳርና የቤተሰብ ምክር አገልግሎት — ተዛማጅዎን በእምነት ያግኙ።")}
        </span>
      </div>

      <header className={"nav" + (scrolled ? " scrolled" : "")} id="nav">
        <div className="nav__inner">
          <button className={"nav__toggle" + (navOpen ? " open" : "")} aria-label="Toggle menu" onClick={() => setNavOpen((o) => !o)}>
            <span></span><span></span><span></span>
          </button>
          <Link className="brand" to={user ? homeRouteForRole(user) : "/"} onClick={closeNav}>
            <BrandLogo />
            <span className="brand__name">{t("Family", "ቤተሰብ")}</span>
          </Link>

          <nav className={"nav__links" + (navOpen ? " open" : "")} id="navLinks" onClick={closeNav}>
            {!user ? (
              <span className="nav__group">
                <NavLink to="/" end className={linkCls}>{t("Home", "መነሻ")}</NavLink>
                <NavLink to="/about" className={linkCls}>{t("About", "ስለ እኛ")}</NavLink>
                <NavLink to="/services" className={linkCls}>{t("Our Services", "አገልግሎቶቻችን")}</NavLink>
                <NavLink to="/pricing" className={linkCls}>{t("Pricing", "ዋጋ")}</NavLink>
                <NavLink to="/contact" className={linkCls}>{t("Contact Us", "አግኙን")}</NavLink>
              </span>
            ) : (
              <span className="nav__group">
                {role === "admin" && <NavLink to="/admin" className={linkCls}>🛠 {t("Admin", "አስተዳዳሪ")}</NavLink>}
                {role === "matchmaker" && <NavLink to="/matchmaker" className={linkCls}>👤 {t("Matchmaker", "አገናኝ")}</NavLink>}
                {(role === "groom" || role === "bride") && (
                  <>
                    <NavLink to="/matches" className={linkCls}>{t("Matches", "ተዛማጆች")}</NavLink>
                    <NavLink to="/mymatch" className={linkCls}>{t("My Match", "የኔ ተዛማጅ")}</NavLink>
                    <NavLink to="/requests" className={linkCls}>{t("Requests", "ጥያቄዎች")}</NavLink>
                    <NavLink to="/appointments" className={linkCls}>📅 {t("Appointments", "ቀጠሮዎች")}</NavLink>
                    <NavLink to="/family" className={linkCls}>{t("My Family", "ቤተሰቤ")}</NavLink>
                    <NavLink to="/connections" className={linkCls}>{t("Connections", "ግንኙነቶች")}</NavLink>
                    <NavLink to="/pricing" className={linkCls}>{t("Plans", "ዕቅዶች")}</NavLink>
                  </>
                )}
              </span>
            )}
          </nav>

          <div className="nav__actions">
            <button className="lang-letter" id="langToggle" onClick={toggleLang} title="Switch language" aria-label="Switch language">
              {lang === "en" ? "አ" : "A"}
            </button>

            {!user ? (
              <button className="profile-btn" id="loginBtn" title={t("Sign in", "ግባ")} aria-label="Sign in" onClick={() => nav("/signin")}>
                <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path fill="currentColor" d="M12 12a5 5 0 1 0 0-10 5 5 0 0 0 0 10Zm0 2c-4.42 0-8 2.24-8 5v1h16v-1c0-2.76-3.58-5-8-5Z" /></svg>
              </button>
            ) : (
              <>
                <NotifBell />
                <div className={"usermenu" + (menuOpen ? " open" : "")} id="userMenu" ref={menuRef}>
                  <button className="usermenu__trigger" id="userMenuBtn" aria-haspopup="true" aria-expanded={menuOpen} onClick={(e) => { e.stopPropagation(); setMenuOpen((o) => !o); }}>
                    <Avatar entity={user} className="usermenu__avatar" />
                    <span>{user.name.split(" ")[0]}</span>
                    <svg className="usermenu__chev" viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path fill="currentColor" d="M7 10l5 5 5-5z" /></svg>
                  </button>
                  {menuOpen && (
                    <div className="usermenu__pop" id="userMenuPop">
                      <div className="usermenu__caret"></div>
                      {role === "matchmaker" && <Link to="/matchmaker" onClick={() => setMenuOpen(false)}>👤 {t("Matchmaker dashboard", "የአገናኝ ዳሽቦርድ")}</Link>}
                      <Link to="/appointments" onClick={() => setMenuOpen(false)}>📅 {t("Appointments", "ቀጠሮዎች")}</Link>
                      {(role === "groom" || role === "bride") && (
                        <>
                          <Link to="/pricing" onClick={() => setMenuOpen(false)}>👑 {t("Membership", "አባልነት")}</Link>
                          <Link to="/mymatch" onClick={() => setMenuOpen(false)}>{t("My Matches", "የኔ ተዛማጆች")}</Link>
                          <Link to="/family" onClick={() => setMenuOpen(false)}>{t("My Family", "ቤተሰቤ")}</Link>
                          <Link to="/motd" onClick={() => setMenuOpen(false)}>💘 {t("Match of the Day", "የዕለቱ ተዛማጅ")}</Link>
                          <Link to="/likes" onClick={() => setMenuOpen(false)}>💕 {t("Who likes you", "ማን ወደዳችሁ")}</Link>
                          <Link to="/visitors" onClick={() => setMenuOpen(false)}>👀 {t("Who viewed me", "ማን እንደተመለከተኝ")}</Link>
                          <Link to="/pricing" className="usermenu__premium" onClick={() => setMenuOpen(false)}>👑 {t("Upgrade plan", "ዕቅድ አሻሽል")}</Link>
                        </>
                      )}
                      <Link to="/account" onClick={() => setMenuOpen(false)}>{t("Edit profile", "ፕሮፋይል አስተካክል")}</Link>
                      <button onClick={doLogout}>{t("Sign out", "ውጣ")}</button>
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      </header>

      <main id="main">
        <Outlet />
      </main>

      <footer className="footer">
        <div className="footer__inner">
          <div className="footer__brand">
            <span className="brand__mark brand__mark--geez" aria-hidden="true">ቤ</span>
            <span className="brand__name">{t("Family", "ቤተሰብ")}</span>
            <p>{t("Bringing hearts and families together, one meaningful match at a time.", "ልቦችንና ቤተሰቦችን በአንድ ትርጉም ባለው ተዛማጅ አንድ ላይ እናገናኛለን።")}</p>
          </div>
          <div className="footer__cols">
            <div>
              <h4>{t("Explore", "ያስሱ")}</h4>
              <Link to="/matches">{t("Matches", "ተዛማጆች")}</Link>
              <Link to="/mymatch">{t("My Match", "የኔ ተዛማጅ")}</Link>
              <Link to="/family">{t("My Family", "ቤተሰቤ")}</Link>
              <Link to="/connections">{t("Connections", "ግንኙነቶች")}</Link>
            </div>
            <div>
              <h4>{t("Account", "መለያ")}</h4>
              <Link to="/signin">{t("Sign In", "ግባ")}</Link>
              <Link to="/create">{t("Create Profile", "ፕሮፋይል ፍጠር")}</Link>
            </div>
            <div>
              <h4>{t("Support", "ድጋፍ")}</h4>
              <Link to="/help">{t("Help Center", "የእገዛ ማዕከል")}</Link>
              <Link to="/privacy">{t("Privacy", "ግላዊነት")}</Link>
              <Link to="/contact">{t("Contact", "አግኙን")}</Link>
            </div>
          </div>
        </div>
        <div className="footer__bar">
          <p>© {new Date().getFullYear()} Family. {t("Made with ❤ for families everywhere.", "ለቤተሰቦች ሁሉ በ❤ የተሰራ።")}</p>
        </div>
      </footer>
    </>
  );
}
