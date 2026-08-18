/* =========================================================
   Family — Application logic (API-driven)
   ========================================================= */
(function () {
  "use strict";
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));

  let currentUser = null;
  let facets = { professions: [], cities: [], communities: [] };
  let myChoice = null;               // my active exclusive choice (or null)
  const iHaveChosen = () => !!myChoice;

  /* ---------- Toast ---------- */
  let toastTimer;
  function toast(msg) {
    const el = $("#toast");
    el.innerHTML = msg;
    el.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove("show"), 2800);
  }
  const errToast = (e) => toast("&#9888;&#65039; " + (e && e.message ? e.message : "Something went wrong"));

  /* ---------- Nav + Router (multi-view SPA) ---------- */
  const nav = $("#nav"), navLinks = $("#navLinks");
  window.addEventListener("scroll", () => nav.classList.toggle("scrolled", window.scrollY > 20));
  $("#navToggle").addEventListener("click", (e) => { e.currentTarget.classList.toggle("open"); navLinks.classList.toggle("open"); });

  const VIEWS = ["home", "about", "services", "pricing", "contact", "privacy", "help", "matches", "mymatch", "family", "connections", "signin", "create", "visitors", "likes", "requests", "appointments", "matchmaker", "admin", "motd"];
  const GATED = ["mymatch", "family", "connections", "visitors", "likes", "requests", "appointments", "matchmaker", "admin", "motd"];
  let currentView = "home";

  let suppressHash = false;   // set when showView changes the hash itself, so its echoed hashchange is ignored
  function showView(name, opts = {}) {
    if (!VIEWS.includes(name)) name = "home";
    if (GATED.includes(name) && !currentUser) name = "signin";
    if (typeof stopChatPollers === "function") stopChatPollers();   // stop course chats when leaving a view
    currentView = name;
    $$(".view").forEach((v) => v.classList.toggle("view--active", v.id === "view-" + name));
    $$(".nav__links a[data-view]").forEach((a) => a.classList.toggle("active", a.dataset.view === name));
    navLinks.classList.remove("open"); $("#navToggle").classList.remove("open"); closeUserMenu();
    if ((location.hash.slice(1) || "home") !== name) {
      // Use replaceState (no hashchange) when skipping the auto-load, so the
      // hashchange handler doesn't re-run and clobber a custom render.
      // Otherwise set the hash but suppress the echoed hashchange event so the
      // view isn't rendered/loaded twice (which looked like a refresh blink).
      if (opts.replace || opts.skipLoad) history.replaceState(null, "", "#" + name);
      else { suppressHash = true; location.hash = name; }
    }
    window.scrollTo({ top: 0, behavior: opts.instant ? "auto" : "smooth" });
    if (name === "home") loadGlobe();
    if (name === "matches" && !opts.skipLoad) loadProfiles();
    if (name === "mymatch" && currentUser) { loadPreferencesIntoForm(); loadMatches(); }
    if (name === "family" && currentUser) loadFamily();
    if (name === "connections" && currentUser) loadConnections();
    if (name === "pricing") renderPlans();
    if (name === "visitors" && currentUser) renderVisitors();
    if (name === "likes" && currentUser) renderLikes();
    if (name === "requests" && currentUser) renderRequests();
    if (name === "appointments" && currentUser) loadAppointments();
    if (name === "matchmaker" && currentUser) loadMatchmaker();
    if (name === "admin" && currentUser) loadAdmin();
    if (name === "motd" && currentUser) loadMotd(); else stopMotdTimer();
    if (name === "signin") setTimeout(() => { const el = $("#lgEmail"); if (el) el.focus(); }, 80);
    if (name === "create") wizardEnter();
    watchReveals();
  }
  document.addEventListener("click", (e) => {
    const link = e.target.closest("[data-view]");
    if (!link) return;
    e.preventDefault();
    showView(link.dataset.view);
  });
  window.addEventListener("hashchange", () => {
    // Ignore the hashchange we triggered ourselves in showView (prevents a
    // double render/load — the "refresh blink"). Real hash navigation and the
    // browser back/forward buttons still work.
    if (suppressHash) { suppressHash = false; return; }
    showView(location.hash.slice(1) || "home", { replace: true });
  });

  // Mobile menu shortcuts (reuse the top-bar action buttons that are hidden on mobile)
  const closeMobileMenu = () => { navLinks.classList.remove("open"); $("#navToggle").classList.remove("open"); };
  $("#mFav").addEventListener("click", () => { closeMobileMenu(); $("#shortlistBtn").click(); });
  $("#mSent").addEventListener("click", () => { closeMobileMenu(); $("#interestsBtn").click(); });

  const revObs = new IntersectionObserver((entries) => entries.forEach((en) => { if (en.isIntersecting) { en.target.classList.add("in"); revObs.unobserve(en.target); } }), { threshold: 0.12 });
  const watchReveals = () => $$(".reveal:not(.in)").forEach((el) => revObs.observe(el));
  watchReveals();

  const cntObs = new IntersectionObserver((entries) => entries.forEach((en) => {
    if (!en.isIntersecting) return;
    const el = en.target, target = +el.dataset.count, dur = 1600, start = performance.now();
    (function tick(now) {
      const p = Math.min((now - start) / dur, 1), eased = 1 - Math.pow(1 - p, 3);
      el.textContent = Math.floor(eased * target).toLocaleString();
      if (p < 1) requestAnimationFrame(tick); else el.textContent = target.toLocaleString() + "+";
    })(start);
    cntObs.unobserve(el);
  }), { threshold: 0.5 });
  $$("[data-count]").forEach((el) => cntObs.observe(el));

  /* =======================================================
     AUTH
     ======================================================= */
  function openAuth() { showView("signin"); }
  $("#loginBtn").addEventListener("click", () => showView("signin"));

  $("#loginForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    try {
      const email = $("#lgEmail").value;
      const res = await API.login({ email, password: $("#lgPassword").value });
      $("#loginForm").reset(); $("#authErr").hidden = true;
      if (res.requiresVerification) {   // unverified account — verify first
        openVerify(res.email || email, res.emailSent !== false, { welcome: null });
        return;
      }
      API.setToken(res.token);
      await onAuthed(res.user);
      toast(t("Welcome back, ", "እንኳን ደህና መጡ ") + res.user.name.split(" ")[0] + "! &#128075;");
      showView(homeViewForRole(res.user));
    } catch (err) { const el = $("#authErr"); el.textContent = err.message; el.hidden = false; }
  });

  /* ---------- Email verification (after sign up / unverified login) ---------- */
  const verifyModal = $("#verifyModal");
  let verifyCtx = null;   // { email, prefs, welcome }
  function openVerify(email, emailSent, opts = {}) {
    verifyCtx = { email, prefs: opts.prefs || null, welcome: opts.welcome };
    $("#verifyEmail").textContent = email;
    $("#verifyCode").value = "";
    const err = $("#verifyErr");
    if (!emailSent) { err.textContent = t("We couldn't send the email automatically — tap Resend code.", "ኢሜይሉን በራስ-ሰር መላክ አልቻልንም — «ኮድ እንደገና ላክ» ይንኩ።"); err.hidden = false; }
    else err.hidden = true;
    verifyModal.hidden = false;
    document.body.style.overflow = "hidden";
    setTimeout(() => $("#verifyCode").focus(), 60);
  }
  function closeVerify() { verifyModal.hidden = true; document.body.style.overflow = ""; verifyCtx = null; }
  verifyModal.addEventListener("click", (e) => { if (e.target.matches("[data-close]")) closeVerify(); });
  $("#verifyForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!verifyCtx) return;
    const err = $("#verifyErr");
    try {
      const { token, user } = await API.verifyEmail(verifyCtx.email, $("#verifyCode").value.trim());
      API.setToken(token);
      const ctx = verifyCtx;
      closeVerify();
      await onAuthed(user);
      if (ctx.prefs) { try { await API.savePreferences(ctx.prefs); await loadPreferencesIntoForm(); await loadMatches(); } catch (e2) {} }
      toast(ctx.welcome || (t("Email verified! Welcome, ", "ኢሜይል ተረጋግጧል! እንኳን ደህና መጡ ") + user.name.split(" ")[0] + " &#9989;"));
      showView(homeViewForRole(user));
    } catch (er) { err.textContent = er.message; err.hidden = false; }
  });
  $("#verifyResend").addEventListener("click", async (e) => {
    e.preventDefault();
    if (!verifyCtx) return;
    const err = $("#verifyErr");
    try { await API.resendCode(verifyCtx.email); err.hidden = true; toast(t("New code sent — check your inbox.", "አዲስ ኮድ ተልኳል — መልዕክት ሳጥንዎን ይመልከቱ።")); }
    catch (er) { err.textContent = er.message; err.hidden = false; }
  });

  /* ---------- Membership tiers (free / plus $50 / pro $70) ---------- */
  const subModal = $("#subModal");
  const TIER_LABELS = { free: t("Free", "ነፃ"), plus: t("Plus", "ፕላስ"), pro: t("Pro", "ፕሮ") };
  async function openSub() {
    $("#subErr").hidden = true;
    subModal.hidden = false; document.body.style.overflow = "hidden";
    const list = $("#tierList"); list.innerHTML = `<div class="motd__loading">…</div>`;
    try {
      await ensureBillingCfg();
      const s = await API.subscription();
      const cur = (id, price) => id === "free" ? t("Free", "ነፃ") : (s.currency === "USD" ? "$" : "") + price + (s.currency !== "USD" ? " " + s.currency : "");
      $("#subStatus").textContent = s.tier && s.tier !== "free"
        ? t("Current plan: ", "የአሁኑ ዕቅድ፡ ") + (TIER_LABELS[s.tier] || s.tier) + (s.tierUntil ? t(" (until ", " (እስከ ") + new Date(s.tierUntil).toLocaleDateString() + ")" : "")
        : t("You're on the Free plan.", "በነፃ ዕቅድ ላይ ነዎት።");
      list.innerHTML = "";
      s.tiers.forEach((tier) => {
        const current = s.tier === tier.id || (s.tier === "free" && tier.id === "free");
        const card = document.createElement("div");
        card.className = "tier" + (tier.id === "pro" ? " tier--pro" : "") + (current ? " tier--current" : "");
        card.innerHTML = `
          <div class="tier__name">${TIER_LABELS[tier.id] || tier.name}${tier.id === "pro" ? " &#11088;" : ""}</div>
          <div class="tier__price">${cur(tier.id, tier.price)}${tier.id !== "free" ? `<span>/${t("mo", "ወር")}</span>` : ""}</div>
          <ul class="tier__perks">${tier.perks.map((p) => `<li>${esc(p)}</li>`).join("")}</ul>
          ${tier.id === "free"
            ? `<button class="btn btn--ghost btn--sm" disabled>${current ? t("Current", "የአሁኑ") : t("Free", "ነፃ")}</button>`
            : `<button class="btn ${tier.id === "pro" ? "btn--gold" : "btn--primary"} btn--sm" data-tier="${tier.id}">${current ? t("Extend", "አራዝም") : t("Choose", "ምረጥ")}</button>`}`;
        const btn = card.querySelector("[data-tier]");
        if (btn) btn.addEventListener("click", () => {
          if (billingCfg && billingCfg.configured && billingCfg.paypalClientId) {
            redirectToPayPal(tier.id);   // redirect to PayPal to pay
          } else {
            subscribeTier(tier.id);      // demo mode (no PayPal keys configured)
          }
        });
        list.appendChild(card);
      });
    } catch (e) { list.innerHTML = ""; const el = $("#subErr"); el.textContent = e.message; el.hidden = false; }
  }
  async function subscribeTier(tier) {
    $("#subErr").hidden = true;
    try {
      const { user } = await API.subscribe(tier);
      currentUser = user; updateAuthUI();
      closeSub();
      toast("&#128081; " + t((tier === "pro" ? "Pro" : "Plus") + " plan active!", (tier === "pro" ? "ፕሮ" : "ፕላስ") + " ዕቅድ ንቁ ሆኗል!"));
    } catch (e) { const el = $("#subErr"); el.textContent = e.message; el.hidden = false; }
  }
  function closeSub() { subModal.hidden = true; document.body.style.overflow = ""; }
  subModal.addEventListener("click", (e) => { if (e.target.matches("[data-close]")) closeSub(); });
  const membershipBtn = $("#membershipBtn");
  if (membershipBtn) membershipBtn.addEventListener("click", () => { closeUserMenu(); openSub(); });

  /* ---------- Animated profile menu ---------- */
  const userMenu = $("#userMenu"), userMenuBtn = $("#userMenuBtn"), userMenuPop = $("#userMenuPop");
  function openUserMenu() { userMenuPop.hidden = false; requestAnimationFrame(() => userMenu.classList.add("open")); userMenuBtn.setAttribute("aria-expanded", "true"); }
  function closeUserMenu() { userMenu.classList.remove("open"); userMenuBtn.setAttribute("aria-expanded", "false"); setTimeout(() => { if (!userMenu.classList.contains("open")) userMenuPop.hidden = true; }, 220); }
  userMenuBtn.addEventListener("click", (e) => { e.stopPropagation(); userMenu.classList.contains("open") ? closeUserMenu() : openUserMenu(); });
  document.addEventListener("click", (e) => { if (!e.target.closest("#userMenu")) closeUserMenu(); });
  // Any navigation link inside the menu closes it after acting.
  userMenuPop.addEventListener("click", (e) => { if (e.target.closest("a[data-view]")) closeUserMenu(); });

  $("#logoutBtn").addEventListener("click", () => {
    API.logout(); Socket.disconnect(); currentUser = null; clearInterval(notifPoll);
    updateAuthUI(); closeChat(); closeUserMenu();
    toast(t("Signed out. Come back soon!", "ወጡ። እንደገና ይምጡ!"));
    showView("home");
  });

  const roleOf = (u) => (u && u.role) || (u && u.gender === "Female" ? "bride" : "groom");
  // Landing view after sign-in, per role.
  const homeViewForRole = (u) => roleOf(u) === "admin" ? "admin" : roleOf(u) === "matchmaker" ? "matchmaker" : "matches";
  function updateAuthUI() {
    const authed = !!currentUser;
    $("#loginBtn").hidden = authed;
    $("#userMenu").hidden = !authed;
    $$("[data-auth-only]").forEach((el) => (el.hidden = !authed));
    $("#chat").hidden = true;                 // chat removed from the mediated flow
    document.body.dataset.role = authed ? roleOf(currentUser) : "";
    // Guest nav (marketing) vs dashboard nav (app)
    $("#navGuest").hidden = authed;
    $("#navDash").hidden = !authed;
    if (authed) {
      const premium = currentUser.plan === "premium";
      $("#userMenuBtn").innerHTML = avatarHTML(currentUser, "usermenu__avatar") +
        "<span>" + esc(currentUser.name.split(" ")[0]) + (premium ? " <span class='crown' title='Premium'>&#128081;</span>" : "") + "</span>" +
        "<svg class='usermenu__chev' viewBox='0 0 24 24' width='16' height='16' aria-hidden='true'><path fill='currentColor' d='M7 10l5 5 5-5z'/></svg>";
      const gp = $("#goPremiumBtn"); if (gp) gp.hidden = premium;
    }
    if (!authed && GATED.includes(currentView)) showView("home");
  }

  let notifPoll = null;
  async function onAuthed(user) {
    currentUser = user;
    updateAuthUI();
    Socket.connect();
    await Promise.all([
      loadProfiles(), loadPreferencesIntoForm(),
      loadMatches(), refreshUnread(), refreshShortlistCount(), refreshInterestBadge(), refreshNotifications(),
      refreshVisitorsBadge(), refreshLikesBadge(), refreshRequestsBadge(),
    ]);
    loadConversations();
    // Poll notifications/messages periodically (works even without WebSocket, e.g. on Vercel).
    clearInterval(notifPoll);
    notifPoll = setInterval(() => { if (currentUser) { refreshNotifications(); refreshUnread(); refreshVisitorsBadge(); refreshLikesBadge(); refreshRequestsBadge(); } }, 20000);
  }

  /* =======================================================
     PHOTO UPLOAD (register + family)
     ======================================================= */
  let rgPhotoUrl = null, fmPhotoUrl = null;
  function wirePhoto(inputId, previewId, onUrl) {
    const input = $("#" + inputId), preview = $("#" + previewId);
    input.addEventListener("change", async () => {
      const file = input.files[0];
      if (!file) return;
      preview.classList.add("loading");
      try {
        const { url } = await API.upload(file);
        onUrl(url);
        preview.style.backgroundImage = "url('" + url + "')";
        preview.classList.add("has-photo");
        preview.textContent = "";
      } catch (err) { errToast(err); }
      finally { preview.classList.remove("loading"); }
    });
  }
  wirePhoto("rgPhoto", "rgPhotoPreview", (u) => (rgPhotoUrl = u));
  wirePhoto("fmPhoto", "fmPhotoPreview", (u) => (fmPhotoUrl = u));

  /* =======================================================
     PROFILES / SEARCH
     ======================================================= */
  const grid = $("#profilesGrid");
  const F = {
    q: $("#searchInput"), profession: $("#professionFilter"),
    country: $("#countryFilter"), city: $("#cityFilter"), community: $("#communityFilter"), ageMin: $("#ageMin"),
    ageMax: $("#ageMax"), verified: $("#verifiedFilter"), sort: $("#sortSelect"),
  };

  function fillSelect(sel, values, label) {
    const cur = sel.value;
    sel.innerHTML = '<option value="">' + label + "</option>" + values.map((v) => `<option>${esc(v)}</option>`).join("");
    sel.value = cur;
  }
  function applyFacets() {
    fillSelect(F.profession, facets.professions, t("Any Profession", "ማንኛውም ሙያ"));
    // Country dropdown: full world list (so you can pick any country).
    fillSelect(F.country, typeof COUNTRIES !== "undefined" ? COUNTRIES : (facets.countries || []), t("Any Country", "ማንኛውም ሀገር"));
    fillSelect(F.city, facets.cities, t("Any City", "ማንኛውም ከተማ"));
    fillSelect(F.community, facets.communities, t("Any Community", "ማንኛውም ማህበረሰብ"));
  }

  function currentFilters() {
    return {
      q: F.q.value.trim(), profession: F.profession.value,
      country: F.country.value, city: F.city.value, community: F.community.value,
      ageMin: F.ageMin.value, ageMax: F.ageMax.value,
      verified: F.verified.checked ? "true" : "", sort: F.sort.value,
    };
  }

  // The Matches view is reused to show Favourites and Interests-sent; the
  // search/filter bar belongs to browsing only, so toggle it (and the page
  // heading) per mode. Filters live ONLY in the browse mode of this view.
  function setMatchesMode(mode) {
    const filters = $("#matchFilters"), title = $("#matchesTitle"), sub = $("#matchesSub");
    if (filters) filters.hidden = mode !== "browse";
    if (!title || !sub) return;
    if (mode === "favourites") {
      title.textContent = t("Your favourites", "ተወዳጆችዎ");
      sub.textContent = t("Profiles you saved with the heart.", "በልብ ያስቀመጧቸው ፕሮፋይሎች።");
    } else if (mode === "sent") {
      title.textContent = t("Interests you sent", "የላኩት ፍላጎቶች");
      sub.textContent = t("People you expressed interest in — grouped by whether they accepted.", "ፍላጎት የገለጹላቸው ሰዎች — በተቀበሉና ባልተቀበሉ ተከፍለው።");
    } else {
      title.textContent = t("Find your match", "ተዛማጅዎን ያግኙ");
      sub.textContent = t("Explore verified profiles with powerful search and filters.", "የተረጋገጡ ፕሮፋይሎችን በኃይለኛ ፍለጋና ማጣሪያ ይመልከቱ።");
    }
  }

  async function loadProfiles() {
    setMatchesMode("browse");
    grid.classList.remove("grid--locked");
    const ex = $(".likes-cta"); if (ex) ex.remove();
    await refreshMyChoice();
    try {
      const { profiles, facets: fc } = await API.profiles(currentFilters());
      facets = fc; applyFacets();
      renderProfilesInto(grid, profiles, $("#profilesEmpty"));
    } catch (err) { errToast(err); }
  }

  function renderProfilesInto(container, list, emptyEl) {
    container.innerHTML = "";
    if (emptyEl) emptyEl.hidden = list.length > 0;
    list.forEach((p, i) => container.appendChild(profileCard(p, i)));
  }

  // Render several titled groups of profiles into one grid (full-width headers).
  function renderGroups(container, groups, emptyEl) {
    container.innerHTML = "";
    let total = 0, n = 0;
    groups.forEach((g) => {
      const items = g.items || g.profiles || [];
      if (!items.length) return;
      total += items.length;
      const head = document.createElement("div");
      head.className = "grid-group-head";
      head.innerHTML = `<span>${g.icon || ""} ${esc(g.title)}</span><span class="pill">${items.length}</span>`;
      container.appendChild(head);
      const render = g.render || ((p) => profileCard(p, n++));
      items.forEach((p) => container.appendChild(render(p)));
    });
    if (emptyEl) emptyEl.hidden = total > 0;
    return total;
  }

  function profileCard(p, i) {
    const el = document.createElement("article");
    el.className = "pcard" + (p.matched ? " pcard--matched" : "");
    el.style.animationDelay = (i * 45) + "ms";
    const scoreRing = p.matchScore != null ? `<div class="pcard__score" style="--v:${p.matchScore}"><span>${p.matchScore}%</span></div>` : "";
    el.innerHTML = `
      <div class="pcard__top ${p.boosted ? "pcard__top--boosted" : ""}" style="background:${color(p.color)}">
        ${avatarHTML(p, "pcard__avatar")}
        ${p.matched ? `<div class="pcard__matched" title="Matched">&#10084; ${t("Matched", "ተዛምዷል")}</div>` : ""}
        ${p.boosted && !p.matched ? `<div class="pcard__spotlight" title="Spotlight">&#9889; ${t("Spotlight", "ስፖትላይት")}</div>` : ""}
        ${p.verified ? `<div class="pcard__verified">&#10003; ${t("Verified", "የተረጋገጠ")}</div>` : ""}
        ${scoreRing}
      </div>
      <div class="pcard__body">
        <div class="pcard__name">${esc(p.name)}${p.plan === "premium" ? ` <span class="crown" title="Premium">&#128081;</span>` : ""}</div>
        <div class="pcard__meta">${p.birthPlace ? "&#128205; " + esc(p.birthPlace) : (p.gender === "Female" ? t("Bride", "ሙሽሪት") : t("Groom", "ሙሽራ"))} &middot; ${esc(p.city)}${p.country ? ", " + esc(p.country) : ""}</div>
        <div class="pcard__tags"><span class="tag tag--rose">${esc(p.profession)}</span>${p.religion ? `<span class="tag">${esc(p.religion)}</span>` : ""}</div>
        ${p.matchReasons && p.matchReasons.length ? `<ul class="pcard__reasons">${p.matchReasons.slice(0,3).map((r) => `<li>&#10003; ${esc(r)}</li>`).join("")}</ul>` : ""}
        <div class="pcard__actions">
          <button class="btn btn--primary btn--sm view-btn">${t("View Profile", "ፕሮፋይል ተመልከት")}</button>
          <button class="heart-btn ${p.shortlisted ? "active" : ""}" title="Shortlist" aria-label="Shortlist">${p.shortlisted ? "&#10084;" : "&#9825;"}</button>
        </div>
        ${canChoose(p) ? `<button class="btn btn--gold choose-btn pcard__choose" type="button">&#128141; ${t("Choose", "ምረጥ")}</button>` : ""}
        ${p.matchScore != null ? `<button class="btn btn--ghost btn--sm ai-btn" type="button">&#10024; ${t("Smart match insight", "ብልህ ተዛማጅ ግንዛቤ")}</button><div class="ai-insight" hidden></div>` : ""}
      </div>`;
    el.querySelector(".view-btn").addEventListener("click", () => openProfile(p.id));
    el.querySelector(".pcard__top").addEventListener("click", () => openProfile(p.id));
    el.querySelector(".heart-btn").addEventListener("click", (e) => { e.stopPropagation(); toggleShortlist(p.id); });
    const chooseBtn = el.querySelector(".choose-btn");
    if (chooseBtn) chooseBtn.addEventListener("click", (e) => { e.stopPropagation(); chooseBride(p); });
    const aiBtn = el.querySelector(".ai-btn");
    if (aiBtn) aiBtn.addEventListener("click", (e) => { e.stopPropagation(); runAIInsight(p, aiBtn, el.querySelector(".ai-insight")); });
    return el;
  }

  // Keep the "have I chosen someone?" state fresh so Choose/interest buttons
  // disappear across the app once a commitment exists.
  async function refreshMyChoice() {
    if (!currentUser || roleOf(currentUser) === "matchmaker" || roleOf(currentUser) === "admin") { myChoice = null; return; }
    try { myChoice = (await API.myChoice()).choice || null; } catch (e) { myChoice = null; }
  }
  // A member may "choose" someone they've matched with (opposite gender), but
  // only while they haven't already committed to someone else.
  function canChoose(p) {
    return currentUser && roleOf(currentUser) !== "matchmaker" && !iHaveChosen() && p && !p.isSelf
      && (p.matched || p.canSeeDetails || p.interestStatus === "accepted")
      && p.gender && p.gender !== currentUser.gender;
  }
  async function chooseBride(p) {
    const first = (p.name || "").split(" ")[0];
    const ok = await confirmModal({
      icon: "&#128141;",
      title: t("Choose " + first + "?", first + "ን ይምረጡ?"),
      message: t("You'll be committed to each other exclusively, no one else can contact either of you, and your matchmaker will arrange an in-person meeting.",
        "እርስ በርስ ብቻ ትጣመዳላችሁ፣ ሌላ ማንም ሊያገኛችሁ አይችልም፣ አገናኛችሁም የአካል ግንኙነት ቀጠሮ ያዘጋጃል።"),
      confirmText: t("Yes, choose " + first, "አዎ፣ " + first + "ን ምረጥ"),
      cancelText: t("Cancel", "ተወው"),
    });
    if (!ok) return;
    try {
      const res = await API.choose(p.id);
      if (res.matchmakerFound === false) toast(t("Chosen! A matchmaker for your community will be assigned soon.", "ተመርጧል! ለማህበረሰብዎ አገናኝ በቅርቡ ይመደባል።"));
      else toast("&#128141; " + t("Chosen! Your matchmaker has been notified and will set your appointment.", "ተመርጧል! አገናኝዎ ተነግሮታል፣ ቀጠሮዎን ያዘጋጃል።"));
      rainHearts();
      refreshNotifications();
      myChoice = res.choice || myChoice;   // commit locally so buttons update immediately
      if (currentView === "matches") loadProfiles();
    } catch (e) { errToast(e); }
  }

  // In-app confirmation card (replaces the browser confirm dialog).
  function confirmModal({ icon, title, message, confirmText, cancelText, danger }) {
    return new Promise((resolve) => {
      const back = document.createElement("div");
      back.className = "cmodal";
      back.innerHTML = `
        <div class="cmodal__card" role="dialog" aria-modal="true">
          ${icon ? `<div class="cmodal__icon">${icon}</div>` : ""}
          <div class="cmodal__title">${esc(title)}</div>
          <p class="cmodal__msg">${esc(message)}</p>
          <div class="cmodal__actions">
            <button class="btn btn--ghost cmodal__cancel">${esc(cancelText || t("Cancel", "ተወው"))}</button>
            <button class="btn ${danger ? "btn--danger" : "btn--gold"} cmodal__ok">${esc(confirmText || t("Confirm", "አረጋግጥ"))}</button>
          </div>
        </div>`;
      document.body.appendChild(back);
      document.body.style.overflow = "hidden";
      const close = (val) => { back.classList.remove("open"); document.body.style.overflow = ""; setTimeout(() => back.remove(), 180); resolve(val); };
      back.querySelector(".cmodal__cancel").addEventListener("click", () => close(false));
      back.querySelector(".cmodal__ok").addEventListener("click", () => close(true));
      back.addEventListener("click", (e) => { if (e.target === back) close(false); });
      document.addEventListener("keydown", function esc2(ev) { if (ev.key === "Escape") { close(false); document.removeEventListener("keydown", esc2); } });
      requestAnimationFrame(() => back.classList.add("open"));
    });
  }

  // Fetch and render an AI compatibility insight into a card.
  const aiCache = {};
  async function runAIInsight(p, btn, box) {
    if (!box) return;
    if (aiCache[p.id]) { box.hidden = !box.hidden; return; }
    btn.disabled = true;
    const original = btn.innerHTML;
    btn.innerHTML = "&#10024; " + t("Analysing…", "በመተንተን ላይ…");
    try {
      const { analysis, aiPowered } = await API.aiCompatibility(p.id);
      aiCache[p.id] = true;
      const list = (arr, cls) => (arr && arr.length) ? `<ul class="ai-insight__list ${cls}">${arr.map((s) => `<li>${esc(s)}</li>`).join("")}</ul>` : "";
      box.innerHTML = `
        <div class="ai-insight__head"><span class="ai-insight__score">${analysis.score}%</span><b>${esc(analysis.headline)}</b></div>
        ${list(analysis.shared, "ai-insight__shared")}
        ${analysis.considerations && analysis.considerations.length ? `<div class="ai-insight__label">${t("Worth a conversation", "ለውይይት የሚገባ")}</div>` + list(analysis.considerations, "ai-insight__cons") : ""}
        ${analysis.icebreaker ? `<div class="ai-insight__ice"><span>${t("Icebreaker", "የመክፈቻ ቃል")}:</span> ${esc(analysis.icebreaker)}</div>` : ""}
        <div class="ai-insight__by">&#10024; ${t("Family smart compatibility", "የ Family ብልህ ተስማሚነት")}</div>`;
      box.hidden = false;
      Lang.apply(box);
    } catch (err) { errToast(err); }
    finally { btn.disabled = false; btn.innerHTML = original; Lang.apply(btn); }
  }

  let searchTimer;
  Object.values(F).forEach((f) => f.addEventListener("input", () => { clearTimeout(searchTimer); searchTimer = setTimeout(loadProfiles, 220); }));
  $("#clearFilters").addEventListener("click", () => {
    F.q.value = ""; F.profession.value = ""; F.country.value = ""; F.city.value = "";
    F.community.value = ""; F.ageMin.value = ""; F.ageMax.value = ""; F.verified.checked = false; F.sort.value = "recent";
    loadProfiles();
  });

  /* ---------- Shortlist ---------- */
  async function toggleShortlist(id) {
    if (!currentUser) { openAuth(); return; }
    try {
      const { shortlisted } = await API.toggleShortlist(id);
      toast(shortlisted ? "Added to shortlist &#10084;" : "Removed from shortlist");
      await loadProfiles();
      await refreshShortlistCount();
      if (!$("#profileModal").hidden) refreshModalState(id);
      if (!$("#matchGrid").children.length === false) loadMatches();
    } catch (err) { errToast(err); }
  }
  async function refreshShortlistCount() {
    if (!currentUser) return;
    try { const { profiles } = await API.shortlist(); const b = $("#shortlistCount"); b.textContent = profiles.length; b.hidden = profiles.length === 0; } catch (e) {}
  }
  // Heart icon → Favourites (shortlist)
  $("#shortlistBtn").addEventListener("click", async () => {
    if (!currentUser) return openAuth();
    try {
      const { profiles } = await API.shortlist();
      showView("matches", { skipLoad: true });
      setMatchesMode("favourites");
      const ex = $(".likes-cta"); if (ex) ex.remove();
      grid.classList.remove("grid--locked");
      renderProfilesInto(grid, profiles, $("#profilesEmpty"));
      $("#profilesEmpty").textContent = t("No favourites yet. Tap the heart on a profile to save it.", "እስካሁን ተወዳጆች የሉም። ለማስቀመጥ በፕሮፋይል ላይ ያለውን ልብ ይንኩ።");
      toast("&#10084; " + t("Your favourites (", "ተወዳጆችዎ (") + profiles.length + ")");
    } catch (err) { errToast(err); }
  });

  /* Render the detailed intake info grouped by section (bilingual). */
  function detailsSectionHTML(details) {
    if (!details || !Object.keys(details).length) return "";
    let html = "";
    FORM_SCHEMA.forEach((sec) => {
      if (sec.id === "account") return;
      const rows = sec.fields
        .filter((f) => !f.core && details[f.id] != null && details[f.id] !== "" && !(Array.isArray(details[f.id]) && !details[f.id].length))
        .map((f) => `<div class="mp__item"><span>${t(f.en, f.am)}</span><b>${esc(detailDisplayValue(f, details[f.id]))}</b></div>`);
      if (rows.length) html += `<div class="mp__section"><h4>${t(sec.en, sec.am)}</h4><div class="mp__grid">${rows.join("")}</div></div>`;
    });
    return html;
  }

  /* ---------- Profile modal (basic popup; details unlock on accepted interest) ---------- */
  let modalProfileId = null;
  async function openProfile(id) {
    try {
      const { profile: p } = await API.profile(id);
      modalProfileId = id;
      const fam = p.family || [];
      // Locked detail area shown when we can't yet see the full profile.
      let detailArea = "";
      if (p.canSeeDetails) {
        const gallery = (p.photos && p.photos.length)
          ? `<div class="mp__section"><h4>${t("Gallery", "ማዕከል")}</h4><div class="mp__gallery">${p.photos.map((u) => `<div class="mp__gphoto" style="background-image:url('${esc(u)}')"></div>`).join("")}</div></div>`
          : "";
        detailArea = gallery + detailsSectionHTML(p.details) +
          (fam.length ? `<div class="mp__section"><h4>${t("Family", "ቤተሰብ")} (${fam.length})</h4><div class="mp__chips">${fam.map((m) => `<span class="mp__chip">${esc(m.name)} &middot; ${esc(m.relation)}${m.profession ? " &middot; " + esc(m.profession) : ""}</span>`).join("")}</div></div>` : "");
      } else if (currentUser && !p.isSelf) {
        const waiting = p.interestStatus === "pending";
        detailArea = `<div class="mp__locked">
          <div class="mp__locked-ic">&#128274;</div>
          <p>${waiting
            ? t("Interest sent — you'll see the full profile once they accept.", "ፍላጎት ተልኳል — ሲቀበሉ ሙሉ ፕሮፋይሉን ያያሉ።")
            : t("Express interest to request the full profile. It unlocks when they accept.", "ሙሉ ፕሮፋይሉን ለማየት ፍላጎትዎን ይግለጹ። ሲቀበሉ ይከፈታል።")}</p>
        </div>`;
      }
      $("#modalPanel").innerHTML = `
        <div class="mp__cover" style="background:${color(p.color)}">
          ${avatarHTML(p, "mp__avatar")}
          <button class="mp__close" data-close aria-label="Close">&times;</button>
        </div>
        <div class="mp__body">
          <div class="mp__name">${esc(p.name)} ${p.verified ? `<span class="pcard__verified" style="position:static">&#10003; ${t("Verified", "የተረጋገጠ")}</span>` : ""}</div>
          <div class="mp__meta">${p.age} ${t("yrs", "ዓመት")} &middot; ${p.gender === "Female" ? t("Bride", "ሙሽሪት") : t("Groom", "ሙሽራ")} &middot; ${esc(p.city)}</div>
          <p class="mp__about">${esc(p.about || t("No description provided.", "መግለጫ አልተሰጠም።"))}</p>
          <div class="mp__grid">
            <div class="mp__item"><span>${t("Profession", "ሙያ")}</span><b>${esc(p.profession)}</b></div>
            <div class="mp__item"><span>${t("Community", "ማህበረሰብ")}</span><b>${esc(p.community || "—")}</b></div>
            <div class="mp__item"><span>${t("Location", "አድራሻ")}</span><b>${esc(p.city)}</b></div>
            <div class="mp__item"><span>${t("Age", "ዕድሜ")}</span><b>${p.age} ${t("years", "ዓመት")}</b></div>
          </div>
          ${detailArea}
          <div class="mp__actions" id="mpActions"></div>
        </div>`;
      $("#profileModal").hidden = false;
      document.body.style.overflow = "hidden";
      renderModalActions(p);
    } catch (err) { errToast(err); }
  }
  function renderModalActions(p) {
    const box = $("#mpActions");
    if (!currentUser) {
      box.innerHTML = `<button class="btn btn--primary" id="mpSignin">${t("Sign in to connect", "ለመገናኘት ይግቡ")}</button>`;
      $("#mpSignin").addEventListener("click", () => { closeModal(); openAuth(); });
      return;
    }
    if (p.isSelf) { box.innerHTML = `<span class="mp__self">${t("This is your profile.", "ይህ የእርስዎ ፕሮፋይል ነው።")}</span>`; return; }
    // If they expressed interest in me, offer accept/decline right here.
    let respondBtns = "";
    if (p.theyInterested === "pending") {
      respondBtns = `<button class="btn btn--primary btn--sm" id="mpAccept">&#10003; ${t("Accept love", "ፍቅርን ተቀበል")}</button>
                     <button class="btn btn--ghost btn--sm" id="mpDecline">${t("Decline", "አትቀበል")}</button>`;
    }
    // Only grooms send interest (brides accept/decline via the Requests page).
    // Once you've chosen someone exclusively, you can't send interest to others.
    const iAmGroom = currentUser && roleOf(currentUser) === "groom";
    const interestBtn = !iAmGroom || p.isSelf ? ""
      : iHaveChosen()
      ? `<button class="btn btn--outline" disabled>&#128141; ${t("You've chosen someone", "አንድ ሰው መርጠዋል")}</button>`
      : p.interestStatus === "accepted"
      ? `<button class="btn btn--outline" disabled>&#10003; ${t("She accepted", "ተቀብላለች")}</button>`
      : p.interestStatus === "pending"
        ? `<button class="btn btn--outline" disabled>&#8987; ${t("Awaiting reply", "ምላሽ በመጠበቅ ላይ")}</button>`
        : `<button class="btn btn--outline" id="mpInterest">&#128149; ${t("Send request", "ጥያቄ ላክ")}</button>`;
    const chooseBtn = canChoose(p) ? `<button class="btn btn--gold" id="mpChoose">&#128141; ${t("Choose", "ምረጥ")}</button>` : "";
    box.innerHTML = `
      ${respondBtns}
      ${chooseBtn}
      ${interestBtn}
      <button class="heart-btn ${p.shortlisted ? "active" : ""}" id="mpHeart" title="${t("Add to favourites", "ወደ ተወዳጆች ጨምር")}">${p.shortlisted ? "&#10084;" : "&#9825;"}</button>`;
    if ($("#mpChoose")) $("#mpChoose").addEventListener("click", () => { closeModal(); chooseBride(p); });
    $("#mpHeart").addEventListener("click", () => toggleShortlist(p.id));
    if ($("#mpAccept")) $("#mpAccept").addEventListener("click", async () => {
      try { await API.acceptInterest(p.id); toast(t("You accepted — they can now see your full profile.", "ተቀብለዋል — አሁን ሙሉ ፕሮፋይልዎን ማየት ይችላሉ።")); refreshNotifications(); refreshRequestsBadge(); refreshLikesBadge(); rainHearts(); openProfile(p.id); } catch (e) { errToast(e); }
    });
    if ($("#mpDecline")) $("#mpDecline").addEventListener("click", async () => {
      try { await API.declineInterest(p.id); toast(t("Declined.", "አልተቀበሉም።")); refreshNotifications(); refreshRequestsBadge(); refreshLikesBadge(); openProfile(p.id); } catch (e) { errToast(e); }
    });
    if ($("#mpInterest")) $("#mpInterest").addEventListener("click", async () => {
      try { await API.sendInterest(p.id); toast(t("Request sent to ", "ጥያቄ ተልኳል ወደ ") + p.name.split(" ")[0] + "! &#128149;"); openProfile(p.id); }
      catch (err) {
        if (/membership|subscribe|subscription|express interest|plus plan/i.test(err.message)) { closeModal(); openSub(); }
        else if (/upgrade|premium|limit/i.test(err.message)) { errToast(err); closeModal(); showView("pricing"); }
        else errToast(err);
      }
    });
  }
  async function refreshModalState(id) {
    if (modalProfileId !== id || $("#profileModal").hidden) return;
    try { const { profile } = await API.profile(id); renderModalActions(profile); } catch (e) {}
  }
  function closeModal() { $("#profileModal").hidden = true; document.body.style.overflow = ""; }
  $("#profileModal").addEventListener("click", (e) => { if (e.target.matches("[data-close]")) closeModal(); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") { if (!$("#profileModal").hidden) closeModal(); else if (!$("#editModal").hidden) { $("#editModal").hidden = true; document.body.style.overflow = ""; } } });

  /* =======================================================
     REGISTER
     ======================================================= */
  let selectedColor = 0;
  (function swatches() {
    const wrap = $("#rgSwatches");
    AVATAR_COLORS.forEach((c, i) => {
      const s = document.createElement("button");
      s.type = "button"; s.className = "swatch" + (i === 0 ? " active" : ""); s.style.background = c;
      s.addEventListener("click", () => { selectedColor = i; $$(".swatch", wrap).forEach((x) => x.classList.remove("active")); s.classList.add("active"); });
      wrap.appendChild(s);
    });
  })();

  $("#registerForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    // Enter key on a non-final step advances the wizard instead of submitting.
    if (!wizardOnLastStep()) { wizardNext(); return; }
    const { details, core } = collectDetails();
    // Custom religion: when "Other" is chosen the typed name becomes the religion.
    if (core.religion === "Other") {
      const custom = (details.religionOther || "").trim();
      if (!custom) { toast(t("Please write your religion.", "እባክዎ ሃይማኖትዎን ይጻፉ።")); wizardGoToFirstMissing(["religion"]); return; }
      core.religion = custom;
    }
    delete details.religionOther;
    const missing = ["name", "email", "password", "gender", "age", "religion", "profession", "city"].filter((k) => !core[k]);
    if (missing.length) { toast(t("Please complete the required (*) fields.", "እባክዎ አስፈላጊ (*) መስኮችን ይሙሉ።")); wizardGoToFirstMissing(missing); return; }
    const body = {
      name: core.name, email: core.email, password: core.password, gender: core.gender,
      age: core.age, religion: core.religion, birthPlace: core.birthPlace || "",
      profession: core.profession, city: core.city,
      community: core.community || "", about: core.about || "",
      color: selectedColor, photo: rgPhotoUrl, details,
    };
    try {
      const res = await API.register(body);
      // Account created but unverified — collect the code before signing in.
      e.target.reset(); rgPhotoUrl = null;
      $("#rgPhotoPreview").style.backgroundImage = ""; $("#rgPhotoPreview").classList.remove("has-photo"); $("#rgPhotoPreview").textContent = "\u{1F4F7}";
      clearDraft();
      const oppGender = core.gender === "Female" ? "Male" : "Female";
      const prefs = (details.pAgeFrom || details.pAgeTo) ? { ageMin: details.pAgeFrom, ageMax: details.pAgeTo, gender: oppGender } : null;
      openVerify(res.email || core.email, res.emailSent !== false, {
        prefs,
        welcome: t("Welcome, ", "እንኳን ደህና መጡ ") + core.name.split(" ")[0] + t("! Your profile is live ", "! ፕሮፋይልዎ ንቁ ሆኗል ") + "&#127881;",
      });
    } catch (err) { errToast(err); }
  });

  /* =======================================================
     MY MATCH
     ======================================================= */
  async function loadPreferencesIntoForm() {
    if (!currentUser) return;
    try {
      const { preferences: pf } = await API.getPreferences();
      if (!pf) return;
      $("#pfAgeMin").value = pf.ageMin || ""; $("#pfAgeMax").value = pf.ageMax || "";
      $("#pfGender").value = pf.gender || "";
      $("#pfCities").value = (pf.cities || []).join(", ");
      $("#pfCommunities").value = (pf.communities || []).join(", ");
      $("#pfProfessions").value = (pf.professions || []).join(", ");
    } catch (e) {}
  }
  async function loadMatches() {
    if (!currentUser) return;
    try {
      const { matches } = await API.matches();
      $("#matchCount").textContent = "Your top matches (" + matches.length + ")";
      renderProfilesInto($("#matchGrid"), matches, $("#matchEmpty"));
    } catch (err) { errToast(err); }
  }
  $("#prefForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    try {
      await API.savePreferences({
        ageMin: $("#pfAgeMin").value, ageMax: $("#pfAgeMax").value, gender: $("#pfGender").value,
        cities: $("#pfCities").value, communities: $("#pfCommunities").value, professions: $("#pfProfessions").value,
      });
      await loadMatches();
      toast("Preferences saved &mdash; matches updated &#127919;");
    } catch (err) { errToast(err); }
  });

  /* =======================================================
     MY FAMILY
     ======================================================= */
  const membersGrid = $("#membersGrid");
  async function loadFamily() {
    if (!currentUser) return;
    try {
      const { members } = await API.family();
      $("#familyName").textContent = t("The ", "የ") + currentUser.name.split(" ").slice(-1)[0] + t(" Family", " ቤተሰብ");
      renderFamilyTree($("#famTree"), members, currentUser.name, currentUser);
      membersGrid.innerHTML = "";
      $("#membersEmpty").hidden = members.length > 0;
      members.forEach((m, i) => membersGrid.appendChild(memberCard(m, i)));
    } catch (err) { errToast(err); }
  }

  /* ---------- Family tree diagram (shared) ---------- */
  const RELATION_TIERS = [
    ["Grandfather", "Grandmother"],
    ["Father", "Mother", "Uncle", "Aunt"],
    ["__self__", "Spouse", "Brother", "Sister"],
    ["Cousin", "Other"],
  ];
  function treeNode(entity, label, isSelf) {
    return `<div class="tnode${isSelf ? " tnode--self" : ""}">${avatarHTML(entity, "tnode__av")}
      <div class="tnode__name">${esc(entity.name)}</div>
      <div class="tnode__rel">${esc(label)}</div></div>`;
  }
  function renderFamilyTree(container, members, selfName, selfEntity) {
    if (!container) return;
    if (!members || !members.length) { container.innerHTML = ""; container.hidden = true; return; }
    container.hidden = false;
    const byRel = {};
    members.forEach((m) => { (byRel[m.relation] = byRel[m.relation] || []).push(m); });
    let rows = "";
    RELATION_TIERS.forEach((tier) => {
      let nodes = "";
      tier.forEach((rel) => {
        if (rel === "__self__") {
          nodes += treeNode(selfEntity || { name: selfName, color: 0 }, t("You", "እርስዎ"), true);
        } else if (byRel[rel]) {
          byRel[rel].forEach((m) => { nodes += treeNode(m, t(m.relation, m.relation), false); });
          delete byRel[rel];
        }
      });
      if (nodes) rows += `<div class="ttier">${nodes}</div>`;
    });
    // any leftover relations (custom) go in a final tier
    const leftover = Object.values(byRel).flat();
    if (leftover.length) rows += `<div class="ttier">${leftover.map((m) => treeNode(m, m.relation, false)).join("")}</div>`;
    container.innerHTML = `<div class="ttree">${rows}</div>`;
  }
  function memberCard(m, i) {
    const el = document.createElement("div");
    el.className = "member"; el.style.animationDelay = (i * 45) + "ms";
    const rows = [
      m.profession && `<span><b>Profession:</b> ${esc(m.profession)}</span>`,
      m.company && `<span><b>Works at:</b> ${esc(m.company)}</span>`,
      m.city && `<span><b>City:</b> ${esc(m.city)}</span>`,
      m.age && `<span><b>Age:</b> ${esc(m.age)}</span>`,
      m.contact && `<span><b>Contact:</b> ${esc(m.contact)}</span>`,
    ].filter(Boolean).join("");
    el.innerHTML = `
      <button class="del-btn" title="Remove">&times;</button>
      <div class="member__head">${avatarHTML(m, "member__avatar")}<div><div class="member__name">${esc(m.name)}</div><div class="member__relation">${esc(m.relation)}</div></div></div>
      <div class="member__rows">${rows || '<span style="opacity:.6">No details added</span>'}</div>
      ${m.notes ? `<div class="member__notes">&ldquo;${esc(m.notes)}&rdquo;</div>` : ""}`;
    el.querySelector(".del-btn").addEventListener("click", async () => {
      try { await API.deleteFamily(m.id); await loadFamily(); toast("Family member removed"); } catch (err) { errToast(err); }
    });
    return el;
  }
  $("#familyForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    try {
      await API.addFamily({
        name: $("#fmName").value, relation: $("#fmRelation").value, age: $("#fmAge").value,
        profession: $("#fmProfession").value, company: $("#fmCompany").value, city: $("#fmCity").value,
        contact: $("#fmContact").value, notes: $("#fmNotes").value, photo: fmPhotoUrl,
      });
      await loadFamily();
      e.target.reset(); fmPhotoUrl = null;
      const pv = $("#fmPhotoPreview"); pv.style.backgroundImage = ""; pv.classList.remove("has-photo"); pv.textContent = "\u{1F464}";
      toast("Family member added &#128106;");
    } catch (err) { errToast(err); }
  });

  /* =======================================================
     FAMILY CONNECTIONS (browse other families + requests)
     ======================================================= */
  async function loadConnections() {
    if (!currentUser) return;
    try {
      const { families, connected, incoming } = await API.connections();
      // Incoming requests
      $("#connIncomingWrap").hidden = incoming.length === 0;
      $("#connIncomingCount").textContent = incoming.length;
      $("#connIncoming").innerHTML = "";
      incoming.forEach((f) => $("#connIncoming").appendChild(familyCard(f, "incoming")));
      // Connected
      $("#connConnectedWrap").hidden = connected.length === 0;
      $("#connConnected").innerHTML = "";
      connected.forEach((f) => $("#connConnected").appendChild(familyCard(f, "connected")));
      // Discover (everyone not already connected/incoming)
      const discover = families.filter((f) => f.status === "none" || f.status === "pending_out");
      $("#connDiscover").innerHTML = "";
      $("#connEmpty").hidden = discover.length > 0;
      discover.forEach((f) => $("#connDiscover").appendChild(familyCard(f, "discover")));
    } catch (err) { errToast(err); }
  }

  function familyCard(f, mode, onChange) {
    const refresh = typeof onChange === "function" ? onChange : loadConnections;
    const el = document.createElement("div");
    el.className = "fam-card";
    const u = f.user;
    let action = "";
    if (f.status === "connected") action = `<button class="btn btn--outline btn--sm" data-act="view">&#128106; ${t("View family", "ቤተሰብ ተመልከት")}</button>`;
    else if (f.status === "pending_out") action = `<button class="btn btn--ghost btn--sm" disabled>&#8987; ${t("Requested", "ተጠይቋል")}</button>`;
    else if (f.status === "pending_in") action = `<button class="btn btn--primary btn--sm" data-act="accept">&#10003; ${t("Accept", "ተቀበል")}</button><button class="btn btn--ghost btn--sm" data-act="decline">${t("Decline", "አትቀበል")}</button>`;
    else action = `<button class="btn btn--primary btn--sm" data-act="request">&#128279; ${t("Connect", "ተገናኝ")}</button>`;
    el.innerHTML = `
      <div class="fam-card__head">${avatarHTML(u, "fam-card__avatar")}
        <div><div class="fam-card__name">${esc(f.family)}</div>
        <div class="fam-card__meta">${esc(u.name)} &middot; ${esc(u.city)} &middot; ${f.familyCount} ${t("members", "አባላት")}</div></div>
      </div>
      <div class="fam-card__foot"><button class="btn btn--ghost btn--sm" data-act="profile">${t("View profile", "ፕሮፋይል ተመልከት")}</button>${action}</div>
      <div class="fam-card__members" hidden></div>`;
    const act = (name) => el.querySelector(`[data-act="${name}"]`);
    if (act("profile")) act("profile").addEventListener("click", () => openProfile(u.id));
    if (act("request")) act("request").addEventListener("click", async () => { try { await API.requestConnection(u.id); toast(t("Connection request sent &#128279;", "የግንኙነት ጥያቄ ተልኳል &#128279;")); refresh(); } catch (e) { errToast(e); } });
    if (act("accept")) act("accept").addEventListener("click", async () => { try { await API.acceptConnection(u.id); toast(t("Connected! &#127881;", "ተገናኝቷል! &#127881;")); refreshNotifications(); refreshRequestsBadge(); refresh(); } catch (e) { errToast(e); } });
    if (act("decline")) act("decline").addEventListener("click", async () => { try { await API.declineConnection(u.id); refreshRequestsBadge(); refresh(); } catch (e) { errToast(e); } });
    if (act("view")) act("view").addEventListener("click", async () => {
      const box = el.querySelector(".fam-card__members");
      if (!box.hidden) { box.hidden = true; return; }
      try {
        const { members } = await API.connectionFamily(u.id);
        if (members.length) renderFamilyTree(box, members, u.name, u);
        else box.innerHTML = `<p class="empty">${t("No family members listed.", "የተዘረዘሩ የቤተሰብ አባላት የሉም።")}</p>`;
        box.hidden = false;
      } catch (e) { errToast(e); }
    });
    return el;
  }

  /* =======================================================
     WORLD GLOBE (members around the world)
     ======================================================= */
  let globeRAF = null, globeLoaded = false;
  async function loadGlobe() {
    const el = $("#globe"); if (!el) return;
    if (globeLoaded) return; // build once
    globeLoaded = true;
    let data = { locations: [], totalMembers: 0, countries: 0 };
    try { data = await API.locations(); } catch (e) {}
    const R = 150, size = 320, cx = size / 2, cy = size / 2;
    const CONT = typeof CONTINENT_OUTLINES !== "undefined" ? CONTINENT_OUTLINES : [];

    // Static graticule (lat/lng lines) sampled once; reprojected each frame.
    const graticule = [];
    for (let lat = -60; lat <= 60; lat += 30) { const line = []; for (let lng = -180; lng <= 180; lng += 12) line.push([lat, lng]); graticule.push(line); }
    for (let lng = -150; lng <= 180; lng += 30) { const line = []; for (let lat = -80; lat <= 80; lat += 10) line.push([lat, lng]); graticule.push(line); }

    el.innerHTML = `
      <svg viewBox="0 0 ${size} ${size}" width="100%" height="100%">
        <defs>
          <radialGradient id="gsea" cx="38%" cy="34%" r="75%">
            <stop offset="0%" stop-color="#5eb0ff"/><stop offset="55%" stop-color="#2b7de0"/><stop offset="100%" stop-color="#0b3f8f"/>
          </radialGradient>
        </defs>
        <circle cx="${cx}" cy="${cy}" r="${R}" fill="url(#gsea)"/>
        <g id="globeGraticule" stroke="rgba(255,255,255,0.18)" stroke-width="1" fill="none"></g>
        <g id="globeLand" fill="rgba(255,255,255,0.16)" stroke="rgba(255,255,255,0.85)" stroke-width="1.1" stroke-linejoin="round"></g>
        <circle cx="${cx}" cy="${cy}" r="${R}" fill="none" stroke="rgba(255,255,255,0.45)" stroke-width="1.5"/>
      </svg>
      <div class="globe-pins" id="globePins"></div>
      <span class="globe-hint" data-en="Drag to spin &middot; touch to see places" data-am="ለማዞር ይጎትቱ &middot; ቦታዎችን ለማየት ይንኩ">Drag to spin &middot; touch to see places</span>`;
    const landG = $("#globeLand"), gratG = $("#globeGraticule");

    // Country pins (labels reveal only when the globe is touched/active).
    const pinsWrap = $("#globePins");
    const pins = (data.locations || []).map((loc) => {
      const co = (typeof COUNTRY_COORDS !== "undefined") && COUNTRY_COORDS[loc.country];
      if (!co) return null;
      const div = document.createElement("div");
      div.className = "gpin";
      div.innerHTML = `<span class="gpin__dot"></span><span class="gpin__label">${esc(loc.country)} &middot; ${loc.count}</span>`;
      pinsWrap.appendChild(div);
      return { el: div, lat: co[0], lng: co[1] };
    }).filter(Boolean);

    // Project a ring of [lat,lng] into SVG polyline segments, keeping only the
    // parts on the near hemisphere (so the far side stays hidden).
    function segments(ring, rot, tilt, close) {
      const out = []; let cur = [];
      const push = () => { if (cur.length > 1) out.push(cur.join(" ")); cur = []; };
      ring.forEach(([la, ln]) => {
        const g = latLngToGlobe(la, ln, R, rot, tilt);
        if (g.front) cur.push((cx + g.x).toFixed(1) + "," + (cy - g.y).toFixed(1));
        else push();
      });
      // close the polygon only if the whole ring stayed on the front
      if (close && out.length === 0 && cur.length > 2) cur.push(cur[0]);
      push();
      return out;
    }

    // Interaction state
    let rot = 20, tilt = -10, autov = 0.16;
    let dragging = false, hovering = false, moved = false, lastX = 0, lastY = 0, hideTimer = null;
    const setActive = (on) => el.classList.toggle("globe--active", on);

    el.style.touchAction = "none";
    el.addEventListener("pointerdown", (e) => {
      dragging = true; moved = false; lastX = e.clientX; lastY = e.clientY;
      setActive(true); clearTimeout(hideTimer);
      el.classList.add("globe--drag");
      try { el.setPointerCapture(e.pointerId); } catch (_) {}
    });
    el.addEventListener("pointermove", (e) => {
      if (!dragging) return;
      const dx = e.clientX - lastX, dy = e.clientY - lastY;
      lastX = e.clientX; lastY = e.clientY;
      if (Math.abs(dx) + Math.abs(dy) > 2) moved = true;
      rot += dx * 0.45;
      tilt = Math.max(-70, Math.min(70, tilt + dy * 0.35));
    });
    const endDrag = () => {
      if (!dragging) return;
      dragging = false; el.classList.remove("globe--drag");
      // Keep labels briefly, then hide (unless the cursor is still hovering).
      clearTimeout(hideTimer);
      hideTimer = setTimeout(() => { if (!hovering && !dragging) setActive(false); }, 1800);
    };
    el.addEventListener("pointerup", endDrag);
    el.addEventListener("pointercancel", endDrag);
    // Desktop hover also counts as "touching" the globe.
    el.addEventListener("pointerenter", (e) => { if (e.pointerType === "mouse") { hovering = true; setActive(true); clearTimeout(hideTimer); } });
    el.addEventListener("pointerleave", (e) => { if (e.pointerType === "mouse") { hovering = false; if (!dragging) setActive(false); } });

    function frame() {
      if (!dragging) rot += autov;            // gentle auto-spin when idle
      // Continents
      let landHTML = "";
      CONT.forEach((ring) => segments(ring, rot, tilt, true).forEach((pts) => { landHTML += `<polyline points="${pts}"/>`; }));
      landG.innerHTML = landHTML;
      // Graticule
      let gHTML = "";
      graticule.forEach((line) => segments(line, rot, tilt, false).forEach((pts) => { gHTML += `<polyline points="${pts}"/>`; }));
      gratG.innerHTML = gHTML;
      // Pins
      pins.forEach((p) => {
        const g = latLngToGlobe(p.lat, p.lng, R, rot, tilt);
        p.el.style.transform = `translate(${(cx + g.x).toFixed(1)}px, ${(cy - g.y).toFixed(1)}px)`;
        p.el.style.opacity = g.front ? String(0.55 + 0.45 * (g.z / R)) : "0";
        p.el.style.zIndex = g.front ? "2" : "0";
        p.el.classList.toggle("gpin--front", g.front);
      });
      globeRAF = requestAnimationFrame(frame);
    }
    cancelAnimationFrame(globeRAF); frame();

    Lang.apply(el);
    $("#globeStats").innerHTML = `
      <div class="gstat"><b>${(data.totalMembers || 0).toLocaleString()}+</b><span data-en="Members" data-am="አባላት">Members</span></div>
      <div class="gstat"><b>${data.countries || 0}</b><span data-en="Countries" data-am="ሀገራት">Countries</span></div>`;
    Lang.apply($("#globeStats"));
  }

  /* =======================================================
     PRICING / PREMIUM
     ======================================================= */
  let billingCfg = null;
  // Load the current billing config once (whether PayPal is live or in demo mode).
  async function ensureBillingCfg() {
    if (!billingCfg) { try { billingCfg = await API.billingConfig(); } catch (e) { billingCfg = { configured: false, price: "4.99", currency: "USD" }; } }
    return billingCfg;
  }
  // Redirect flow: create the order server-side, then send the browser to
  // PayPal's approval page. On return, handlePayPalReturn() captures + grants.
  async function redirectToPayPal(item) {
    try {
      const { approveUrl } = await API.payCreateOrder(item);
      if (approveUrl) { window.location.href = approveUrl; }
      else toast("&#9888; " + t("Could not start PayPal checkout.", "የ PayPal ክፍያ መጀመር አልተቻለም።"));
    } catch (e) { errToast(e); }
  }
  // Handle the return trip from PayPal (?ppreturn=1&item=..&token=orderID) or a
  // cancellation (?ppcancel=1). Captures the approved order and grants the item.
  async function handlePayPalReturn() {
    const q = new URLSearchParams(location.search);
    const clean = () => history.replaceState(null, "", location.pathname + location.hash);
    if (q.get("ppcancel")) { clean(); toast(t("Payment cancelled.", "ክፍያ ተሰርዟል።")); return; }
    if (!q.get("ppreturn")) return;
    const item = q.get("item"), orderID = q.get("token");
    clean();
    if (!item || !orderID || !API.isAuthed()) return;
    try {
      const res = await API.payCapture(orderID, item);
      if (item === "course") {
        toast("&#127891; " + t("Course purchased — your matchmaker will set the Zoom classes.", "ኮርስ ተገዝቷል — አገናኝዎ የዙም ክፍሎችን ያዘጋጃል።"));
        rainHearts(); showView("appointments");
      } else if (res.user) {
        currentUser = res.user; updateAuthUI();
        toast("&#128081; " + t((item === "pro" ? "Pro" : "Plus") + " plan active!", (item === "pro" ? "ፕሮ" : "ፕላስ") + " ዕቅድ ንቁ ሆኗል!"));
        rainHearts();
      }
    } catch (e) { errToast(e); }
  }

  // Public pricing page — the same three membership tiers as the account modal,
  // paid through the unified PayPal flow (or demo activation when unconfigured).
  async function renderPlans() {
    await ensureBillingCfg();
    const plans = $("#plans");
    plans.innerHTML = `<div class="motd__loading">…</div>`;
    let s = null;
    if (API.isAuthed()) { try { s = await API.subscription(); } catch (e) { s = null; } }
    if (!s) {
      // Not signed in (or offline): show static tier cards with a sign-in CTA.
      s = { currency: billingCfg.currency || "USD", tier: null, tiers: [
        { id: "free", price: "0", perks: [t("Browse profiles", "መገለጫዎችን ያስሱ")] },
        { id: "plus", price: billingCfg.plusPrice || "50", perks: [t("Browse profiles", "መገለጫዎችን ያስሱ"), t("Express interest / send requests", "ፍላጎት ይግለጹ / ጥያቄ ይላኩ")] },
        { id: "pro", price: billingCfg.proPrice || "70", perks: [t("Everything in Plus", "ሁሉም በፕላስ ውስጥ"), t("Match of the Day", "የቀኑ ተዛማጅ"), t("Who viewed me", "ማን እንደተመለከተኝ"), t("Who likes you", "ማን እንደወደዳችሁ"), t("Spotlight boost", "የስፖትላይት ማጉያ"), t("Priority appointment scheduling", "ቅድሚያ የቀጠሮ መርሐ ግብር")] },
      ] };
    }
    const cur = (id, price) => id === "free" ? t("Free", "ነፃ") : (s.currency === "USD" ? "$" : "") + price + (s.currency !== "USD" ? " " + s.currency : "");
    const TIER_NAME = { free: t("Free", "ነፃ"), plus: t("Plus", "ፕላስ"), pro: t("Pro", "ፕሮ") };

    plans.innerHTML = "";
    s.tiers.forEach((tier) => {
      const current = currentUser && (s.tier === tier.id || (!s.tier && tier.id === "free") || (s.tier === "free" && tier.id === "free"));
      const card = document.createElement("div");
      card.className = "plan" + (tier.id === "pro" ? " plan--featured" : "");
      card.innerHTML = `
        ${tier.id === "pro" ? `<div class="plan__badge">&#11088; ${t("Most popular", "በጣም ተወዳጅ")}</div>` : ""}
        <div class="plan__name">${TIER_NAME[tier.id]}</div>
        <div class="plan__price">${cur(tier.id, tier.price)}${tier.id !== "free" ? ` <span>/ ${t("month", "ወር")}</span>` : ""}</div>
        <ul class="plan__list">${tier.perks.map((p) => `<li class="on">&#10003; ${esc(p)}</li>`).join("")}</ul>
        <div class="plan__cta"></div>`;
      const cta = card.querySelector(".plan__cta");

      if (tier.id === "free") {
        cta.innerHTML = !currentUser
          ? `<button class="btn btn--outline btn--full" data-view="create">${t("Get started", "ይጀምሩ")}</button>`
          : `<button class="btn btn--outline btn--full" disabled>${current ? t("Your base plan", "የእርስዎ መሰረታዊ እቅድ") : t("Free", "ነፃ")}</button>`;
      } else if (!currentUser) {
        cta.innerHTML = `<button class="btn ${tier.id === "pro" ? "btn--gold" : "btn--primary"} btn--full" data-view="signin">${t("Sign in to subscribe", "ለመመዝገብ ይግቡ")}</button>`;
      } else {
        const label = current ? t("Extend", "አራዝም") : t("Choose", "ምረጥ");
        cta.innerHTML = `<button class="btn ${tier.id === "pro" ? "btn--gold" : "btn--primary"} btn--full" data-pick="${tier.id}">${label}</button>`;
        cta.querySelector("[data-pick]").addEventListener("click", async () => {
          if (billingCfg.configured && billingCfg.paypalClientId) {
            redirectToPayPal(tier.id);   // redirect to PayPal to pay
          } else {
            try {
              const { user } = await API.subscribe(tier.id);
              currentUser = user; updateAuthUI(); renderPlans();
              toast("&#128081; " + t(TIER_NAME[tier.id] + " plan active!", TIER_NAME[tier.id] + " ዕቅድ ንቁ ሆኗል!"));
            } catch (e) { errToast(e); }
          }
        });
      }
      plans.appendChild(card);
    });
    if (!billingCfg.configured) {
      const note = document.createElement("p");
      note.className = "pp-note plans__note";
      note.textContent = t("Demo mode — set PayPal keys to charge real payments.", "የማሳያ ሁነታ — ትክክለኛ ክፍያ ለመቀበል የ PayPal ቁልፎችን ያዘጋጁ።");
      plans.appendChild(note);
    }
  }

  /* =======================================================
     PREMIUM FEATURE: Spotlight (profile boost)
     ======================================================= */
  const spotlightBtn = $("#spotlightBtn");
  if (spotlightBtn) spotlightBtn.addEventListener("click", async () => {
    closeUserMenu();
    if (!currentUser) return openAuth();
    if (currentUser.plan !== "premium") {
      toast(t("Spotlight is a Premium feature.", "ስፖትላይት የፕሪሚየም አገልግሎት ነው።"));
      return showView("pricing");
    }
    try {
      const { user, hours } = await API.boost();
      currentUser = user; updateAuthUI();
      toast("&#9889; " + t("Spotlight on! You're top of matches for " + hours + "h.", "ስፖትላይት በርቷል! ለ" + hours + " ሰዓት በተዛማጆች ላይ ቀዳሚ ነዎት።"));
    } catch (e) {
      if (/premium|upgrade/i.test(e.message)) { errToast(e); showView("pricing"); } else errToast(e);
    }
  });

  /* =======================================================
     PREMIUM FEATURE: Who viewed your profile
     ======================================================= */
  async function refreshVisitorsBadge() {
    if (!currentUser) return;
    try {
      const { newCount } = await API.profileVisitors();
      const b = $("#menuVisitorsBadge");
      if (b) { b.textContent = newCount; b.hidden = !newCount; }
    } catch (e) {}
  }
  async function renderVisitors() {
    const grid = $("#visitorsGrid"), locked = $("#visitorsLocked"), empty = $("#visitorsEmpty");
    let data;
    try { data = await API.profileVisitors(); } catch (e) { errToast(e); return; }
    refreshVisitorsBadge();
    // Reset all regions now that we have data — clearing atomically (after the
    // await, right before rendering) so a concurrent call can't double-append.
    grid.innerHTML = ""; locked.hidden = true; locked.innerHTML = ""; empty.hidden = true;

    if (data.locked) {
      // Free members: blurred preview + upgrade CTA.
      const dots = (data.preview || []).map((v) => `<span class="vis-blur" style="background:${color(v.color)}"></span>`).join("");
      const extra = Math.max(0, (data.count || 0) - (data.preview || []).length);
      locked.hidden = false;
      locked.innerHTML = `
        <div class="vis-lock card">
          <div class="vis-lock__count">${data.count || 0}</div>
          <div class="vis-lock__label">${t(data.count === 1 ? "person viewed your profile" : "people viewed your profile", "ሰዎች ፕሮፋይልዎን ተመልክተዋል")}</div>
          <div class="vis-lock__row">${dots || ""}${extra ? `<span class="vis-blur vis-blur--more">+${extra}</span>` : ""}</div>
          <p class="vis-lock__note">${t("Upgrade to Premium to see exactly who's interested in you.", "ማንነታቸውን ለማየት ወደ ፕሪሚየም ያሳድጉ።")}</p>
          <button class="btn btn--primary" id="visUpgrade">&#128081; ${t("Unlock with Premium", "በፕሪሚየም ይክፈቱ")}</button>
        </div>`;
      $("#visUpgrade").addEventListener("click", () => showView("pricing"));
      return;
    }

    if (!data.visitors.length) { empty.hidden = false; return; }
    data.visitors.forEach((v, i) => {
      const card = profileCard(v, i);
      // Annotate with a "viewed <when>" line + a NEW pill.
      const meta = card.querySelector(".pcard__meta");
      if (meta) meta.insertAdjacentHTML("afterend",
        `<div class="pcard__viewed">${v.isNew ? `<span class="pill pill--new">${t("New", "አዲስ")}</span> ` : ""}${t("Viewed", "የተመለከተው")} ${timeAgo(v.at)}</div>`);
      grid.appendChild(card);
    });
  }

  // Short relative-time label (e.g. "2h ago" / "3d ago").
  function timeAgo(iso) {
    const s = Math.max(1, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
    if (s < 60) return t("just now", "አሁን");
    const m = Math.floor(s / 60); if (m < 60) return m + t("m ago", " ደቂቃ በፊት");
    const h = Math.floor(m / 60); if (h < 24) return h + t("h ago", " ሰዓት በፊት");
    const d = Math.floor(h / 24); return d + t("d ago", " ቀን በፊት");
  }

  /* =======================================================
     PREMIUM FEATURE: Who likes you (received interests)
     ======================================================= */
  async function refreshLikesBadge() {
    if (!currentUser) return;
    try {
      const d = await API.interestsReceived();
      const b = $("#menuLikesBadge");
      // Free members see the total (teaser); Premium sees actionable pending.
      const n = d.locked ? (d.count || 0) : (d.pending || 0);
      if (b) { b.textContent = n; b.hidden = !n; }
    } catch (e) {}
  }
  async function renderLikes() {
    const grid = $("#likesGrid"), locked = $("#likesLocked"), empty = $("#likesEmpty");
    let data;
    try { data = await API.interestsReceived(); } catch (e) { errToast(e); return; }
    refreshLikesBadge();
    grid.innerHTML = ""; locked.hidden = true; locked.innerHTML = ""; empty.hidden = true;

    if (data.locked) {
      // Free members: blurred preview + upgrade CTA.
      const dots = (data.preview || []).map((v) => `<span class="vis-blur" style="background:${color(v.color)}"></span>`).join("");
      const extra = Math.max(0, (data.count || 0) - (data.preview || []).length);
      locked.hidden = false;
      locked.innerHTML = `
        <div class="vis-lock card">
          <div class="vis-lock__count">${data.count || 0}</div>
          <div class="vis-lock__label">${t(data.count === 1 ? "person likes you" : "people like you", "ሰዎች ወደውዎታል")}</div>
          <div class="vis-lock__row">${dots || ""}${extra ? `<span class="vis-blur vis-blur--more">+${extra}</span>` : ""}</div>
          <p class="vis-lock__note">${t("Upgrade to Premium to see who likes you — and accept them to match.", "ማን እንደወደዳችሁ ለማየትና ለመቀበል ወደ ፕሪሚየም ያሳድጉ።")}</p>
          <button class="btn btn--primary" id="likesUpgrade">&#128081; ${t("Unlock with Premium", "በፕሪሚየም ይክፈቱ")}</button>
        </div>`;
      $("#likesUpgrade").addEventListener("click", () => showView("pricing"));
      return;
    }

    if (!data.profiles.length) { empty.hidden = false; return; }
    data.profiles.forEach((p, i) => {
      const card = profileCard(p, i);
      const meta = card.querySelector(".pcard__meta");
      let statusHTML;
      if (p.interestStatus === "accepted") statusHTML = `<div class="pcard__viewed"><span class="pill pill--new">${t("Matched", "ተዛምዷል")}</span> ${t("You accepted", "ተቀብለዋል")}</div>`;
      else if (p.interestStatus === "declined") statusHTML = `<div class="pcard__viewed">${t("Declined", "አልተቀበሉም")}</div>`;
      else statusHTML = `<div class="pcard__viewed"><span class="pill">&#128149;</span> ${t("Likes you", "ወዷችኋል")}</div>`;
      if (meta) meta.insertAdjacentHTML("afterend", statusHTML);

      // Accept / Decline actions for pending interests.
      if (p.interestStatus === "pending") {
        const actions = card.querySelector(".pcard__actions");
        if (actions) {
          const wrap = document.createElement("div");
          wrap.className = "pcard__likeacts";
          wrap.innerHTML = `<button class="btn btn--primary btn--sm likeAccept">&#10003; ${t("Accept", "ተቀበል")}</button><button class="btn btn--ghost btn--sm likeDecline">${t("Decline", "አትቀበል")}</button>`;
          actions.insertAdjacentElement("afterend", wrap);
          wrap.querySelector(".likeAccept").addEventListener("click", async () => {
            try { await API.acceptInterest(p.id); toast("&#127881; " + t("You matched! They can now see your full profile.", "ተዛምዷል! አሁን ሙሉ ፕሮፋይልዎን ማየት ይችላሉ።")); refreshNotifications(); rainHearts(); renderLikes(); } catch (e) { errToast(e); }
          });
          wrap.querySelector(".likeDecline").addEventListener("click", async () => {
            try { await API.declineInterest(p.id); toast(t("Declined.", "አልተቀበሉም።")); renderLikes(); } catch (e) { errToast(e); }
          });
        }
      }
      grid.appendChild(card);
    });
  }

  /* =======================================================
     REQUESTS INBOX (love interests + family connections)
     ======================================================= */
  async function refreshRequestsBadge() {
    if (!currentUser) return;
    try {
      const { count } = await API.requests();
      const b = $("#requestsBadge");
      if (b) { b.textContent = count; b.hidden = !count; }
    } catch (e) {}
  }
  async function renderRequests() {
    const loveWrap = $("#reqLove"), famWrap = $("#reqFam");
    let data;
    try { data = await API.requests(); } catch (e) { errToast(e); return; }
    refreshRequestsBadge();
    loveWrap.innerHTML = ""; famWrap.innerHTML = "";
    const love = data.love || [], fam = data.family || [];
    $("#reqLoveCount").textContent = love.length;
    $("#reqFamCount").textContent = fam.length;
    $("#reqLoveEmpty").hidden = love.length > 0;
    $("#reqFamEmpty").hidden = fam.length > 0;
    $("#reqAllEmpty").hidden = love.length + fam.length > 0;

    // Love requests — accepting reveals full profiles to each other.
    love.forEach((p, i) => {
      const card = profileCard(p, i);
      const meta = card.querySelector(".pcard__meta");
      if (meta) meta.insertAdjacentHTML("afterend", `<div class="pcard__viewed"><span class="pill">&#128149;</span> ${t("Wants to connect", "መገናኘት ይፈልጋል")}${p.at ? " &middot; " + timeAgo(p.at) : ""}</div>`);
      const actions = card.querySelector(".pcard__actions");
      if (actions) {
        const wrap = document.createElement("div");
        wrap.className = "pcard__likeacts";
        wrap.innerHTML = `<button class="btn btn--primary btn--sm reqAccept">&#10003; ${t("Accept", "ተቀበል")}</button><button class="btn btn--ghost btn--sm reqDecline">${t("Decline", "አትቀበል")}</button>`;
        actions.insertAdjacentElement("afterend", wrap);
        wrap.querySelector(".reqAccept").addEventListener("click", async () => {
          try {
            await API.acceptInterest(p.id);
            toast("&#127881; " + t("You matched! Full profiles are now unlocked.", "ተዛምዷል! ሙሉ ፕሮፋይሎች አሁን ተከፍተዋል።"));
            rainHearts();
            refreshNotifications(); refreshRequestsBadge(); refreshLikesBadge();
            // Celebrate on the card, then let it fade away before refreshing.
            card.classList.add("pcard--leaving");
            setTimeout(() => renderRequests(), 700);
          } catch (e) { errToast(e); }
        });
        wrap.querySelector(".reqDecline").addEventListener("click", async () => {
          try {
            await API.declineInterest(p.id);
            toast(t("Declined.", "አልተቀበሉም።"));
            refreshRequestsBadge(); refreshLikesBadge();
            card.classList.add("pcard--leaving");
            setTimeout(() => renderRequests(), 500);
          } catch (e) { errToast(e); }
        });
      }
      loveWrap.appendChild(card);
    });

    // Family connection requests — reuse the family card renderer.
    fam.forEach((f) => famWrap.appendChild(familyCard(f, "incoming", renderRequests)));
  }

  /* =======================================================
     VIRTUAL DATE — playful ice-breaker game (client-side)
     ======================================================= */
  // Each deck is a bilingual [en, am] pair. "wyr" / "tot" use "A vs B"
  // format (split on " | "); "deep" / "fun" are single prompts.
  const DATE_DECKS = {
    wyr: [
      ["Travel the world for a year | Own your dream home tomorrow", "ለአንድ ዓመት ዓለምን መዞር | ነገ የህልም ቤትዎን መያዝ"],
      ["Always have coffee together at dawn | Always have a walk together at sunset", "ሁልጊዜ በንጋት አብራችሁ ቡና መጠጣት | ሁልጊዜ በፀሐይ መጥለቂያ አብራችሁ መንሸራሸር"],
      ["Cook dinner together every night | Get taken out to dinner every night", "በየምሽቱ አብራችሁ እራት ማብሰል | በየምሽቱ ወደ እራት መወሰድ"],
      ["Know your partner's every thought | Keep a little mystery forever", "የባልደረባዎን እያንዳንዱን ሀሳብ ማወቅ | ለዘላለም ትንሽ ምስጢር መያዝ"],
      ["Have a huge wedding with everyone | A tiny private wedding for two", "ከሁሉም ጋር ትልቅ ሠርግ | ለሁለት ትንሽ የግል ሠርግ"],
      ["Relive your first date | Fast-forward to your 50th anniversary", "የመጀመሪያ ቀጠሮዎን እንደገና መኖር | ወደ 50ኛ ዓመት በዓልዎ መዝለል"],
    ],
    tot: [
      ["Morning person | Night owl", "የጠዋት ሰው | የሌሊት ሰው"],
      ["Mountains | Beach", "ተራሮች | ባህር ዳርቻ"],
      ["Tea | Coffee", "ሻይ | ቡና"],
      ["Big family gatherings | Quiet nights in", "ትልቅ የቤተሰብ ስብሰባ | ጸጥ ያሉ ምሽቶች"],
      ["Save the money | Spend on the memory", "ገንዘብ መቆጠብ | በትዝታ ላይ ማዋል"],
      ["Plan everything | Go with the flow", "ሁሉንም ማቀድ | በሁኔታው መሄድ"],
      ["Home-cooked | Eating out", "የቤት ምግብ | ውጭ መብላት"],
    ],
    deep: [
      ["What does a happy marriage look like to you?", "ደስተኛ ጋብቻ ለእርስዎ ምን ይመስላል?"],
      ["Who in your family shaped who you are today?", "በቤተሰብዎ ውስጥ ማን ዛሬ ማን እንደሆኑ ቀረጸ?"],
      ["What's a dream you're still chasing?", "እስካሁን እየተከታተሉት ያለ ህልም ምንድን ነው?"],
      ["How do you like to be cared for when you're stressed?", "ጭንቀት ውስጥ ሲሆኑ እንዴት መንከባከብ ይወዳሉ?"],
      ["What tradition do you hope to pass on to your children?", "ለልጆችዎ ማስተላለፍ የሚፈልጉት ባህል ምንድን ነው?"],
      ["What does an ordinary perfect day look like for you?", "ተራ ፍጹም ቀን ለእርስዎ ምን ይመስላል?"],
    ],
    fun: [
      ["If we cooked one dish together, what should it be?", "አንድ ምግብ አብረን ብናበስል፣ ምን መሆን አለበት?"],
      ["What song would you add to our road-trip playlist?", "ወደ የጉዞ ዝርዝራችን የትኛውን ዘፈን ትጨምራለህ?"],
      ["Describe your perfect first date in three words.", "ፍጹም የመጀመሪያ ቀጠሮዎን በሶስት ቃላት ይግለጹ።"],
      ["What's the most spontaneous thing you've ever done?", "እስካሁን ያደረጉት እጅግ ድንገተኛ ነገር ምንድን ነው?"],
      ["Teach me one word in your favourite language.", "በሚወዱት ቋንቋ አንድ ቃል አስተምሩኝ።"],
      ["What small thing instantly makes your day better?", "የትኛው ትንሽ ነገር ወዲያውኑ ቀንዎን ያሻሽለዋል?"],
    ],
  };
  const DATE_REACTIONS = [
    ["Great pick! Ask them why &#128521;", "ጥሩ ምርጫ! ለምን እንደሆነ ጠይቋቸው &#128521;"],
    ["Ooh, bold choice! &#10024;", "ኦህ፣ ደፋር ምርጫ! &#10024;"],
    ["Love it — now hear their side &#128149;", "ወደድኩት — አሁን የእነሱን ጎን ስሙ &#128149;"],
    ["Interesting! Opposites attract &#128293;", "ትኩረት የሚስብ! ተቃራኒዎች ይሳሳባሉ &#128293;"],
  ];
  let dateDeck = "wyr", dateItem = null;
  function datePickItem() {
    const deck = DATE_DECKS[dateDeck];
    let next;
    do { next = deck[Math.floor(Math.random() * deck.length)]; } while (deck.length > 1 && next === dateItem);
    dateItem = next;
  }
  function dateCurrentText() {
    if (!dateItem) return "";
    const line = t(dateItem[0], dateItem[1]);
    if (dateDeck === "wyr") return t("Would you rather: ", "ከየትኛው ትመርጣለህ፡ ") + line.replace(" | ", t(" — or — ", " — ወይስ — "));
    if (dateDeck === "tot") return line.replace(" | ", t(" or ", " ወይስ "));
    return line;
  }
  let dateChoice = null;   // index the player picked (wyr/tot only)
  const dateIsPoll = () => dateDeck === "wyr" || dateDeck === "tot";
  function dateOptionText() { return t(dateItem[0], dateItem[1]).split(" | ").map((s) => s.trim()); }
  function datePromptText() { return dateDeck === "wyr" ? t("Would you rather…", "ከየትኛው ትመርጣለህ…") : t("This or that?", "ይህ ወይስ ያ?"); }
  function renderDate() {
    const q = $("#dateQ"), opts = $("#dateOpts"), react = $("#dateReaction");
    if (!q) return;
    dateChoice = null;
    react.hidden = true; opts.innerHTML = "";
    const card = $("#dateCard");
    card.classList.remove("date__card--in"); void card.offsetWidth; card.classList.add("date__card--in");
    if (dateIsPoll()) {
      const parts = dateOptionText();
      q.innerHTML = datePromptText();
      parts.forEach((opt, idx) => {
        const b = document.createElement("button");
        b.className = "date__opt"; b.textContent = opt;
        b.addEventListener("click", () => {
          dateChoice = idx;
          opts.querySelectorAll(".date__opt").forEach((o) => o.classList.remove("is-chosen"));
          b.classList.add("is-chosen");
          const r = DATE_REACTIONS[Math.floor(Math.random() * DATE_REACTIONS.length)];
          react.innerHTML = t(r[0], r[1]); react.hidden = false;
        });
        opts.appendChild(b);
      });
    } else {
      q.textContent = t(dateItem[0], dateItem[1]);
    }
  }
  function nextDate() { datePickItem(); renderDate(); }

  // Small picker: choose which match to send the question / poll to.
  async function pickMatchAndSend() {
    if (dateIsPoll() && dateChoice == null) {
      toast(t("Pick your answer first, then send it as a poll &#128522;", "መጀመሪያ መልስዎን ይምረጡ፣ ከዚያ እንደ ሕዝበ ውሳኔ ይላኩት &#128522;"));
      return;
    }
    let people = [];
    try {
      const [mres, cres] = [await API.matches().catch(() => ({ matches: [] })), await API.conversations().catch(() => ({ conversations: [] }))];
      const seen = new Set();
      (mres.matches || []).filter((m) => m.matched).forEach((m) => { if (!seen.has(m.id)) { seen.add(m.id); people.push({ id: m.id, name: m.name, color: m.color, avatar: m.avatar, photo: m.photo, matched: true }); } });
      (cres.conversations || []).forEach((c) => { if (c.user && !seen.has(c.user.id)) { seen.add(c.user.id); people.push({ id: c.user.id, name: c.user.name, color: c.user.color, avatar: c.user.avatar, photo: c.user.photo }); } });
      if (!people.length) (mres.matches || []).forEach((m) => { if (!seen.has(m.id)) { seen.add(m.id); people.push({ id: m.id, name: m.name, color: m.color, avatar: m.avatar, photo: m.photo }); } });
    } catch (e) {}
    if (!people.length) { toast(t("No matches yet — connect with someone first!", "እስካሁን ተዛማጅ የለም — መጀመሪያ ከአንድ ሰው ጋር ይገናኙ!")); return; }
    openDatePicker(people);
  }
  function openDatePicker(people) {
    let ov = $("#datePicker");
    if (!ov) {
      ov = document.createElement("div");
      ov.id = "datePicker"; ov.className = "dpick";
      ov.innerHTML = `<div class="dpick__box"><div class="dpick__head"><b>${t("Send to…", "ወደ… ላክ")}</b><button class="dpick__x" aria-label="Close">&times;</button></div><div class="dpick__list"></div></div>`;
      document.body.appendChild(ov);
      ov.addEventListener("click", (e) => { if (e.target === ov || e.target.closest(".dpick__x")) ov.remove(); });
    }
    const list = ov.querySelector(".dpick__list");
    list.innerHTML = "";
    people.forEach((p) => {
      const row = document.createElement("button");
      row.className = "dpick__row";
      row.innerHTML = `${avatarHTML(p, "dpick__av")}<span class="dpick__name">${esc(p.name)}</span>${p.matched ? `<span class="dpick__badge">&#10084;</span>` : ""}`;
      row.addEventListener("click", async () => { ov.remove(); await sendDateTo(p); });
      list.appendChild(row);
    });
  }
  async function sendDateTo(person) {
    try {
      let poll = null, body;
      if (dateIsPoll()) {
        const opts = dateOptionText();
        poll = { prompt: datePromptText(), options: opts, senderChoice: dateChoice };
        body = "🗳 " + datePromptText() + " " + opts[0] + " / " + opts[1];
      } else {
        body = t(dateItem[0], dateItem[1]);
      }
      await API.sendMessage(person.id, body, poll);
      await openChatWith(person);
      toast("&#128172; " + t("Sent to ", "ተልኳል ወደ ") + person.name.split(" ")[0] + "!");
    } catch (e) { errToast(e); }
  }

  let dateInit = false;
  function initDate() {
    if (!dateInit) {
      dateInit = true;
      $("#dateTabs").addEventListener("click", (e) => {
        const tab = e.target.closest(".date__tab"); if (!tab) return;
        $("#dateTabs").querySelectorAll(".date__tab").forEach((x) => x.classList.remove("is-active"));
        tab.classList.add("is-active");
        dateDeck = tab.dataset.deck; nextDate();
      });
      $("#dateNext").addEventListener("click", nextDate);
      $("#dateSend").addEventListener("click", pickMatchAndSend);
    }
    nextDate();
  }

  /* =======================================================
     MATCH OF THE DAY — one daily hand-picked match + countdown
     ======================================================= */
  let motdTimer = null;
  function stopMotdTimer() { if (motdTimer) { clearInterval(motdTimer); motdTimer = null; } }
  function startMotdCountdown(resetAt) {
    stopMotdTimer();
    const wrap = $("#motdCountdown"), out = $("#motdTimer");
    if (!wrap || !out || !resetAt) return;
    const target = new Date(resetAt).getTime();
    const tick = () => {
      let d = Math.max(0, Math.floor((target - Date.now()) / 1000));
      if (d <= 0) { stopMotdTimer(); loadMotd(); return; }   // day rolled over → refresh
      const h = String(Math.floor(d / 3600)).padStart(2, "0");
      const m = String(Math.floor((d % 3600) / 60)).padStart(2, "0");
      const s = String(d % 60).padStart(2, "0");
      out.textContent = `${h}:${m}:${s}`;
    };
    wrap.hidden = false; tick(); motdTimer = setInterval(tick, 1000);
  }
  async function loadMotd() {
    const stage = $("#motdStage"); if (!stage) return;
    stage.innerHTML = `<div class="motd__loading">&#128152; ${t("Finding your match…", "ተዛማጅዎን በማግኘት ላይ…")}</div>`;
    $("#motdEmpty").hidden = true;
    try {
      const { match, resetAt, locked } = await API.matchOfTheDay();
      stage.innerHTML = "";
      $("#motdCountdown").hidden = true; stopMotdTimer();
      if (locked) {
        stage.innerHTML = `<div class="course"><div class="course__head">&#11088; ${t("Match of the Day is a Pro feature", "የዕለቱ ተዛማጅ የፕሮ አገልግሎት ነው")}</div>
          <p class="course__sub">${t("Upgrade to Pro to get a hand-picked match every day.", "በየቀኑ የተመረጠ ተዛማጅ ለማግኘት ወደ ፕሮ ያሳድጉ።")}</p>
          <button class="btn btn--gold" id="motdUpgrade">${t("See Pro plan", "የፕሮ ዕቅድ ይመልከቱ")}</button></div>`;
        $("#motdEmpty").hidden = true;
        stage.querySelector("#motdUpgrade").addEventListener("click", openSub);
        return;
      }
      if (!match) { $("#motdEmpty").hidden = false; return; }
      const card = profileCard(match, 0);
      card.classList.add("motd__card");
      // A little celebratory ribbon on top of the featured card.
      const ribbon = document.createElement("div");
      ribbon.className = "motd__ribbon";
      ribbon.innerHTML = `&#10024; ${t("Today's pick for you", "የዛሬ ምርጫዎ")}`;
      card.prepend(ribbon);
      stage.appendChild(card);
      startMotdCountdown(resetAt);
    } catch (e) { stage.innerHTML = ""; errToast(e); }
  }

  /* =======================================================
     APPOINTMENTS (couple + matchmaker view)
     ======================================================= */
  function personChip(p) {
    return `<div class="appt__person">${avatarHTML(p, "appt__av")}<div><b>${esc(p.name)}</b>${p.birthPlace ? `<small>&#128205; ${esc(p.birthPlace)}</small>` : ""}</div></div>`;
  }

  /* ---- Course materials + couple↔matchmaker chat (shared helpers) ---- */
  const MATERIAL_KINDS = [["doc", "&#128196;", ["Document", "ሰነድ"]], ["slide", "&#128202;", ["Slides", "ስላይዶች"]], ["video", "&#127909;", ["Video", "ቪዲዮ"]], ["link", "&#128279;", ["Link", "አገናኝ"]]];
  const materialIcon = (k) => (MATERIAL_KINDS.find((m) => m[0] === k) || MATERIAL_KINDS[3])[1];
  // Render a course's shared materials. When `course` is passed (matchmaker view)
  // an add form + remove buttons are shown; otherwise it's read-only (couple).
  function renderMaterials(box, materials, course) {
    const editable = !!course;
    const list = (materials || []).map((m) => `
      <li class="mat">
        <a class="mat__link" href="${esc(m.url)}" target="_blank" rel="noopener">${materialIcon(m.kind)} ${esc(m.title)}</a>
        ${editable ? `<button class="mat__rm" data-mat="${m.id}" title="${t("Remove", "አስወግድ")}">&times;</button>` : ""}
      </li>`).join("");
    box.innerHTML = `
      <div class="mats">
        <div class="mats__head">&#128218; ${t("Course materials", "የኮርስ ቁሳቁሶች")}</div>
        <ul class="mats__list">${list || `<li class="mats__empty">${editable ? t("No materials yet — share docs, slides, videos or links below.", "እስካሁን ቁሳቁስ የለም — ከታች ሰነዶች፣ ስላይዶች፣ ቪዲዮዎች ወይም አገናኞች ያጋሩ።") : t("Your matchmaker hasn't shared materials yet.", "አገናኝዎ እስካሁን ቁሳቁስ አላጋራም።")}</li>`}</ul>
        ${editable ? `
        <form class="mats__form">
          <select class="mat-kind">${MATERIAL_KINDS.map((m) => `<option value="${m[0]}">${t(m[2][0], m[2][1])}</option>`).join("")}</select>
          <input class="mat-title" placeholder="${t("Title", "ርዕስ")}" />
          <input class="mat-url" type="url" placeholder="${t("https:// link", "https:// አገናኝ")}" />
          <button type="submit" class="btn btn--primary btn--sm">${t("Share", "አጋራ")}</button>
        </form>` : ""}
      </div>`;
    if (!editable) return;
    box.querySelectorAll("[data-mat]").forEach((btn) => btn.addEventListener("click", async () => {
      try { const { course: c } = await API.removeCourseMaterial(course.id, btn.dataset.mat); renderMaterials(box, c.materials, c); }
      catch (e) { errToast(e); }
    }));
    box.querySelector(".mats__form").addEventListener("submit", async (e) => {
      e.preventDefault();
      const kind = box.querySelector(".mat-kind").value, title = box.querySelector(".mat-title").value.trim(), url = box.querySelector(".mat-url").value.trim();
      try { const { course: c } = await API.addCourseMaterial(course.id, { kind, title, url }); toast("&#128218; " + t("Material shared with the couple.", "ቁሳቁስ ለጥንዶቹ ተጋርቷል።")); renderMaterials(box, c.materials, c); }
      catch (er) { errToast(er); }
    });
  }

  // Lightweight inline chat between a member and their matchmaker. Polls for new
  // messages while mounted; pollers are cleared on navigation (stopChatPollers).
  let chatPollers = [];
  function stopChatPollers() { chatPollers.forEach(clearInterval); chatPollers = []; }
  function renderCourseChat(box, otherId, otherName) {
    box.innerHTML = `
      <div class="cchat">
        <div class="cchat__head">&#128172; ${t("Chat with", "ከ")} ${esc(otherName)}</div>
        <div class="cchat__msgs"></div>
        <form class="cchat__form"><input class="cchat__input" placeholder="${t("Type a message…", "መልእክት ይጻፉ…")}" autocomplete="off" /><button type="submit" class="btn btn--primary btn--sm">${t("Send", "ላክ")}</button></form>
      </div>`;
    const msgsEl = box.querySelector(".cchat__msgs");
    let lastCount = -1;
    async function load() {
      try {
        const { messages } = await API.thread(otherId);
        if (messages.length === lastCount) return;   // avoid needless re-render/scroll
        lastCount = messages.length;
        msgsEl.innerHTML = messages.length
          ? messages.map((m) => `<div class="cmsg ${m.fromId === currentUser.id ? "cmsg--me" : ""}"><span>${esc(m.body)}</span><time>${fmtTime(m.createdAt)}</time></div>`).join("")
          : `<p class="cchat__empty">${t("No messages yet. Say hello 👋", "እስካሁን መልእክት የለም። ሰላም ይበሉ 👋")}</p>`;
        msgsEl.scrollTop = msgsEl.scrollHeight;
      } catch (e) { /* not permitted / offline */ }
    }
    box.querySelector(".cchat__form").addEventListener("submit", async (e) => {
      e.preventDefault();
      const input = box.querySelector(".cchat__input"), v = input.value.trim(); if (!v) return;
      input.value = "";
      try { await API.sendMessage(otherId, v); lastCount = -1; await load(); } catch (err) { errToast(err); }
    });
    load();
    chatPollers.push(setInterval(load, 5000));
  }
  // Guided course card for a couple (buy after 3 months without meeting).
  async function renderCoupleCourse() {
    const slot = $("#courseSlot"); if (!slot) return;
    slot.innerHTML = "";
    let data; try { data = await API.course(); } catch (e) { return; }
    if (!data || data.courses || !data.hasChoice) return;   // matchmakers handled elsewhere
    const cur = (data.currency === "USD" ? "$" : "") + data.price + (data.currency !== "USD" ? " " + data.currency : "");
    const box = document.createElement("div");
    box.className = "course";
    slot.appendChild(box);   // in the DOM up-front so PayPal can mount into a live node
    if (data.course) {
      const c = data.course;
      const rows = c.schedule.slice(0, 6).map((s) => `<li>${new Date(s).toLocaleString([], { weekday: "short", month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })}</li>`).join("");
      box.innerHTML = `<div class="course__head">&#127891; ${t("Guided course — active", "የተመራ ኮርስ — ንቁ")}</div>
        ${data.matchmaker ? `<div class="course__mm">${avatarHTML(data.matchmaker, "course__mmav")}<div><small>${t("Your matchmaker", "አገናኝዎ")}</small><b>${esc(data.matchmaker.name)}</b></div></div>` : ""}
        <p class="course__sub">${t("Your matchmaker hosts " + c.perWeek + " Zoom classes/week for up to " + c.weeks + " weeks, so you can talk with guidance.", "አገናኝዎ በሳምንት " + c.perWeek + " የዙም ክፍሎችን እስከ " + c.weeks + " ሳምንት ያስተናግዳል።")}</p>
        ${c.zoomLink ? `<a class="btn btn--primary btn--sm" href="${esc(c.zoomLink)}" target="_blank" rel="noopener">&#128250; ${t("Join Zoom", "ዙም ተቀላቀል")}</a>` : `<p class="course__wait">${t("Your matchmaker will share the Zoom link soon.", "አገናኝዎ የዙም አገናኝ በቅርቡ ያጋራል።")}</p>`}
        <div class="course__sched"><b>${t("Upcoming classes", "መጪ ክፍሎች")}:</b><ul>${rows}</ul></div>
        <div class="course__materials"></div>
        <div class="course__chat"></div>`;
      renderMaterials(box.querySelector(".course__materials"), c.materials, null);
      if (data.matchmaker) renderCourseChat(box.querySelector(".course__chat"), data.matchmaker.id, data.matchmaker.name);
      return;
    }
    if (!data.eligible) {
      // No course yet, but a chosen couple can still meet + chat with their matchmaker.
      if (data.matchmaker) {
        box.innerHTML = `<div class="course__mm">${avatarHTML(data.matchmaker, "course__mmav")}<div><small>${t("Your matchmaker", "አገናኝዎ")}</small><b>${esc(data.matchmaker.name)}</b></div></div><div class="course__chat"></div>`;
        renderCourseChat(box.querySelector(".course__chat"), data.matchmaker.id, data.matchmaker.name);
      } else { box.remove(); }
      return;
    }
    const head = data.mandatory
      ? `&#9888; ${t("Guided course now required", "የተመራ ኮርስ አሁን ያስፈልጋል")}`
      : `&#127891; ${t("Guided course — available anytime", "የተመራ ኮርስ — በማንኛውም ጊዜ ይገኛል")}`;
    const sub = data.mandatory
      ? t("You haven't met in person within 3 months, so the matchmaker-led Zoom course is now required.", "በ3 ወር ውስጥ በአካል አልተገናኙም፣ ስለዚህ በአገናኝ የሚመራው የዙም ኮርስ አሁን ያስፈልጋል።")
      : t("Start the matchmaker-led course whenever you like: " + data.perWeek + " Zoom classes/week for up to " + data.weeks + " weeks, with tips and guided conversation.", "በአገናኝ የሚመራውን ኮርስ በፈለጉ ጊዜ ይጀምሩ፡ በሳምንት " + data.perWeek + " የዙም ክፍሎች እስከ " + data.weeks + " ሳምንት።");
    const hint = (!data.mandatory && data.daysUntilMandatory != null)
      ? `<p class="course__note">${t("It becomes required if you haven't met within 3 months", "በ3 ወር ካልተገናኙ ግዴታ ይሆናል")} (${data.daysUntilMandatory} ${t("days left", "ቀናት ቀሪ")}).</p>`
      : "";
    box.className = "course" + (data.mandatory ? " course--required" : "");
    box.innerHTML = `<div class="course__head">${head}</div>
      ${data.matchmaker ? `<div class="course__mm">${avatarHTML(data.matchmaker, "course__mmav")}<div><small>${t("Your matchmaker", "አገናኝዎ")}</small><b>${esc(data.matchmaker.name)}</b></div></div>` : ""}
      <p class="course__sub">${sub}</p>
      <div class="course__price">${cur}</div>
      ${hint}
      <div class="course__pay" id="coursePay"></div>
      <div class="course__chat"></div>`;
    if (data.matchmaker) renderCourseChat(box.querySelector(".course__chat"), data.matchmaker.id, data.matchmaker.name);
    const doneMsg = () => { toast("&#127891; " + t("Course purchased — your matchmaker will set the Zoom classes.", "ኮርስ ተገዝቷል — አገናኝዎ የዙም ክፍሎችን ያዘጋጃል።")); rainHearts(); renderCoupleCourse(); };
    await ensureBillingCfg();
    const pay = box.querySelector("#coursePay");
    if (billingCfg && billingCfg.configured && billingCfg.paypalClientId) {
      // Pay for the guided course by redirecting to PayPal.
      pay.innerHTML = `<button class="btn btn--gold btn--full" id="buyCourseBtn">&#128179; ${t("Pay with PayPal", "በ PayPal ይክፈሉ")} — ${cur}</button>
        <p class="pp-note">${t("You'll be securely redirected to PayPal to complete payment.", "ክፍያውን ለማጠናቀቅ በደህንነት ወደ PayPal ይመራሉ።")}</p>`;
      pay.querySelector("#buyCourseBtn").addEventListener("click", () => redirectToPayPal("course"));
    } else {
      pay.innerHTML = `<button class="btn btn--gold btn--full" id="buyCourseBtn">${data.mandatory ? t("Start required course", "ግዴታ ኮርስ ጀምር") : t("Buy course", "ኮርስ ግዛ")}</button>
        <p class="pp-note">${t("Demo mode — set PayPal keys to charge real payments.", "የማሳያ ሁነታ — ትክክለኛ ክፍያ ለመቀበል የ PayPal ቁልፎችን ያዘጋጁ።")}</p>`;
      pay.querySelector("#buyCourseBtn").addEventListener("click", async () => {
        try { await API.buyCourse(); doneMsg(); } catch (e) { errToast(e); }
      });
    }
  }
  async function loadAppointments() {
    const list = $("#apptsList"); if (!list) return;
    renderCoupleCourse();
    list.innerHTML = `<div class="motd__loading">&#128197; ${t("Loading…", "በመጫን ላይ…")}</div>`;
    try {
      const { appointments } = await API.appointments();
      list.innerHTML = "";
      $("#apptsEmpty").hidden = appointments.length > 0;
      appointments.forEach((a) => {
        const card = document.createElement("div");
        card.className = "appt";
        card.innerHTML = `
          <div class="appt__banner">
            <span class="appt__badge">&#9989; ${a.auto ? t("Auto-scheduled", "በራስ-ሰር የተያዘ") : t("Confirmed", "የተረጋገጠ")}</span>
            <span class="appt__when">&#128197; ${esc(a.when)}</span>
          </div>
          <div class="appt__pair">${personChip(a.groom)}<span class="appt__amp">&#128141;</span>${personChip(a.bride)}</div>
          <div class="appt__meta">
            <div><span class="appt__ic">&#128205;</span> ${esc(a.place)}</div>
            ${a.note ? `<div><span class="appt__ic">&#128221;</span> ${esc(a.note)}</div>` : ""}
            <div class="appt__by">${t("Arranged by", "ያዘጋጀው")} <b>${esc(a.matchmaker ? a.matchmaker.name : "—")}</b></div>
          </div>`;
        list.appendChild(card);
      });
    } catch (e) { list.innerHTML = ""; errToast(e); }
  }

  /* =======================================================
     MATCHMAKER DASHBOARD
     ======================================================= */
  async function loadMatchmaker() {
    const list = $("#mmList"); if (!list) return;
    if (currentUser.role !== "matchmaker") { showView(homeViewForRole(currentUser)); return; }
    list.innerHTML = `<div class="motd__loading">&#128100; ${t("Loading couples…", "ጥንዶችን በመጫን ላይ…")}</div>`;
    try {
      const { religion, couples, waiting, availability } = await API.matchmakerCouples();
      $("#mmSub").textContent = t("Couples chosen in the " + religion + " community. Set your available days, then auto-schedule by priority.",
        "በ" + religion + " ማህበረሰብ የተመረጡ ጥንዶች። የሚገኙባቸውን ቀናት ያዘጋጁ፣ ከዚያ በቅድሚያ ቅደም ተከተል ያስይዙ።");
      renderScheduler(availability, waiting);
      list.innerHTML = "";
      $("#mmEmpty").hidden = couples.length > 0;
      couples.forEach((c) => {
        const a = c.appointment;
        const card = document.createElement("div");
        card.className = "mm__card" + (a ? " mm__card--done" : "");
        card.innerHTML = `
          ${c.priority ? `<span class="mm__prio">&#11088; ${t("Priority (Pro)", "ቅድሚያ (ፕሮ)")}</span>` : ""}
          <div class="appt__pair">${personChip(c.groom)}<span class="appt__amp">&#128141;</span>${personChip(c.bride)}</div>
          ${a ? `<div class="mm__done">&#9989; ${t("Appointment set:", "ቀጠሮ ተይዟል፡")} <b>${esc(a.when)}</b> · ${esc(a.place)}${a.auto ? ` · <span class="mm__auto">${t("auto", "በራስ-ሰር")}</span>` : ""}</div>` : ""}
          <form class="mm__form">
            <input type="text" class="mm__when" placeholder="${t("Date & time (e.g. Sat 15 Aug, 3 PM)", "ቀንና ሰዓት")}" value="${a ? esc(a.when) : ""}" required />
            <input type="text" class="mm__place" placeholder="${t("Place (e.g. Family office)", "ቦታ")}" value="${a ? esc(a.place) : ""}" required />
            <input type="text" class="mm__note" placeholder="${t("Note (optional)", "ማስታወሻ (አማራጭ)")}" value="${a ? esc(a.note || "") : ""}" />
            <button type="submit" class="btn btn--primary btn--sm">${a ? t("Update appointment", "ቀጠሮ አዘምን") : t("Set appointment", "ቀጠሮ ያዙ")}</button>
          </form>`;
        card.querySelector(".mm__form").addEventListener("submit", async (e) => {
          e.preventDefault();
          try {
            await API.createAppointment({ choiceId: c.id, when: card.querySelector(".mm__when").value.trim(),
              place: card.querySelector(".mm__place").value.trim(), note: card.querySelector(".mm__note").value.trim() });
            toast("&#128197; " + t("Appointment set — both people have been notified.", "ቀጠሮ ተይዟል — ሁለቱም ተነግሯቸዋል።"));
            loadMatchmaker();
          } catch (er) { errToast(er); }
        });
        list.appendChild(card);
      });
    } catch (e) { list.innerHTML = ""; errToast(e); }
    renderMatchmakerCourses();
  }

  // Matchmaker: guided courses the couples have bought — set the Zoom link.
  // ISO datetime → value for <input type="datetime-local"> (local, no seconds).
  const isoToLocalInput = (iso) => {
    const d = new Date(iso); if (isNaN(d.getTime())) return "";
    const p = (n) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
  };
  async function renderMatchmakerCourses() {
    const wrap = $("#mmCourses"); if (!wrap) return;
    wrap.innerHTML = "";
    let data; try { data = await API.course(); } catch (e) { return; }
    if (!data.courses || !data.courses.length) return;
    const head = document.createElement("h3");
    head.className = "conn2__title"; head.style.marginTop = "1.6rem";
    head.textContent = "🎓 " + t("Guided courses", "የተመሩ ኮርሶች");
    wrap.appendChild(head);
    data.courses.forEach((c) => {
      const manual = c.scheduleMode === "manual";
      const sessionRow = (iso) => `<div class="cs-row"><input type="datetime-local" class="cs-input" value="${isoToLocalInput(iso)}"/><button type="button" class="cs-rm" title="${t("Remove", "አስወግድ")}">&times;</button></div>`;
      const card = document.createElement("div");
      card.className = "mm__card";
      card.innerHTML = `
        <div class="appt__pair">${personChip(c.groom)}<span class="appt__amp">&#128141;</span>${personChip(c.bride)}</div>
        <p class="course__sub">${t(c.perWeek + " Zoom classes/week · " + c.schedule.length + " sessions over " + c.weeks + " weeks", c.perWeek + " የዙም ክፍሎች/ሳምንት · " + c.schedule.length + " ክፍለ ጊዜዎች")} · ${manual ? t("Custom", "ብጁ") : t("Automatic", "በራስ-ሰር")}</p>
        <form class="mm__form mm__zoomform">
          <input type="url" class="mm__zoom" placeholder="${t("Zoom meeting link", "የዙም አገናኝ")}" value="${esc(c.zoomLink || "")}" />
          <button type="submit" class="btn btn--primary btn--sm">${c.zoomLink ? t("Update link", "አገናኝ አዘምን") : t("Set Zoom link", "የዙም አገናኝ ያዙ")}</button>
        </form>
        <div class="course-sched">
          <div class="course-sched__head">&#128197; ${t("Sessions", "ክፍለ ጊዜዎች")}</div>
          <div class="course-sched__list">${c.schedule.map(sessionRow).join("")}</div>
          <div class="course-sched__actions">
            <button type="button" class="btn btn--ghost btn--sm cs-add">+ ${t("Add session", "ክፍለ ጊዜ ጨምር")}</button>
            <button type="button" class="btn btn--primary btn--sm cs-save">${t("Save sessions", "ክፍለ ጊዜዎችን አስቀምጥ")}</button>
            <button type="button" class="btn btn--gold btn--sm cs-auto">&#9889; ${t("Auto-generate from availability", "ከተገኝነት በራስ-ሰር")}</button>
          </div>
        </div>
        <div class="course__materials"></div>
        <div class="mm__chats"></div>`;
      renderMaterials(card.querySelector(".course__materials"), c.materials, c);
      const chats = card.querySelector(".mm__chats");
      [c.groom, c.bride].forEach((person) => {
        const cbox = document.createElement("div"); cbox.className = "mm__chatbox";
        chats.appendChild(cbox);
        renderCourseChat(cbox, person.id, person.name);
      });
      card.querySelector(".mm__zoomform").addEventListener("submit", async (e) => {
        e.preventDefault();
        try { await API.setCourseLink(c.id, card.querySelector(".mm__zoom").value.trim()); toast(t("Zoom link saved — the couple has been notified.", "የዙም አገናኝ ተቀምጧል — ጥንዶቹ ተነግሯቸዋል።")); renderMatchmakerCourses(); }
        catch (er) { errToast(er); }
      });
      const listEl = card.querySelector(".course-sched__list");
      listEl.addEventListener("click", (e) => { if (e.target.classList.contains("cs-rm")) e.target.closest(".cs-row").remove(); });
      card.querySelector(".cs-add").addEventListener("click", () => { listEl.insertAdjacentHTML("beforeend", sessionRow("")); });
      card.querySelector(".cs-save").addEventListener("click", async () => {
        const sessions = [...listEl.querySelectorAll(".cs-input")].map((i) => i.value).filter(Boolean);
        if (!sessions.length) { toast(t("Add at least one session.", "ቢያንስ አንድ ክፍለ ጊዜ ጨምር።")); return; }
        try { await API.setCourseSchedule(c.id, sessions); toast("&#128197; " + t("Custom sessions saved — the couple has been notified.", "ብጁ ክፍለ ጊዜዎች ተቀምጠዋል — ጥንዶቹ ተነግሯቸዋል።")); renderMatchmakerCourses(); }
        catch (er) { errToast(er); }
      });
      card.querySelector(".cs-auto").addEventListener("click", async () => {
        try { await API.autoCourseSchedule(c.id); toast("&#9889; " + t("Auto-generated the 2×/week schedule — the couple has been notified.", "የ2×/ሳምንት መርሐ ግብር በራስ-ሰር ተመንጭቷል — ጥንዶቹ ተነግሯቸዋል።")); renderMatchmakerCourses(); }
        catch (er) { errToast(er); }
      });
      wrap.appendChild(card);
    });
  }

  // Smart scheduling panel: pick available weekdays, then auto-assign slots.
  const WEEKDAYS = [["Sun", "እሁድ"], ["Mon", "ሰኞ"], ["Tue", "ማክሰ"], ["Wed", "ረቡዕ"], ["Thu", "ሐሙስ"], ["Fri", "ዓርብ"], ["Sat", "ቅዳሜ"]];
  function renderScheduler(av, waiting) {
    const wrap = $("#mmSched"); if (!wrap) return;
    av = av || { days: [], time: "15:00", place: "", available: true };
    const on = av.available !== false;
    wrap.innerHTML = `
      <div class="sched">
        <div class="sched__head">&#128197; ${t("Smart scheduling", "ብልጥ መርሐ ግብር")}</div>
        <label class="sched__toggle"><input type="checkbox" id="schedAvail" ${on ? "checked" : ""}/> <span>${t("I'm available to take couples", "ጥንዶችን ለመቀበል ተገኝ ነኝ")}</span></label>
        <p class="sched__sub">${t("Pick the weekdays you hold sessions. Auto-schedule assigns waiting couples by priority (Pro first), then first-come-first-serve.", "ክፍለ ጊዜ የሚይዙባቸውን ቀናት ይምረጡ። በራስ-ሰር መርሐ ግብር ጥንዶችን በቅድሚያ (ፕሮ መጀመሪያ) ከዚያ በመጡበት ቅደም ተከተል ያስይዛል።")}</p>
        <div class="sched__days">${WEEKDAYS.map((d, i) => `<label class="sched__day"><input type="checkbox" value="${i}" ${av.days.includes(i) ? "checked" : ""}/> ${t(d[0], d[1])}</label>`).join("")}</div>
        <div class="sched__row">
          <label>${t("Time", "ሰዓት")} <input type="time" id="schedTime" value="${esc(av.time || "15:00")}"/></label>
          <input type="text" id="schedPlace" placeholder="${t("Place (e.g. Family office, Bole)", "ቦታ")}" value="${esc(av.place || "")}"/>
        </div>
        <div class="sched__actions">
          <button class="btn btn--ghost btn--sm" id="schedSave">${t("Save availability", "ተገኝነት አስቀምጥ")}</button>
          <button class="btn btn--primary btn--sm" id="schedRun">&#9889; ${t("Auto-schedule", "በራስ-ሰር አስይዝ")} ${waiting ? "(" + waiting + ")" : ""}</button>
        </div>
      </div>`;
    const collect = () => ({
      days: [...wrap.querySelectorAll(".sched__day input:checked")].map((c) => +c.value),
      time: $("#schedTime").value || "15:00", place: $("#schedPlace").value.trim(),
      available: $("#schedAvail").checked,
    });
    $("#schedSave").addEventListener("click", async () => {
      try { await API.setAvailability(collect()); toast(t("Availability saved.", "ተገኝነት ተቀምጧል።")); }
      catch (e) { errToast(e); }
    });
    $("#schedRun").addEventListener("click", async () => {
      try { await API.setAvailability(collect()); const { scheduled } = await API.autoSchedule();
        toast("&#9889; " + (scheduled ? t("Scheduled " + scheduled + " couple(s) — everyone notified.", scheduled + " ጥንድ ተይዟል — ሁሉም ተነግሯቸዋል።") : t("No couples waiting.", "የሚጠብቁ ጥንዶች የሉም።"))); loadMatchmaker(); }
      catch (e) { errToast(e); }
    });
  }

  /* =======================================================
     ADMIN DASHBOARD (side menu: overview / couples / matchmakers / members)
     ======================================================= */
  let adminInit = false, adminSearchTimer = null, adminMms = [];
  async function loadAdmin() {
    if (currentUser.role !== "admin") { showView(homeViewForRole(currentUser)); return; }
    if (!adminInit) {
      adminInit = true;
      // Side-menu section switching.
      $$("#view-admin .admin-side__link").forEach((btn) => btn.addEventListener("click", () => {
        const sec = btn.dataset.sec;
        $$("#view-admin .admin-side__link").forEach((b) => b.classList.toggle("is-active", b === btn));
        $$("#view-admin .admin-panel").forEach((p) => p.classList.toggle("is-active", p.dataset.panel === sec));
      }));
      $("#adminMmForm").addEventListener("submit", async (e) => {
        e.preventDefault();
        try {
          await API.adminAddMatchmaker({ name: $("#mmName").value.trim(), email: $("#mmEmail").value.trim(), religion: $("#mmReligion").value, password: $("#mmPass").value });
          $("#adminMmForm").reset(); toast(t("Matchmaker added.", "አገናኝ ተጨምሯል።")); refreshAdmin();
        } catch (er) { errToast(er); }
      });
      $("#adminSearch").addEventListener("input", () => { clearTimeout(adminSearchTimer); adminSearchTimer = setTimeout(renderAdminMembers, 250); });
      const resetBtn = $("#adminResetBtn");
      if (resetBtn) resetBtn.addEventListener("click", async () => {
        const ok = await confirmModal({
          danger: true, icon: "&#9888;",
          title: t("Reset all demo data?", "ሁሉንም የማሳያ ውሂብ ዳግም ማስጀመር?"),
          message: t("This deletes every account, couple, appointment and course and re-seeds the fresh demo data. You'll be signed out.",
            "ይህ እያንዳንዱን መለያ፣ ጥንድ፣ ቀጠሮና ኮርስ ሰርዞ አዲሱን የማሳያ ውሂብ እንደገና ይዘራል። ከመለያዎ ይወጣሉ።"),
          confirmText: t("Reset everything", "ሁሉንም ዳግም አስጀምር"), cancelText: t("Cancel", "ተወው"),
        });
        if (!ok) return;
        try {
          await API.reset();
          toast("&#8635; " + t("Demo data reset — signing you out.", "የማሳያ ውሂብ ዳግም ተጀምሯል — በመውጣት ላይ።"));
          setTimeout(() => { API.logout(); location.href = location.pathname; }, 1000);
        } catch (e) { errToast(e); }
      });
    }
    refreshAdmin();
  }
  function refreshAdmin() { renderAdminStats(); renderPayStatus(); renderAdminMatchmakers(); renderAdminCouples(); renderAdminMembers(); }

  async function renderPayStatus() {
    const el = $("#adminPayStatus"); if (!el) return;
    try {
      const s = await API.paypalStatus();
      const ok = s.auth === "ok";
      const cls = ok ? "pay-status--ok" : "pay-status--warn";
      const label = ok
        ? "&#9989; " + t("PayPal is live", "PayPal ስራ ላይ ነው") + " (" + esc(s.env) + ")"
        : s.auth === "failed"
        ? "&#9888; " + t("PayPal keys rejected", "የ PayPal ቁልፎች ተቀባይነት አላገኙም")
        : "&#9888; " + t("PayPal not configured — payments run in demo mode", "PayPal አልተዋቀረም — ክፍያዎች በማሳያ ሁነታ ናቸው");
      el.className = "pay-status " + cls;
      el.innerHTML = `<b>${label}</b><span>${esc(s.hint || "")}</span>${s.error ? `<span class="pay-status__err">${esc(s.error)}</span>` : ""}`;
    } catch (e) { el.innerHTML = ""; }
  }

  async function renderAdminStats() {
    const wrap = $("#adminStats"); if (!wrap) return;
    try {
      const s = await API.adminOverview();
      const tile = (n, label, sub) => `<div class="admin-stat"><b>${n}</b><span>${label}</span>${sub ? `<em>${sub}</em>` : ""}</div>`;
      wrap.innerHTML = [
        tile(s.members, t("Members", "አባላት"), s.verified + " " + t("verified", "የተረጋገጡ")),
        tile(s.pro, t("Pro members", "ፕሮ አባላት"), s.plus + " " + t("Plus", "ፕላስ")),
        tile(s.boosted, t("Boosted", "የተጋሉ")),
        tile(s.matchmakers, t("Matchmakers", "አገናኞች"), s.availableMatchmakers + " " + t("available", "ተገኝ")),
        tile(s.couples, t("Couples", "ጥንዶች"), s.assignedCouples + " " + t("assigned", "የተመደቡ")),
        tile(s.scheduledCouples, t("Scheduled", "የተያዙ"), s.waitingCouples + " " + t("waiting", "በመጠባበቅ")),
        tile(s.appointments, t("Appointments", "ቀጠሮዎች")),
        tile(s.courses, t("Courses", "ኮርሶች")),
      ].join("");
    } catch (e) {}
  }

  const availText = (m) => {
    if (!m.availability || !m.availability.days || !m.availability.days.length) return t("no days set", "ቀናት አልተዘጋጁም");
    const days = m.availability.days.map((d) => t(WEEKDAYS[d][0], WEEKDAYS[d][1])).join(", ");
    return days + (m.availability.time ? " · " + m.availability.time : "") + (m.availability.place ? " · " + m.availability.place : "");
  };
  const availBadge = (m) => m.available
    ? `<span class="pill pill--ok">&#9679; ${t("Available", "ተገኝ")}</span>`
    : `<span class="pill pill--off">&#9679; ${t("Off", "ውጭ")}</span>`;

  async function renderAdminMatchmakers() {
    const list = $("#adminMmList"); if (!list) return;
    try {
      const { matchmakers, religions } = await API.adminMatchmakers();
      adminMms = matchmakers;
      const dl = $("#mmReligionList");
      if (dl && !dl.dataset.filled) { dl.innerHTML = religions.map((r) => `<option value="${esc(r)}"></option>`).join(""); dl.dataset.filled = "1"; }
      list.innerHTML = matchmakers.map((m) => `
        <div class="admin-row">
          <div>${avatarHTML(m, "admin-av")}</div>
          <div class="admin-row__body">
            <b>${esc(m.name)} ${availBadge(m)}</b>
            <small>${esc(m.religion)} · ${esc(m.email)}</small>
            <small>${m.couples} ${t("couples", "ጥንዶች")} · ${m.waiting} ${t("waiting", "በመጠባበቅ")} · ${m.courses} ${t("courses", "ኮርሶች")}</small>
            <small class="admin-row__avail">&#128197; ${esc(availText(m))}</small>
          </div>
          <button class="btn btn--danger btn--sm" data-rm="${m.id}">${t("Remove", "አስወግድ")}</button>
        </div>`).join("");
      list.querySelectorAll("[data-rm]").forEach((btn) => btn.addEventListener("click", async () => {
        if (!confirm(t("Remove this matchmaker?", "ይህን አገናኝ ያስወግዱ?"))) return;
        try { await API.adminRemoveMatchmaker(btn.dataset.rm); refreshAdmin(); } catch (e) { errToast(e); }
      }));
    } catch (e) { errToast(e); }
  }

  async function renderAdminCouples() {
    const list = $("#adminCouples"); if (!list) return;
    try {
      const { couples, matchmakers } = await API.adminCouples();
      if (!couples.length) { list.innerHTML = `<p class="empty">${t("No couples yet.", "እስካሁን ጥንዶች የሉም።")}</p>`; return; }
      const opts = (c) => {
        const auto = `<option value="">${t("Auto (by religion)", "በራስ-ሰር (በሃይማኖት)")}</option>`;
        const rows = matchmakers.map((m) => {
          const sel = c.matchmaker && c.matchmaker.id === m.id && c.assignedExplicitly ? " selected" : "";
          const tag = m.available ? t("available", "ተገኝ") : t("off", "ውጭ");
          return `<option value="${m.id}"${sel}>${esc(m.name)} · ${esc(m.religion)} — ${tag} (${m.load})</option>`;
        }).join("");
        return auto + rows;
      };
      list.innerHTML = couples.map((c) => `
        <div class="admin-row admin-couple">
          <div class="admin-couple__pair">${avatarHTML(c.groom, "admin-av")}<span class="admin-couple__amp">&#128149;</span>${avatarHTML(c.bride, "admin-av")}</div>
          <div class="admin-row__body">
            <b>${esc(c.groom.name)} &amp; ${esc(c.bride.name)} ${c.priority ? `<span class="mm__prio">&#11088; ${t("Pro", "ፕሮ")}</span>` : ""}</b>
            <small>${esc(c.religion)} · ${c.appointment ? "&#9989; " + t("appointment set", "ቀጠሮ ተይዟል") : "&#9203; " + t("waiting", "በመጠባበቅ")}${c.hasCourse ? " · &#127891; " + t("course", "ኮርስ") : ""}</small>
            <small>${t("Matchmaker", "አገናኝ")}: ${c.matchmaker ? esc(c.matchmaker.name) + " " + (c.assignedExplicitly ? "" : "(" + t("default", "ነባሪ") + ")") : "—"}</small>
          </div>
          <div class="admin-couple__assign">
            <label>${t("Assign", "መድብ")}</label>
            <select data-assign="${c.id}">${opts(c)}</select>
          </div>
        </div>`).join("");
      list.querySelectorAll("[data-assign]").forEach((sel) => sel.addEventListener("change", async () => {
        try {
          const res = await API.adminAssignMatchmaker(sel.dataset.assign, sel.value);
          toast("&#128149; " + (res.cleared ? t("Reverted to the default matchmaker.", "ወደ ነባሪ አገናኝ ተመልሷል።") : t("Assigned " + (res.matchmaker ? res.matchmaker.name : "matchmaker") + " — everyone notified.", "ተመድቧል — ሁሉም ተነግሯቸዋል።")));
          refreshAdmin();
        } catch (e) { errToast(e); }
      }));
    } catch (e) { errToast(e); }
  }
  async function renderAdminMembers() {
    const list = $("#adminMemList"); if (!list) return;
    try {
      const { members } = await API.adminMembers($("#adminSearch").value.trim());
      if (!members.length) { list.innerHTML = `<p class="empty">${t("No members found.", "አባል አልተገኘም።")}</p>`; return; }
      list.innerHTML = members.map((m) => `
        <div class="admin-row">
          <div>${avatarHTML(m, "admin-av")}</div>
          <div class="admin-row__body"><b>${esc(m.name)}${m.boosted ? ` <span class="mm__prio">&#9889; ${t("Boosted", "ተጋልቷል")}</span>` : ""}</b><small>${esc(m.gender || "")} · ${esc(m.religion || "")} · ${esc(m.city || "")} · ${esc((m.tier || "free").toUpperCase())}</small></div>
          <button class="btn ${m.boosted ? "btn--ghost" : "btn--gold"} btn--sm" data-boost="${m.id}" data-on="${m.boosted ? "1" : ""}">${m.boosted ? t("Unboost", "ማጉላት አቁም") : "&#9889; " + t("Boost", "አጉላ")}</button>
        </div>`).join("");
      list.querySelectorAll("[data-boost]").forEach((btn) => btn.addEventListener("click", async () => {
        try { if (btn.dataset.on) await API.adminUnboost(btn.dataset.boost); else { await API.adminBoost(btn.dataset.boost); rainHearts(); }
          renderAdminMembers(); renderAdminStats(); } catch (e) { errToast(e); }
      }));
    } catch (e) { errToast(e); }
  }

  /* Contact form (demo) */
  const contactForm = $("#contactForm");
  if (contactForm) contactForm.addEventListener("submit", (e) => {
    e.preventDefault(); contactForm.reset();
    toast(t("Thanks! We'll be in touch soon.", "አመሰግናለሁ! በቅርቡ እናገኝዎታለን።"));
  });

  /* Demo-account quick-fill buttons on the sign-in page */
  $$(".demo-acct").forEach((btn) => btn.addEventListener("click", () => {
    $("#lgEmail").value = btn.dataset.demoEmail || "";
    $("#lgPassword").value = btn.dataset.demoPass || "";
    $("#lgPassword").focus();
  }));

  /* =======================================================
     MESSAGING / CHAT
     ======================================================= */
  const chatPanel = $("#chatPanel");
  let activeThread = null;          // other user's id
  let activeUser = null;            // other user object
  const renderedIds = new Set();
  let onlineUsers = new Set();      // ids currently connected
  let typingSentAt = 0, typingStopTimer = null, typingHideTimer = null;
  let othersReadMine = false;       // has the other party read my latest message?

  const isOnline = (id) => onlineUsers.has(id);
  const presenceDot = (id) => `<span class="pdot ${isOnline(id) ? "pdot--on" : ""}"></span>`;

  function setChatStatus() {
    const el = $("#chatStatus");
    if (!activeUser) { el.hidden = true; return; }
    el.hidden = false;
    el.innerHTML = isOnline(activeUser.id) ? `${presenceDot(activeUser.id)} ${t("Online", "በመስመር ላይ")}` : `${presenceDot(activeUser.id)} ${t("Offline", "ከመስመር ውጭ")}`;
  }
  function setSeen(on) {
    const box = $("#chatMessages");
    let el = box.querySelector(".seenrow");
    if (on) { if (!el) { el = document.createElement("div"); el.className = "seenrow"; box.appendChild(el); } el.innerHTML = "&#10003;&#10003; Seen"; }
    else if (el) { el.remove(); }
    box.scrollTop = box.scrollHeight;
  }
  // Show "Seen" only when the other party has read my messages AND my message is last.
  function renderSeen() {
    const bubbles = $("#chatMessages").querySelectorAll(".bubble");
    const last = bubbles[bubbles.length - 1];
    setSeen(othersReadMine && !!last && last.classList.contains("bubble--me"));
  }

  function openChat() { chatPanel.hidden = false; loadConversations(); }
  function closeChat() { chatPanel.hidden = true; showList(); }
  $("#chatFab").addEventListener("click", () => (chatPanel.hidden ? openChat() : closeChat()));
  $("#chatClose").addEventListener("click", closeChat);
  $("#chatBack").addEventListener("click", showList);
  $("#messagesBtn").addEventListener("click", openChat);

  function showList() {
    if (activeThread) sendTyping(false);
    activeThread = null; activeUser = null; othersReadMine = false;
    $("#chatThread").hidden = true; $("#chatList").hidden = false;
    $("#chatBack").hidden = true; $("#chatTitle").textContent = "Messages";
    $("#chatStatus").hidden = true; $("#chatTyping").hidden = true;
    hideChatSuggest();
    loadConversations();
  }
  function hideChatSuggest() { const s = $("#chatSuggest"); if (s) { s.hidden = true; s.innerHTML = ""; } }

  async function loadConversations() {
    if (!currentUser) return;
    try {
      const { conversations } = await API.conversations();
      const list = $("#chatList");
      if (!conversations.length) { list.innerHTML = `<p class="chat__empty">${t("No conversations yet. Open a profile and tap <b>Message</b> to start one.", "እስካሁን ውይይት የለም። ፕሮፋይል ከፍተው <b>መልዕክት</b> ን ይንኩ።")}</p>`; return; }
      list.innerHTML = conversations.map((c) => `
        <button class="conv" data-uid="${esc(c.user.id)}">
          <div class="conv__avatarwrap">${avatarHTML(c.user, "conv__avatar")}${presenceDot(c.user.id)}</div>
          <div class="conv__body"><div class="conv__top"><span class="conv__name">${esc(c.user.name)}</span><span class="conv__time">${timeAgo(c.lastAt)}</span></div><div class="conv__last">${esc(c.lastMessage)}</div></div>
          ${c.unread ? `<span class="badge">${c.unread}</span>` : ""}
        </button>`).join("");
      $$(".conv", list).forEach((b) => b.addEventListener("click", () => openThread(b.dataset.uid)));
    } catch (err) { errToast(err); }
  }

  async function openChatWith(user) {
    if (!currentUser) return openAuth();
    openChat();
    activeUser = user;
    openThread(user.id);
  }

  async function openThread(userId) {
    try {
      const { messages, user } = await API.thread(userId);
      activeThread = userId; activeUser = user;
      renderedIds.clear();
      Object.keys(pollEls).forEach((k) => delete pollEls[k]);
      $("#chatList").hidden = true; $("#chatThread").hidden = false; $("#chatBack").hidden = false;
      $("#chatTyping").hidden = true;
      $("#chatTitle").textContent = user ? user.name : "Chat";
      setChatStatus();
      const box = $("#chatMessages"); box.innerHTML = "";
      messages.forEach(appendMessage);
      const last = messages[messages.length - 1];
      othersReadMine = !!last && last.fromId === currentUser.id && last.read;
      renderSeen();
      box.scrollTop = box.scrollHeight;
      $("#chatInput").focus();
      refreshUnread();
    } catch (err) { errToast(err); }
  }

  const pollEls = {};   // messageId -> poll card element (so we can re-render on answer)
  function appendMessage(m) {
    if (renderedIds.has(m.id)) return;
    renderedIds.add(m.id);
    const mine = m.fromId === currentUser.id;
    const box = $("#chatMessages");
    const seen = box.querySelector(".seenrow"); if (seen) seen.remove();
    let el;
    if (m.poll) {
      el = document.createElement("div");
      pollEls[m.id] = el;
      renderPollCard(el, m);
    } else {
      el = document.createElement("div");
      el.className = "bubble " + (mine ? "bubble--me" : "bubble--them") + (m.system ? " bubble--system" : "");
      el.innerHTML = `<div class="bubble__body">${esc(m.body)}</div><div class="bubble__time">${fmtTime(m.createdAt)}</div>`;
    }
    box.appendChild(el);
    // A message from the other party means my previous "seen" no longer applies.
    if (!mine) othersReadMine = false;
    renderSeen();
    box.scrollTop = box.scrollHeight;
  }

  /* ---------- Poll cards (Virtual Date questions sent to chat) ---------- */
  function renderPollCard(el, m) {
    const mine = m.fromId === currentUser.id;              // I authored the poll
    const p = m.poll;
    const answered = p.responderChoice != null;
    el.className = "pollcard " + (mine ? "pollcard--me" : "pollcard--them");
    // My own pick (relative to viewer) and the other person's pick.
    const myPick = mine ? p.senderChoice : (answered ? p.responderChoice : null);
    const theirPick = mine ? (answered ? p.responderChoice : null) : p.senderChoice;
    // The responder only sees the author's choice AFTER they've answered.
    const revealTheirs = mine ? answered : answered;
    const canAnswer = !mine && !answered;
    let optsHtml = "";
    p.options.forEach((opt, i) => {
      const badges =
        (myPick === i ? `<span class="pollcard__who pollcard__who--me">${t("You", "አንተ")}</span>` : "") +
        (revealTheirs && theirPick === i ? `<span class="pollcard__who pollcard__who--them">${t("Them", "እነሱ")}</span>` : "");
      const cls = "pollcard__opt" + (myPick === i ? " is-mine" : "") + (revealTheirs && theirPick === i ? " is-theirs" : "") + (canAnswer ? " is-clickable" : "");
      optsHtml += `<button class="${cls}" data-i="${i}" ${canAnswer ? "" : "disabled"}>${esc(opt)} ${badges}</button>`;
    });
    let footer;
    if (canAnswer) footer = t("&#128499;&#65039; Tap your answer to reveal theirs", "&#128499;&#65039; መልስዎን ይንኩ የእነሱን ለመግለጥ");
    else if (!answered && mine) footer = t("&#9203; Waiting for their answer…", "&#9203; መልሳቸውን በመጠበቅ ላይ…");
    else {
      const same = p.senderChoice === p.responderChoice;
      footer = same ? t("&#127881; You both chose the same!", "&#127881; ሁለታችሁም አንድ አይነት መረጣችሁ!") : t("&#128293; Opposites attract!", "&#128293; ተቃራኒዎች ይሳሳባሉ!");
    }
    el.innerHTML =
      `<div class="pollcard__q">&#128499;&#65039; ${esc(p.prompt)}</div>` +
      `<div class="pollcard__opts">${optsHtml}</div>` +
      `<div class="pollcard__foot">${footer}</div>` +
      `<div class="bubble__time">${fmtTime(m.createdAt)}</div>`;
    if (canAnswer) {
      el.querySelectorAll(".pollcard__opt").forEach((btn) => btn.addEventListener("click", async () => {
        const i = Number(btn.dataset.i);
        try {
          const { message } = await API.answerPoll(m.id, i);
          m.poll = message.poll;
          renderPollCard(el, m);
          rainHearts();
        } catch (e) { errToast(e); }
      }));
    }
  }
  function updatePoll(m) {
    const el = pollEls[m.id];
    if (el) renderPollCard(el, m);
  }

  $("#chatCompose").addEventListener("submit", async (e) => {
    e.preventDefault();
    const input = $("#chatInput"); const body = input.value.trim();
    if (!body || !activeThread) return;
    input.value = "";
    sendTyping(false);
    othersReadMine = false; // set synchronously so a fast read-receipt can flip it back true
    try {
      // Send over REST (returns the persisted message, so delivery is reliable).
      // The server also echoes over WebSocket to our other tabs; appendMessage
      // dedupes by message id so the echo never double-renders.
      const { message } = await API.sendMessage(activeThread, body);
      appendMessage(message);
      hideChatSuggest();
    } catch (err) { input.value = body; errToast(err); }
  });

  /* ---------- AI icebreaker suggestions ---------- */
  $("#chatAiBtn").addEventListener("click", async () => {
    if (!activeThread || !activeUser) return;
    const btn = $("#chatAiBtn"), box = $("#chatSuggest");
    btn.disabled = true;
    box.hidden = false;
    box.innerHTML = `<div class="chat__suggest-load">&#10024; ${t("Thinking of openers…", "የመክፈቻ ሐሳቦችን በማሰብ ላይ…")}</div>`;
    try {
      const { suggestions, aiPowered } = await API.aiIcebreakers(activeThread);
      if (!suggestions || !suggestions.length) return hideChatSuggest();
      box.innerHTML =
        `<div class="chat__suggest-head">&#10024; ${t("Suggested openers", "የተጠቆሙ መክፈቻዎች")} <button type="button" class="chat__suggest-x" aria-label="Close">&times;</button></div>` +
        suggestions.map((s) => `<button type="button" class="chat__chip">${esc(s)}</button>`).join("");
      box.querySelector(".chat__suggest-x").addEventListener("click", hideChatSuggest);
      box.querySelectorAll(".chat__chip").forEach((chip) => chip.addEventListener("click", () => {
        const inp = $("#chatInput"); inp.value = chip.textContent; inp.focus(); hideChatSuggest();
      }));
    } catch (e) { errToast(e); hideChatSuggest(); }
    finally { btn.disabled = false; }
  });

  /* ---------- Typing indicator ---------- */
  function sendTyping(on) {
    if (!activeThread) return;
    if (on) {
      const now = Date.now();
      if (now - typingSentAt > 1800) { Socket.send({ type: "typing", to: activeThread, typing: true }); typingSentAt = now; }
      clearTimeout(typingStopTimer);
      typingStopTimer = setTimeout(() => sendTyping(false), 1600);
    } else {
      clearTimeout(typingStopTimer); typingSentAt = 0;
      Socket.send({ type: "typing", to: activeThread, typing: false });
    }
  }
  $("#chatInput").addEventListener("input", () => { if ($("#chatInput").value.trim()) sendTyping(true); });

  Socket.on("typing", (msg) => {
    if (!currentUser || chatPanel.hidden || msg.from !== activeThread) return;
    const box = $("#chatTyping");
    if (msg.typing) {
      $("#typingName").textContent = (activeUser && activeUser.name.split(" ")[0] + " is typing") || "typing";
      box.hidden = false;
      $("#chatMessages").scrollTop = $("#chatMessages").scrollHeight;
      clearTimeout(typingHideTimer); typingHideTimer = setTimeout(() => (box.hidden = true), 4000);
    } else { box.hidden = true; }
  });

  /* ---------- Presence + read receipts (real-time) ---------- */
  Socket.on("ready", (msg) => { onlineUsers = new Set(msg.online || []); setChatStatus(); if (!chatPanel.hidden && $("#chatList").hidden === false) loadConversations(); });
  Socket.on("presence", (msg) => {
    if (msg.online) onlineUsers.add(msg.userId); else onlineUsers.delete(msg.userId);
    setChatStatus();
    if (!chatPanel.hidden && !$("#chatList").hidden) loadConversations();
  });
  Socket.on("read", (msg) => {
    if (currentUser && activeThread === msg.from) { othersReadMine = true; renderSeen(); }
  });

  // Real-time inbound
  Socket.on("message", (msg) => {
    const m = msg.message; if (!currentUser) return;
    const otherId = m.fromId === currentUser.id ? m.toId : m.fromId;
    if (!chatPanel.hidden && activeThread === otherId) {
      appendMessage(m);
      if (m.toId === currentUser.id) API.thread(otherId).then(refreshUnread).catch(() => {});
    } else if (m.toId === currentUser.id) {
      refreshUnread();
      toast("&#128172; " + esc((msg.from && msg.from.name) || "New message") + ": " + esc(m.body.slice(0, 40)));
      if (!chatPanel.hidden) loadConversations();
    }
  });

  // The recipient answered one of my polls — reveal their choice live.
  Socket.on("pollupdate", (msg) => {
    const m = msg.message; if (!m || !m.poll) return;
    updatePoll(m);
  });

  async function refreshUnread() {
    if (!currentUser) return;
    try {
      const { count } = await API.unreadCount();
      [$("#msgBadge"), $("#fabBadge")].forEach((b) => { b.textContent = count; b.hidden = count === 0; });
    } catch (e) {}
  }

  /* =======================================================
     LOVE INTERESTS YOU SENT (star icon) — split accepted / not accepted
     ======================================================= */
  async function refreshInterestBadge() {
    if (!currentUser) return;
    try {
      const { acceptedCount } = await API.interestsSent();
      const b = $("#interestBadge");
      b.textContent = acceptedCount; b.hidden = !acceptedCount;
    } catch (e) {}
  }
  $("#interestsBtn").addEventListener("click", async () => {
    if (!currentUser) return openAuth();
    try {
      const { accepted, pending } = await API.interestsSent();
      let outgoing = [];
      try { outgoing = (await API.connections()).outgoing || []; } catch (e) {}
      showView("matches", { skipLoad: true });
      setMatchesMode("sent");
      const ex = $(".likes-cta"); if (ex) ex.remove();
      grid.classList.remove("grid--locked");
      const total = renderGroups(grid, [
        { title: t("Accepted you", "እርስዎን ተቀብለዋል"), icon: "&#10084;", profiles: accepted },
        { title: t("Not accepted yet", "እስካሁን አልተቀበሉም"), icon: "&#8987;", profiles: pending },
        { title: t("Family requests you sent", "የላኩት የቤተሰብ ጥያቄዎች"), icon: "&#128279;", items: outgoing, render: (f) => familyCard(f, "sent") },
      ], $("#profilesEmpty"));
      $("#profilesEmpty").textContent = t("You haven't sent any love interests yet. Open a profile and tap Express Interest.", "እስካሁን ምንም የፍቅር ፍላጎት አልላኩም። ፕሮፋይል ከፍተው ፍላጎት ግለጹ የሚለውን ይንኩ።");
      toast("&#9733; " + t("Interests you sent — ", "የላኩት ፍላጎቶች — ") + accepted.length + t(" accepted, ", " ተቀብለዋል፣ ") + pending.length + t(" pending", " በመጠበቅ ላይ"));
    } catch (err) { errToast(err); }
  });

  /* =======================================================
     NOTIFICATIONS (bell + dropdown)
     ======================================================= */
  const notif = $("#notif"), notifBtn = $("#notifBtn"), notifPop = $("#notifPop");
  function notifText(n) {
    const nm = n.from ? n.from.name.split(" ")[0] : t("Someone", "አንድ ሰው");
    switch (n.type) {
      case "interest": return "&#128149; " + esc(nm) + t(" sent you a love request.", " የፍቅር ጥያቄ ላከ/ች።");
      case "interest_accepted": return "&#127881; " + esc(nm) + t(" accepted your interest — view their full profile.", " ፍላጎትዎን ተቀበለ/ች — ሙሉ ፕሮፋይላቸውን ይመልከቱ።");
      case "connection_request": return "&#128279; " + esc(nm) + t(" wants to connect families.", " ቤተሰቦችን ማገናኘት ይፈልጋል/ጋለች።");
      case "connection_accepted": return "&#129309; " + esc(nm) + t(" accepted your family connection.", " የቤተሰብ ግንኙነትዎን ተቀበለ/ች።");
      case "chosen": return "&#128141; " + esc(nm) + t(" has chosen a match — please arrange their appointment.", " ተዛማጅ መርጧል — እባክዎ ቀጠሮ ያዘጋጁ።");
      case "chosen_you": return "&#128141; " + esc(nm) + t(" has chosen you! Your matchmaker will set up a meeting.", " እርስዎን መርጧል! አገናኝዎ ስብሰባ ያዘጋጃል።");
      case "appointment": return "&#128197; " + t("Your appointment has been set — see Appointments for the details.", "ቀጠሮዎ ተይዟል — ዝርዝሩን በ«ቀጠሮዎች» ይመልከቱ።");
      case "course": return "&#127891; " + t("Your guided course was updated — see Appointments.", "የተመራ ኮርስዎ ተዘምኗል — በ«ቀጠሮዎች» ይመልከቱ።");
      case "matchmaker": return "&#129333; " + esc(nm) + t(" is now your matchmaker.", " አሁን አገናኝዎ ነው።");
      case "assigned": return "&#129333; " + t("A couple was assigned to you.", "አንድ ጥንድ ተመድቦልዎታል።");
      case "newReligion": return "&#128276; " + t("New religion submitted", "አዲስ ሃይማኖት ቀርቧል") + (n.religion ? ": <b>" + esc(n.religion) + "</b>" : "") + " — " + esc(nm) + t(". Consider adding a matchmaker for it.", "። ለእሱ አገናኝ ማከል ያስቡበት።");
      default: return t("New notification", "አዲስ ማሳወቂያ");
    }
  }
  function renderNotifications(list) {
    if (!list.length) { $("#notifList").innerHTML = `<p class="notif__empty">${t("No notifications yet.", "እስካሁን ማሳወቂያ የለም።")}</p>`; return; }
    $("#notifList").innerHTML = "";
    // Notifications are informational only — accept/decline lives on the
    // Requests page. Pending requests get a gentle hint to head there.
    const needsAction = (n) => (n.type === "interest" || n.type === "connection_request") && n.from;
    list.forEach((n) => {
      const row = document.createElement("div");
      row.className = "notif__item" + (n.read ? "" : " unread");
      const hint = needsAction(n)
        ? `<a class="notif__cta" data-a="go">${t("Open Requests", "ጥያቄዎችን ክፈት")} &rarr;</a>`
        : "";
      row.innerHTML = `<div class="notif__row">${n.from ? avatarHTML(n.from, "notif__av") : "<span class='notif__av notif__av--sys'>&#128276;</span>"}<div class="notif__body"><div>${notifText(n)}</div><div class="notif__time">${timeAgo(n.createdAt)}</div>${hint}</div></div>`;
      const go = row.querySelector('[data-a="go"]');
      if (go) go.addEventListener("click", (e) => { e.stopPropagation(); closeNotif(); showView("requests"); });
      if (n.from) row.querySelector(".notif__row").addEventListener("click", (e) => { if (e.target.closest("[data-a]")) return; closeNotif(); openProfile(n.from.id); });
      $("#notifList").appendChild(row);
    });
  }
  async function refreshNotifications() {
    if (!currentUser) return;
    try {
      const { notifications, unread } = await API.notifications();
      const b = $("#notifBadge"); b.textContent = unread; b.hidden = unread === 0;
      if (!notifPop.hidden) renderNotifications(notifications);
      refreshInterestBadge();
    } catch (e) {}
  }
  function openNotif() { notifPop.hidden = false; requestAnimationFrame(() => notif.classList.add("open")); loadNotifOpen(); }
  function closeNotif() { notif.classList.remove("open"); setTimeout(() => { if (!notif.classList.contains("open")) notifPop.hidden = true; }, 200); }
  async function loadNotifOpen() {
    try {
      const { notifications } = await API.notifications();
      renderNotifications(notifications);
      await API.markNotificationsRead();
      $("#notifBadge").hidden = true; $("#notifBadge").textContent = "0";
    } catch (e) {}
  }
  notifBtn.addEventListener("click", (e) => { e.stopPropagation(); notif.classList.contains("open") ? closeNotif() : openNotif(); });
  document.addEventListener("click", (e) => { if (!e.target.closest("#notif")) closeNotif(); });
  Socket.on("notification", () => refreshNotifications());
  Socket.on("interest", () => refreshNotifications());

  /* =======================================================
     EDIT / DELETE PROFILE
     ======================================================= */
  let epPhotoUrl = null, epColor = 0, epGallery = [];
  (function epSwatches() {
    const wrap = $("#epSwatches");
    AVATAR_COLORS.forEach((c, i) => {
      const s = document.createElement("button");
      s.type = "button"; s.className = "swatch"; s.style.background = c;
      s.addEventListener("click", () => { epColor = i; $$(".swatch", wrap).forEach((x) => x.classList.remove("active")); s.classList.add("active"); });
      wrap.appendChild(s);
    });
  })();
  wirePhoto("epPhoto", "epPhotoPreview", (u) => (epPhotoUrl = u));

  /* Gallery editor: up to 5 photos */
  function renderGalleryEditor() {
    const wrap = $("#epGallery");
    let html = epGallery.map((url, i) => `<div class="gslot gslot--has" style="background-image:url('${esc(url)}')"><button type="button" class="gslot__del" data-gi="${i}">&times;</button></div>`).join("");
    if (epGallery.length < 5) html += `<label class="gslot gslot--add"><span>&#43;</span><input type="file" accept="image/*" id="epGalleryInput" hidden /></label>`;
    wrap.innerHTML = html;
    $$(".gslot__del", wrap).forEach((b) => b.addEventListener("click", () => { epGallery.splice(+b.dataset.gi, 1); renderGalleryEditor(); }));
    const inp = $("#epGalleryInput");
    if (inp) inp.addEventListener("change", async () => {
      const file = inp.files[0]; if (!file) return;
      try { const { url } = await API.upload(file); epGallery.push(url); renderGalleryEditor(); } catch (e) { errToast(e); }
    });
  }

  function renderVerifyBox() {
    const box = $("#verifyActions");
    if (currentUser.verified) { box.innerHTML = `<span class="verify-ok">&#10003; ${t("Verified", "የተረጋገጠ")}</span>`; return; }
    if (currentUser.plan !== "premium") { box.innerHTML = `<button type="button" class="btn btn--ghost btn--sm" id="verifyUpgrade">&#128081; ${t("Upgrade to verify", "ለማረጋገጥ ያሳድጉ")}</button>`; $("#verifyUpgrade").addEventListener("click", () => { closeEdit(); showView("pricing"); }); return; }
    box.innerHTML = `<label class="btn btn--outline btn--sm">&#128247; ${t("Upload ID photo", "የመታወቂያ ፎቶ ይስቀሉ")}<input type="file" accept="image/*" id="verifyInput" hidden /></label>`;
    $("#verifyInput").addEventListener("change", async () => {
      const file = $("#verifyInput").files[0]; if (!file) return;
      try {
        const { url } = await API.upload(file);
        const { user } = await API.verify(url);
        currentUser = user; updateAuthUI(); renderVerifyBox(); loadProfiles();
        toast("&#10003; " + t("Your profile is now verified!", "ፕሮፋይልዎ አሁን ተረጋግጧል!"));
      } catch (e) { if (/upgrade|premium/i.test(e.message)) { errToast(e); closeEdit(); showView("pricing"); } else errToast(e); }
    });
  }

  const editModal = $("#editModal");
  function openEdit() {
    if (!currentUser) return openAuth();
    closeUserMenu();
    const u = currentUser;
    $("#epName").value = u.name || ""; $("#epAge").value = u.age || "";
    $("#epGender").value = u.gender || "Female"; $("#epProfession").value = u.profession || "";
    $("#epCity").value = u.city || ""; $("#epCommunity").value = u.community || "";
    $("#epAbout").value = u.about || "";
    epColor = u.color || 0; epPhotoUrl = u.photo || null; epGallery = (u.photos || []).slice();
    $$("#epSwatches .swatch").forEach((x, i) => x.classList.toggle("active", i === epColor));
    const pv = $("#epPhotoPreview");
    if (u.photo) { pv.style.backgroundImage = "url('" + u.photo + "')"; pv.classList.add("has-photo"); pv.textContent = ""; }
    else { pv.style.backgroundImage = ""; pv.classList.remove("has-photo"); pv.textContent = "\u{1F464}"; }
    renderGalleryEditor(); renderVerifyBox();
    editModal.hidden = false; document.body.style.overflow = "hidden";
  }
  function closeEdit() { editModal.hidden = true; document.body.style.overflow = ""; }
  $("#editProfileBtn").addEventListener("click", openEdit);
  editModal.addEventListener("click", (e) => { if (e.target.matches("[data-close]")) closeEdit(); });

  $("#editForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    try {
      const { user } = await API.updateMe({
        name: $("#epName").value.trim(), age: $("#epAge").value, gender: $("#epGender").value,
        profession: $("#epProfession").value.trim(), city: $("#epCity").value.trim(),
        community: $("#epCommunity").value.trim(), about: $("#epAbout").value.trim(),
        color: epColor, photo: epPhotoUrl, photos: epGallery,
      });
      currentUser = user;
      updateAuthUI();
      await Promise.all([loadProfiles(), loadFamily(), loadConnections(), loadMatches()]);
      closeEdit();
      toast(t("Profile updated ", "ፕሮፋይል ተዘምኗል ") + "&#10024;");
    } catch (err) { errToast(err); }
  });

  $("#deleteProfileBtn").addEventListener("click", async () => {
    if (!confirm("Delete your profile permanently? This removes your account, family, connections and messages. This cannot be undone.")) return;
    try {
      await API.deleteMe();
      API.logout(); Socket.disconnect(); currentUser = null;
      closeEdit(); updateAuthUI(); await loadProfiles(); closeChat();
      toast("Your profile has been deleted.");
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (err) { errToast(err); }
  });

  /* Demo reset is admin-only, from the Admin dashboard (see loadAdmin). */

  /* =======================================================
     SURPRISE ME (unique feature)
     ======================================================= */
  $("#surpriseBtn").addEventListener("click", async () => {
    try {
      const { profiles } = await API.profiles({});
      if (!profiles.length) return toast(t("No profiles to surprise you with yet.", "እስካሁን የሚያስገርም ፕሮፋይል የለም።"));
      const pick = profiles[Math.floor(Math.random() * profiles.length)];
      toast("&#10024; " + t("Surprise! Meet ", "አስገራሚ! ይተዋወቁ ") + pick.name.split(" ")[0]);
      openProfile(pick.id);
    } catch (err) { errToast(err); }
  });

  /* =======================================================
     PROFILE WIZARD (step-by-step registration)
     ======================================================= */
  const DRAFT_KEY = "fk_draft";
  let wizSteps = [], wizIdx = 0, wizMax = 0, wizBuilt = false;

  function draftSnapshot() {
    const d = {};
    FORM_SCHEMA.forEach((sec) => sec.fields.forEach((f) => {
      if (f.id === "password") return; // never persist passwords
      if (f.type === "checks") { const a = f.options.filter((o) => document.getElementById("d_" + f.id + "_" + o.value)?.checked).map((o) => o.value); if (a.length) d[f.id] = a; }
      else { const el = document.getElementById("d_" + f.id); if (el && el.value.trim() !== "") d[f.id] = el.value; }
    }));
    return d;
  }
  let draftTimer;
  function saveDraft() { clearTimeout(draftTimer); draftTimer = setTimeout(() => { try { localStorage.setItem(DRAFT_KEY, JSON.stringify(draftSnapshot())); } catch (e) {} }, 300); }
  function clearDraft() { try { localStorage.removeItem(DRAFT_KEY); } catch (e) {} }
  function restoreDraft() {
    let d; try { d = JSON.parse(localStorage.getItem(DRAFT_KEY) || "null"); } catch (e) {}
    if (!d || !Object.keys(d).length) return false;
    FORM_SCHEMA.forEach((sec) => sec.fields.forEach((f) => {
      const v = d[f.id]; if (v == null) return;
      if (f.type === "checks" && Array.isArray(v)) v.forEach((val) => { const c = document.getElementById("d_" + f.id + "_" + val); if (c) c.checked = true; });
      else { const el = document.getElementById("d_" + f.id); if (el) el.value = v; }
    }));
    return true;
  }

  function wizardBuild() {
    if (wizBuilt) return;
    wizBuilt = true;
    wizSteps = [...$("#detailForm").querySelectorAll(".fs"), $("#wizPhotoStep")];
    const dots = $("#wizDots");
    dots.innerHTML = wizSteps.map((s, i) => `<button type="button" class="wiz__dot" data-i="${i}" aria-label="Step ${i + 1}"></button>`).join("");
    $$(".wiz__dot", dots).forEach((d) => d.addEventListener("click", () => { if (+d.dataset.i <= wizMax) wizGo(+d.dataset.i); }));
    $("#detailForm").addEventListener("input", saveDraft);
    $("#wizNext").addEventListener("click", () => wizardNext());
    $("#wizBack").addEventListener("click", () => wizGo(wizIdx - 1));
    $("#wizClearDraft").addEventListener("click", (e) => { e.preventDefault(); clearDraft(); wizSteps.forEach((s) => s.querySelectorAll("input,select,textarea").forEach((el) => { if (el.type === "checkbox") el.checked = false; else el.value = ""; })); $("#wizDraftNote").hidden = true; wizGo(0); });
    if (restoreDraft()) $("#wizDraftNote").hidden = false;
    wizGo(0);
  }
  function wizGo(i) {
    i = Math.max(0, Math.min(wizSteps.length - 1, i));
    wizIdx = i; wizMax = Math.max(wizMax, i);
    wizSteps.forEach((s, n) => (s.hidden = n !== i));
    const total = wizSteps.length, cur = i + 1, pctv = Math.round((cur / total) * 100);
    $("#wizBar").style.width = pctv + "%";
    $("#wizPct").textContent = pctv + "%";
    const legend = wizSteps[i].querySelector("legend span") || wizSteps[i].querySelector("legend");
    $("#wizStepLabel").textContent = t("Step ", "ደረጃ ") + cur + t(" of ", " ከ ") + total + (legend ? " · " + legend.textContent : "");
    $$(".wiz__dot", $("#wizDots")).forEach((d, n) => { d.classList.toggle("done", n < i); d.classList.toggle("active", n === i); });
    $("#wizBack").disabled = i === 0;
    const last = i === total - 1;
    $("#wizNext").hidden = last; $("#wizSubmit").hidden = !last;
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
  function wizStepValid(i) {
    const req = [...wizSteps[i].querySelectorAll("[required]")];
    for (const el of req) {
      if (!el.value || !el.value.trim()) {
        el.focus(); el.classList.add("invalid"); setTimeout(() => el.classList.remove("invalid"), 1400);
        toast(t("Please fill this field to continue.", "ለመቀጠል ይህን መስክ ይሙሉ።"));
        return false;
      }
    }
    return true;
  }
  function wizardNext() { if (wizStepValid(wizIdx)) wizGo(wizIdx + 1); }
  function wizardOnLastStep() { return wizIdx === wizSteps.length - 1; }
  function wizardGoToFirstMissing(missingCores) {
    const map = {}; FORM_SCHEMA.forEach((sec, si) => sec.fields.forEach((f) => { if (f.core) map[f.core] = si; }));
    const idx = Math.min(...missingCores.map((c) => map[c] ?? 0));
    if (Number.isFinite(idx)) wizGo(idx);
  }
  function wizardEnter() { wizardBuild(); }
  // Show/hide fields that declare data-showif (e.g. the "Other religion" text
  // box only appears when Religion is set to Other).
  function wireConditionalFields(container) {
    container.querySelectorAll("[data-showif]").forEach((wrap) => {
      const ctrl = container.querySelector("#d_" + wrap.dataset.showif);
      if (!ctrl) return;
      const upd = () => { wrap.hidden = ctrl.value !== wrap.dataset.showifVal; };
      ctrl.addEventListener("change", upd); ctrl.addEventListener("input", upd);
      upd();
    });
  }

  /* =======================================================
     LANGUAGE (English / Amharic) — single-letter toggle
     ======================================================= */
  const langToggle = $("#langToggle");
  // Show the letter of the language you'll switch TO: አ (Amharic) while in English, E while in Amharic.
  function updateLangToggleLabel() { langToggle.textContent = Lang.current === "en" ? "አ" : "E"; }
  langToggle.addEventListener("click", () => Lang.toggle());
  Lang.onChange(() => {
    updateLangToggleLabel();
    loadProfiles();
    if (currentUser) loadMatches();
    if (currentUser && !$("#chatPanel").hidden) { setChatStatus(); if (!$("#chatList").hidden) loadConversations(); }
    if (!$("#profileModal").hidden && modalProfileId) openProfile(modalProfileId);
    if (wizBuilt) wizGo(wizIdx); // refresh step label text
  });

  /* =======================================================
     INIT
     ======================================================= */
  $("#year").textContent = new Date().getFullYear();
  renderDetailForm($("#detailForm"));
  wireConditionalFields($("#detailForm"));
  wizardBuild();
  Lang.apply();
  updateLangToggleLabel();
  /* =======================================================
     Celebration heart shower (pink & red) + penguin mascot
     ======================================================= */
  function rainHearts() {
    const layer = document.createElement("div");
    layer.className = "heart-rain";
    const colors = ["#e0447c", "#ff2d55", "#ff6f91", "#d6336c", "#ff4d6d", "#c9184a", "#ff85a1", "#e01e37"];
    for (let i = 0; i < 48; i++) {
      const h = document.createElement("span");
      h.className = "hr-heart";
      h.textContent = "♥"; // ♥ — takes a CSS colour, so every heart can differ
      h.style.left = (Math.random() * 100).toFixed(1) + "%";
      h.style.color = colors[Math.floor(Math.random() * colors.length)];
      h.style.fontSize = (0.9 + Math.random() * 1.9).toFixed(2) + "rem";
      h.style.animationDelay = (Math.random() * 0.6).toFixed(2) + "s";
      h.style.animationDuration = (2.2 + Math.random() * 1.8).toFixed(2) + "s";
      layer.appendChild(h);
    }
    document.body.appendChild(layer);
    setTimeout(() => layer.remove(), 4300);
  }

  function initMascot() {
    const m = $("#mascot");
    if (!m || m.dataset.init) return;
    m.dataset.init = "1";
    let x = window.innerWidth * 0.18, timer = null;
    function wander() {
      const w = window.innerWidth;
      const target = 20 + Math.random() * Math.max(60, w - 110);
      m.style.setProperty("--face", target >= x ? "1" : "-1");
      const dur = Math.max(1.6, Math.abs(target - x) / 130);
      m.classList.add("mascot--walk");
      m.style.transition = `left ${dur}s ease-in-out`;
      m.style.left = target + "px";
      x = target;
      clearTimeout(timer);
      timer = setTimeout(() => { m.classList.remove("mascot--walk"); timer = setTimeout(wander, 700 + Math.random() * 1600); }, dur * 1000);
    }
    m.addEventListener("click", () => {
      rainHearts();
      m.classList.remove("mascot--pop"); void m.offsetWidth; m.classList.add("mascot--pop");
    });
    m.style.left = x + "px";
    setTimeout(wander, 800);
  }

  (async function init() {
    await loadProfiles();
    if (API.token) {
      try { const { user } = await API.me(); await onAuthed(user); await refreshShortlistCount(); }
      catch (e) { API.logout(); }
    }
    updateAuthUI();
    showView(location.hash.slice(1) || "home", { replace: true, instant: true });
    handlePayPalReturn();   // complete a PayPal redirect if we just came back from one
    initMascot();
    watchReveals();
  })();
})();
