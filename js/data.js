/* =========================================================
   Family — Shared constants & utilities
   (Data now lives on the backend; see js/api.js)
   ========================================================= */

const AVATAR_COLORS = [
  "linear-gradient(135deg,#e0447c,#6d2a6b)",
  "linear-gradient(135deg,#e8a33d,#e0447c)",
  "linear-gradient(135deg,#5b8def,#6d2a6b)",
  "linear-gradient(135deg,#1a9d5a,#5b8def)",
  "linear-gradient(135deg,#8e44ad,#e0447c)",
  "linear-gradient(135deg,#ff7e5f,#e8a33d)",
  "linear-gradient(135deg,#00b4d8,#0077b6)",
  "linear-gradient(135deg,#f15bb5,#9b5de5)",
];

const color = (i) => AVATAR_COLORS[((+i || 0) % AVATAR_COLORS.length + AVATAR_COLORS.length) % AVATAR_COLORS.length];

const initials = (name) =>
  String(name || "").trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join("").toUpperCase() || "?";

const esc = (s) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

/* Render an avatar: a photo if present, otherwise coloured initials.
   The shared `avatar` class flex-centres the initial inside the circle. */
function avatarHTML(entity, cls) {
  const bg = color(entity.color);
  if (entity.photo) {
    return `<div class="avatar ${cls}" style="background-image:url('${esc(entity.photo)}');background-size:cover;background-position:center"></div>`;
  }
  return `<div class="avatar ${cls}" style="background:${bg}">${esc(initials(entity.name))}</div>`;
}

const timeAgo = (iso) => {
  const s = Math.floor((Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return "just now";
  const m = Math.floor(s / 60); if (m < 60) return m + "m ago";
  const h = Math.floor(m / 60); if (h < 24) return h + "h ago";
  const d = Math.floor(h / 24); if (d < 7) return d + "d ago";
  return new Date(iso).toLocaleDateString();
};

const fmtTime = (iso) => new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
