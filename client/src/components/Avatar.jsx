import { color, initials } from "../lib/ui.js";

// Photo if present, otherwise coloured initials — mirrors avatarHTML().
export default function Avatar({ entity = {}, className = "" }) {
  const cls = "avatar " + className;
  if (entity.photo) {
    return (
      <div
        className={cls}
        style={{ backgroundImage: `url('${entity.photo}')`, backgroundSize: "cover", backgroundPosition: "center" }}
      />
    );
  }
  return <div className={cls} style={{ background: color(entity.color) }}>{initials(entity.name)}</div>;
}

export function BrandLogo({ className = "brand__logo" }) {
  return (
    <span className={"brand__mark " + className} aria-hidden="true">
      <svg viewBox="0 0 120 130" fill="none" stroke="currentColor" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round">
        <path d="M62 22 V44" />
        <path d="M45 96 V50 C45 45 47 43 53 43 C65 43 73 44 75 52 C77 60 75 70 75 78" />
        <path d="M31 67 H57" />
        <path d="M75 78 C75 71 83 69 88 74 C93 79 94 89 88 95 C82 101 73 98 71 90 C69 83 71 81 75 78 Z" />
      </svg>
    </span>
  );
}
