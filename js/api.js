/* =========================================================
   Family — API client
   Thin fetch wrapper + WebSocket manager.
   ========================================================= */
const API = (() => {
  const TOKEN_KEY = "fk_token";
  let token = localStorage.getItem(TOKEN_KEY) || null;

  function setToken(t) {
    token = t;
    if (t) localStorage.setItem(TOKEN_KEY, t);
    else localStorage.removeItem(TOKEN_KEY);
  }

  async function req(method, url, body, isForm) {
    const headers = {};
    if (token) headers.Authorization = "Bearer " + token;
    let payload;
    if (isForm) payload = body;
    else if (body !== undefined) { headers["Content-Type"] = "application/json"; payload = JSON.stringify(body); }
    const res = await fetch(url, { method, headers, body: payload });
    let data = null;
    try { data = await res.json(); } catch (e) { /* no body */ }
    if (!res.ok) throw new Error((data && data.error) || ("Request failed (" + res.status + ")"));
    return data;
  }

  const qs = (params) => {
    const p = new URLSearchParams();
    Object.entries(params || {}).forEach(([k, v]) => { if (v !== "" && v != null) p.set(k, v); });
    const s = p.toString();
    return s ? "?" + s : "";
  };

  return {
    get token() { return token; },
    isAuthed() { return !!token; },
    setToken,
    logout() { setToken(null); },

    // auth
    register: (b) => req("POST", "/api/auth/register", b),
    login: (b) => req("POST", "/api/auth/login", b),
    verifyEmail: (email, code) => req("POST", "/api/auth/verify-email", { email, code }),
    resendCode: (email) => req("POST", "/api/auth/resend-code", { email }),
    me: () => req("GET", "/api/auth/me"),
    updateMe: (b) => req("PATCH", "/api/auth/me", b),
    deleteMe: () => req("DELETE", "/api/auth/me"),

    // uploads
    async upload(file) {
      const fd = new FormData();
      fd.append("photo", file);
      return req("POST", "/api/upload", fd, true);
    },

    // profiles / search
    profiles: (params) => req("GET", "/api/profiles" + qs(params)),
    profile: (id) => req("GET", "/api/profiles/" + id),

    // matches / preferences
    matches: () => req("GET", "/api/matches"),
    matchOfTheDay: () => req("GET", "/api/match-of-the-day"),
    // mediated matchmaker flow
    choose: (otherId) => req("POST", "/api/choose/" + otherId),
    cancelChoice: (otherId) => req("POST", "/api/choose/" + otherId + "/cancel"),
    myChoice: () => req("GET", "/api/my-choice"),
    matchmakerCouples: () => req("GET", "/api/matchmaker/couples"),
    createAppointment: (b) => req("POST", "/api/appointments", b),
    appointments: () => req("GET", "/api/appointments"),
    // guided course
    course: () => req("GET", "/api/course"),
    buyCourse: () => req("POST", "/api/course/buy"),
    setCourseLink: (id, zoomLink) => req("POST", "/api/course/" + id + "/link", { zoomLink }),
    autoCourseSchedule: (id) => req("POST", "/api/course/" + id + "/schedule", { auto: true }),
    setCourseSchedule: (id, sessions) => req("POST", "/api/course/" + id + "/schedule", { sessions }),
    addCourseMaterial: (id, b) => req("POST", "/api/course/" + id + "/materials", b),
    removeCourseMaterial: (id, mid) => req("DELETE", "/api/course/" + id + "/materials/" + mid),
    getPreferences: () => req("GET", "/api/preferences"),
    savePreferences: (b) => req("PUT", "/api/preferences", b),

    // shortlist / interest
    shortlist: () => req("GET", "/api/shortlist"),
    toggleShortlist: (id) => req("POST", "/api/shortlist/" + id),
    sendInterest: (id) => req("POST", "/api/interest/" + id),
    acceptInterest: (fromId) => req("POST", "/api/interest/" + fromId + "/accept"),
    declineInterest: (fromId) => req("POST", "/api/interest/" + fromId + "/decline"),
    interestsReceived: () => req("GET", "/api/interests/received"),
    interestsSent: () => req("GET", "/api/interests/sent"),
    requests: () => req("GET", "/api/requests"),

    // notifications
    notifications: () => req("GET", "/api/notifications"),
    markNotificationsRead: () => req("POST", "/api/notifications/read"),

    // premium / billing / stats
    upgrade: (plan) => req("POST", "/api/billing/upgrade", { plan }),
    cancelPremium: () => req("POST", "/api/billing/cancel"),
    // membership tiers (free / plus / pro)
    subscription: () => req("GET", "/api/subscription"),
    subscribe: (tier) => req("POST", "/api/subscription/subscribe", { tier }),
    cancelSubscription: () => req("POST", "/api/subscription/cancel"),
    // matchmaker smart scheduling
    setAvailability: (b) => req("POST", "/api/matchmaker/availability", b),
    autoSchedule: () => req("POST", "/api/matchmaker/auto-schedule"),
    // admin
    adminOverview: () => req("GET", "/api/admin/overview"),
    adminMatchmakers: () => req("GET", "/api/admin/matchmakers"),
    adminAddMatchmaker: (b) => req("POST", "/api/admin/matchmakers", b),
    adminRemoveMatchmaker: (id) => req("DELETE", "/api/admin/matchmakers/" + id),
    adminMembers: (q) => req("GET", "/api/admin/members" + (q ? "?q=" + encodeURIComponent(q) : "")),
    adminBoost: (id, days) => req("POST", "/api/admin/boost/" + id, days ? { days } : {}),
    adminUnboost: (id) => req("POST", "/api/admin/unboost/" + id),
    adminCouples: () => req("GET", "/api/admin/couples"),
    adminAssignMatchmaker: (choiceId, matchmakerId) => req("POST", "/api/admin/couples/" + choiceId + "/assign", { matchmakerId }),
    billingConfig: () => req("GET", "/api/billing/config"),
    paypalStatus: () => req("GET", "/api/billing/paypal-status"),
    paypalCapture: (orderID) => req("POST", "/api/billing/paypal/capture", { orderID }),
    // unified PayPal checkout for tiers (plus/pro) + guided course
    payCreateOrder: (item) => req("POST", "/api/pay/create-order", { item }),
    payCapture: (orderID, item) => req("POST", "/api/pay/capture", { orderID, item }),
    verify: (idPhoto) => req("POST", "/api/verify", { idPhoto }),
    locations: () => req("GET", "/api/stats/locations"),

    // premium features: Spotlight (boost) + profile visitors
    boost: () => req("POST", "/api/boost"),
    profileVisitors: () => req("GET", "/api/profile-visitors"),

    // AI compatibility insight + chat icebreakers
    aiCompatibility: (id) => req("POST", "/api/ai/compatibility/" + id),
    aiIcebreakers: (id) => req("POST", "/api/ai/icebreakers/" + id),

    // presence
    presence: () => req("GET", "/api/presence"),

    // family
    family: () => req("GET", "/api/family"),
    addFamily: (b) => req("POST", "/api/family", b),
    deleteFamily: (id) => req("DELETE", "/api/family/" + id),

    // family connections (user-to-user requests)
    connections: () => req("GET", "/api/connections"),
    requestConnection: (userId) => req("POST", "/api/connections/request/" + userId),
    acceptConnection: (userId) => req("POST", "/api/connections/accept/" + userId),
    declineConnection: (userId) => req("POST", "/api/connections/decline/" + userId),
    connectionFamily: (userId) => req("GET", "/api/connections/" + userId + "/family"),

    // messaging
    conversations: () => req("GET", "/api/conversations"),
    thread: (userId) => req("GET", "/api/messages/" + userId),
    sendMessage: (userId, body, poll) => req("POST", "/api/messages/" + userId, poll ? { body, poll } : { body }),
    answerPoll: (messageId, choice) => req("POST", "/api/polls/" + messageId + "/answer", { choice }),
    unreadCount: () => req("GET", "/api/unread-count"),

    reset: () => req("POST", "/api/reset"),
  };
})();

