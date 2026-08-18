/* =========================================================
   Family — Bilingual (English / Amharic) engine
   Static text carries data-en / data-am (and -ph for
   placeholders, -html for markup). JS strings use t(en, am).
   ========================================================= */
const Lang = (() => {
  const KEY = "fk_lang";
  let current = localStorage.getItem(KEY) || "en";
  const listeners = [];

  function apply(root = document) {
    const l = current;
    root.querySelectorAll("[data-en]").forEach((el) => {
      const v = el.getAttribute("data-" + l);
      if (v != null) el.textContent = v;
    });
    root.querySelectorAll("[data-en-html]").forEach((el) => {
      const v = el.getAttribute("data-" + l + "-html");
      if (v != null) el.innerHTML = v;
    });
    root.querySelectorAll("[data-en-ph]").forEach((el) => {
      const v = el.getAttribute("data-" + l + "-ph");
      if (v != null) el.setAttribute("placeholder", v);
    });
    document.documentElement.lang = l;
    document.documentElement.classList.toggle("lang-am", l === "am");
  }

  function set(l) {
    current = l === "am" ? "am" : "en";
    localStorage.setItem(KEY, current);
    apply();
    listeners.forEach((fn) => { try { fn(current); } catch (e) {} });
  }

  return {
    get current() { return current; },
    apply, set,
    toggle() { set(current === "en" ? "am" : "en"); },
    onChange(fn) { listeners.push(fn); },
  };
})();

/* Pick the right string for the current language. */
function t(en, am) { return Lang.current === "am" ? am : en; }
