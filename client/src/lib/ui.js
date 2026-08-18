/* Shared constants & formatting utilities (port of js/data.js). */
export const AVATAR_COLORS = [
  "linear-gradient(135deg,#e0447c,#6d2a6b)",
  "linear-gradient(135deg,#e8a33d,#e0447c)",
  "linear-gradient(135deg,#5b8def,#6d2a6b)",
  "linear-gradient(135deg,#1a9d5a,#5b8def)",
  "linear-gradient(135deg,#8e44ad,#e0447c)",
  "linear-gradient(135deg,#ff7e5f,#e8a33d)",
  "linear-gradient(135deg,#00b4d8,#0077b6)",
  "linear-gradient(135deg,#f15bb5,#9b5de5)",
];

export const color = (i) =>
  AVATAR_COLORS[((+i || 0) % AVATAR_COLORS.length + AVATAR_COLORS.length) % AVATAR_COLORS.length];

export const initials = (name) =>
  String(name || "").trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join("").toUpperCase() || "?";

export const timeAgo = (iso) => {
  const s = Math.max(1, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (s < 60) return "just now";
  const m = Math.floor(s / 60); if (m < 60) return m + "m ago";
  const h = Math.floor(m / 60); if (h < 24) return h + "h ago";
  const d = Math.floor(h / 24); if (d < 7) return d + "d ago";
  return new Date(iso).toLocaleDateString();
};

export const fmtTime = (iso) =>
  new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

// Confetti-ish heart shower used across celebratory moments.
export function rainHearts() {
  const layer = document.createElement("div");
  layer.className = "heart-rain";
  const colors = ["#e0447c", "#ff2d55", "#ff6f91", "#d6336c", "#ff4d6d", "#c9184a", "#ff85a1", "#e01e37"];
  for (let i = 0; i < 48; i++) {
    const h = document.createElement("span");
    h.className = "hr-heart"; h.textContent = "♥";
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
