/* =========================================================
   Family — Smart matching engine (100% free, on-server)
   Analyses how well two members match and suggests chat
   openers. Runs entirely on your own server: no external AI
   API, no API keys, no per-request cost, works offline.
   ========================================================= */

// Tokenise into meaningful words (English + Amharic), dropping short/common ones.
const STOP = new Set("the and for with that have this from your you who love looking loves enjoy enjoys someone partner kind warm find want family home life good great about into over more most very just".split(" "));
const tok = (s) => String(s || "").toLowerCase().split(/[^a-zሀ-፿0-9]+/).filter((w) => w.length > 3 && !STOP.has(w));
const clamp = (n) => Math.max(0, Math.min(100, Math.round(Number(n) || 0)));
const first = (u) => (u.name || "there").split(" ")[0];
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];

// The engine needs no configuration and never calls out, so it is always "on".
const aiConfigured = () => false;

/* ---------- Compatibility analysis ---------- */
function analyzeCompatibility(me, target) {
  const shared = [], considerations = [];
  let score = 52;
  const meText = (me.about || "") + " " + ((me.details && me.details.values) || "");
  const meWords = new Set(tok(meText));

  if (me.city && target.city && me.city.toLowerCase() === target.city.toLowerCase()) {
    score += 12; shared.push(`You both live in ${target.city}`);
  } else if (me.country && target.country && me.country === target.country) {
    score += 6; shared.push(`You're both in ${target.country}`);
  } else if (me.country && target.country) {
    considerations.push(`You're in ${me.country} and they're in ${target.country} — worth discussing where you'd settle.`);
  }

  if (me.community && target.community) {
    const a = new Set(tok(me.community));
    if (tok(target.community).some((w) => a.has(w))) { score += 9; shared.push(`Shared community background: ${target.community}`); }
    else considerations.push("You come from different community backgrounds — a good thing to talk through together.");
  }

  const overlap = [...new Set(tok(target.about))].filter((w) => meWords.has(w)).slice(0, 4);
  if (overlap.length) { score += Math.min(16, overlap.length * 5); shared.push("Common interests: " + overlap.join(", ")); }

  if (me.profession && target.profession) {
    const a = new Set(tok(me.profession));
    if (tok(target.profession).some((w) => a.has(w))) { score += 6; shared.push("Similar professional world"); }
  }

  const gap = Math.abs((me.age || 0) - (target.age || 0));
  if (gap <= 3) { score += 6; shared.push("You're close in age"); }
  else if (gap >= 10) considerations.push(`There's about a ${gap}-year age gap to keep in mind.`);

  if (target.verified) { score += 4; shared.push("Their profile is verified"); }
  if (!shared.length) shared.push("You're both here for a sincere, family-minded partner");

  const headline = score >= 80 ? "A really promising match — lots to build on."
    : score >= 65 ? `You share ${shared.length} strong point${shared.length === 1 ? "" : "s"} in common.`
    : "There's a foundation here worth exploring.";

  return {
    score: clamp(score), headline, shared,
    considerations: considerations.slice(0, 3),
    icebreaker: buildIcebreakers(me, target)[0],
    source: "local",
  };
}

/* ---------- Chat icebreakers ---------- */
function buildIcebreakers(me, target) {
  const name = first(target);
  const out = [];
  if (target.profession) out.push(pick([
    `Hi ${name}! I saw you're a ${String(target.profession).toLowerCase()} — what drew you to that path?`,
    `Hello ${name} 🙂 Being a ${String(target.profession).toLowerCase()} sounds interesting — what do you enjoy most about it?`,
  ]));
  const words = tok(target.about);
  if (words.length) out.push(pick([
    `Hi ${name}! Your profile mentioned ${words.slice(0, 2).join(" and ")} — I'd love to hear more about that.`,
    `Hello ${name}! We seem to share an interest in ${words[0]} — how did you get into it?`,
  ]));
  if (target.city) out.push(`Hi ${name} 🙂 How do you like life in ${target.city}? Any favourite spots there?`);
  out.push(pick([
    `Hi ${name}! What does a perfect weekend look like for you?`,
    `Hello ${name}! What's something that always makes you smile?`,
    `Hi ${name}! What matters most to you when you picture family life?`,
  ]));
  return [...new Set(out)].filter(Boolean);
}

function suggestIcebreakers(me, target) {
  return { suggestions: buildIcebreakers(me, target).slice(0, 3), source: "local" };
}

module.exports = { aiConfigured, analyzeCompatibility, suggestIcebreakers };
