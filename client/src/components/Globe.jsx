import { useEffect, useRef, useState } from "react";
import { useLang } from "../lib/i18n.jsx";
import { COUNTRY_COORDS, CONTINENT_OUTLINES, latLngToGlobe } from "../lib/countries.js";
import API from "../lib/api.js";

// Interactive spinning globe with member pins (port of loadGlobe).
export default function Globe() {
  const { t } = useLang();
  const elRef = useRef(null);
  const [stats, setStats] = useState({ totalMembers: 0, countries: 0 });

  useEffect(() => {
    const el = elRef.current;
    if (!el) return;
    let raf = null, cancelled = false;
    const R = 150, size = 320, cx = size / 2, cy = size / 2;

    const graticule = [];
    for (let lat = -60; lat <= 60; lat += 30) { const line = []; for (let lng = -180; lng <= 180; lng += 12) line.push([lat, lng]); graticule.push(line); }
    for (let lng = -150; lng <= 180; lng += 30) { const line = []; for (let lat = -80; lat <= 80; lat += 10) line.push([lat, lng]); graticule.push(line); }

    (async () => {
      let data = { locations: [], totalMembers: 0, countries: 0 };
      try { data = await API.locations(); } catch (e) {}
      if (cancelled) return;
      setStats({ totalMembers: data.totalMembers || 0, countries: data.countries || 0 });

      el.innerHTML = `
        <svg viewBox="0 0 ${size} ${size}" width="100%" height="100%">
          <defs>
            <radialGradient id="gsea" cx="38%" cy="34%" r="75%">
              <stop offset="0%" stop-color="#5eb0ff"/><stop offset="55%" stop-color="#2b7de0"/><stop offset="100%" stop-color="#0b3f8f"/>
            </radialGradient>
          </defs>
          <circle cx="${cx}" cy="${cy}" r="${R}" fill="url(#gsea)"/>
          <g id="gGrat" stroke="rgba(255,255,255,0.18)" stroke-width="1" fill="none"></g>
          <g id="gLand" fill="rgba(255,255,255,0.16)" stroke="rgba(255,255,255,0.85)" stroke-width="1.1" stroke-linejoin="round"></g>
          <circle cx="${cx}" cy="${cy}" r="${R}" fill="none" stroke="rgba(255,255,255,0.45)" stroke-width="1.5"/>
        </svg>
        <div class="globe-pins" id="gPins"></div>`;
      const landG = el.querySelector("#gLand"), gratG = el.querySelector("#gGrat"), pinsWrap = el.querySelector("#gPins");

      const pins = (data.locations || []).map((loc) => {
        const co = COUNTRY_COORDS[loc.country];
        if (!co) return null;
        const div = document.createElement("div");
        div.className = "gpin";
        div.innerHTML = `<span class="gpin__dot"></span><span class="gpin__label">${loc.country} · ${loc.count}</span>`;
        pinsWrap.appendChild(div);
        return { el: div, lat: co[0], lng: co[1] };
      }).filter(Boolean);

      function segments(ring, rot, tilt, close) {
        const out = []; let cur = [];
        const push = () => { if (cur.length > 1) out.push(cur.join(" ")); cur = []; };
        ring.forEach(([la, ln]) => {
          const g = latLngToGlobe(la, ln, R, rot, tilt);
          if (g.front) cur.push((cx + g.x).toFixed(1) + "," + (cy - g.y).toFixed(1));
          else push();
        });
        if (close && out.length === 0 && cur.length > 2) cur.push(cur[0]);
        push();
        return out;
      }

      let rot = 20, tilt = -10, autov = 0.16;
      let dragging = false, hovering = false, lastX = 0, lastY = 0, hideTimer = null;
      const setActive = (on) => el.classList.toggle("globe--active", on);
      el.style.touchAction = "none";

      const onDown = (e) => { dragging = true; lastX = e.clientX; lastY = e.clientY; setActive(true); clearTimeout(hideTimer); el.classList.add("globe--drag"); try { el.setPointerCapture(e.pointerId); } catch (_) {} };
      const onMove = (e) => { if (!dragging) return; const dx = e.clientX - lastX, dy = e.clientY - lastY; lastX = e.clientX; lastY = e.clientY; rot += dx * 0.45; tilt = Math.max(-70, Math.min(70, tilt + dy * 0.35)); };
      const endDrag = () => { if (!dragging) return; dragging = false; el.classList.remove("globe--drag"); clearTimeout(hideTimer); hideTimer = setTimeout(() => { if (!hovering && !dragging) setActive(false); }, 1800); };
      const onEnter = (e) => { if (e.pointerType === "mouse") { hovering = true; setActive(true); clearTimeout(hideTimer); } };
      const onLeave = (e) => { if (e.pointerType === "mouse") { hovering = false; if (!dragging) setActive(false); } };
      el.addEventListener("pointerdown", onDown);
      el.addEventListener("pointermove", onMove);
      el.addEventListener("pointerup", endDrag);
      el.addEventListener("pointercancel", endDrag);
      el.addEventListener("pointerenter", onEnter);
      el.addEventListener("pointerleave", onLeave);

      function frame() {
        if (cancelled) return;
        if (!dragging) rot += autov;
        let landHTML = "";
        CONTINENT_OUTLINES.forEach((ring) => segments(ring, rot, tilt, true).forEach((pts) => { landHTML += `<polyline points="${pts}"/>`; }));
        landG.innerHTML = landHTML;
        let gHTML = "";
        graticule.forEach((line) => segments(line, rot, tilt, false).forEach((pts) => { gHTML += `<polyline points="${pts}"/>`; }));
        gratG.innerHTML = gHTML;
        pins.forEach((p) => {
          const g = latLngToGlobe(p.lat, p.lng, R, rot, tilt);
          p.el.style.transform = `translate(${(cx + g.x).toFixed(1)}px, ${(cy - g.y).toFixed(1)}px)`;
          p.el.style.opacity = g.front ? String(0.55 + 0.45 * (g.z / R)) : "0";
          p.el.style.zIndex = g.front ? "2" : "0";
          p.el.classList.toggle("gpin--front", g.front);
        });
        raf = requestAnimationFrame(frame);
      }
      frame();

      el._cleanup = () => {
        el.removeEventListener("pointerdown", onDown); el.removeEventListener("pointermove", onMove);
        el.removeEventListener("pointerup", endDrag); el.removeEventListener("pointercancel", endDrag);
        el.removeEventListener("pointerenter", onEnter); el.removeEventListener("pointerleave", onLeave);
      };
    })();

    return () => { cancelled = true; if (raf) cancelAnimationFrame(raf); if (el._cleanup) el._cleanup(); };
  }, []);

  return (
    <div className="globe-wrap">
      <div className="globe" id="globe" ref={elRef} />
      <div className="globe-stats" id="globeStats">
        <div className="gstat"><b>{(stats.totalMembers || 0).toLocaleString()}+</b><span>{t("Members", "አባላት")}</span></div>
        <div className="gstat"><b>{stats.countries || 0}</b><span>{t("Countries", "ሀገራት")}</span></div>
      </div>
      <span className="globe-hint">{t("Drag to spin · touch to see places", "ለማዞር ይጎትቱ · ቦታዎችን ለማየት ይንኩ")}</span>
    </div>
  );
}