/* ---------- WebSocket manager ---------- */
const Socket = (() => {
  let ws = null, handlers = {}, reconnectTimer = null, shouldRun = false;
  let fails = 0, gaveUp = false; // stop retrying on hosts without WebSocket (e.g. serverless)

  function connect() {
    if (!API.token || gaveUp) return;
    shouldRun = true;
    const proto = location.protocol === "https:" ? "wss" : "ws";
    let opened = false;
    try { ws = new WebSocket(proto + "://" + location.host + "/ws"); }
    catch (e) { gaveUp = true; return; }
    ws.addEventListener("open", () => { opened = true; fails = 0; ws.send(JSON.stringify({ type: "auth", token: API.token })); });
    ws.addEventListener("message", (ev) => {
      let msg; try { msg = JSON.parse(ev.data); } catch (e) { return; }
      (handlers[msg.type] || []).forEach((fn) => fn(msg));
    });
    ws.addEventListener("close", () => {
      ws = null;
      if (!opened) fails++;
      // After a few failed handshakes assume the host has no WebSocket and stop.
      if (fails >= 3) { gaveUp = true; return; }
      if (shouldRun) { clearTimeout(reconnectTimer); reconnectTimer = setTimeout(connect, 2500); }
    });
    ws.addEventListener("error", () => { try { ws.close(); } catch (e) {} });
  }

  return {
    connect,
    disconnect() { shouldRun = false; clearTimeout(reconnectTimer); if (ws) { try { ws.close(); } catch (e) {} } ws = null; },
    send(obj) { if (ws && ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(obj)); },
    on(type, fn) { (handlers[type] = handlers[type] || []).push(fn); },
  };
})();
