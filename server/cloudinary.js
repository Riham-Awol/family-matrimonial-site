/* =========================================================
   Optional durable image uploads via Cloudinary (free tier).
   Enabled when CLOUDINARY_URL (or CLOUDINARY_CLOUD_NAME/API_KEY/API_SECRET)
   is set. Uses a signed upload over HTTPS — no extra npm dependency.
   Falls back to local-disk uploads when not configured.
   ========================================================= */
const crypto = require("crypto");

function parseConfig() {
  // CLOUDINARY_URL = cloudinary://<api_key>:<api_secret>@<cloud_name>
  const url = process.env.CLOUDINARY_URL || "";
  let cloudName = process.env.CLOUDINARY_CLOUD_NAME || "";
  let apiKey = process.env.CLOUDINARY_API_KEY || "";
  let apiSecret = process.env.CLOUDINARY_API_SECRET || "";
  if (url) {
    const m = url.match(/^cloudinary:\/\/([^:]+):([^@]+)@(.+)$/);
    if (m) { apiKey = apiKey || m[1]; apiSecret = apiSecret || m[2]; cloudName = cloudName || m[3]; }
  }
  return { cloudName, apiKey, apiSecret };
}

const cfg = parseConfig();
const enabled = !!(cfg.cloudName && cfg.apiKey && cfg.apiSecret);
const FOLDER = process.env.CLOUDINARY_FOLDER || "family";

// Sign the (alphabetically sorted) params and upload the buffer.
async function uploadBuffer(buffer, filename) {
  if (!enabled) throw new Error("Cloudinary not configured");
  if (typeof fetch !== "function") throw new Error("global fetch unavailable (need Node 18+)");
  const timestamp = Math.floor(Date.now() / 1000);
  const toSign = { folder: FOLDER, timestamp };
  const signature = crypto.createHash("sha1")
    .update(Object.keys(toSign).sort().map((k) => `${k}=${toSign[k]}`).join("&") + cfg.apiSecret)
    .digest("hex");

  const form = new FormData();
  form.append("file", new Blob([buffer]), filename || "upload");
  form.append("api_key", cfg.apiKey);
  form.append("timestamp", String(timestamp));
  form.append("folder", FOLDER);
  form.append("signature", signature);

  const res = await fetch(`https://api.cloudinary.com/v1_1/${cfg.cloudName}/image/upload`, { method: "POST", body: form });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.secure_url) {
    throw new Error((data && data.error && data.error.message) || `Cloudinary upload failed (${res.status})`);
  }
  return data.secure_url;
}

module.exports = { enabled, uploadBuffer, cloudName: cfg.cloudName };
