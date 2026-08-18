import Avatar from "./Avatar.jsx";
import { useLang } from "../lib/i18n.jsx";

const RELATION_TIERS = [
  ["Grandfather", "Grandmother"],
  ["Father", "Mother", "Uncle", "Aunt"],
  ["__self__", "Spouse", "Brother", "Sister"],
  ["Cousin", "Other"],
];

function TNode({ entity, label, isSelf }) {
  return (
    <div className={"tnode" + (isSelf ? " tnode--self" : "")}>
      <Avatar entity={entity} className="tnode__av" />
      <div className="tnode__name">{entity.name}</div>
      <div className="tnode__rel">{label}</div>
    </div>
  );
}

// Shared family-tree diagram (port of renderFamilyTree).
export default function FamilyTree({ members, selfName, selfEntity }) {
  const { t } = useLang();
  if (!members || !members.length) return null;

  const byRel = {};
  members.forEach((m) => { (byRel[m.relation] = byRel[m.relation] || []).push(m); });
  const used = new Set();

  const rows = [];
  RELATION_TIERS.forEach((tier, ti) => {
    const nodes = [];
    tier.forEach((rel) => {
      if (rel === "__self__") {
        nodes.push(<TNode key="self" entity={selfEntity || { name: selfName, color: 0 }} label={t("You", "እርስዎ")} isSelf />);
      } else if (byRel[rel]) {
        byRel[rel].forEach((m, i) => nodes.push(<TNode key={rel + i} entity={m} label={m.relation} />));
        used.add(rel);
      }
    });
    if (nodes.length) rows.push(<div className="ttier" key={ti}>{nodes}</div>);
  });
  // Leftover custom relations.
  const leftover = Object.entries(byRel).filter(([rel]) => !used.has(rel)).flatMap(([, arr]) => arr);
  if (leftover.length) rows.push(<div className="ttier" key="leftover">{leftover.map((m, i) => <TNode key={"lo" + i} entity={m} label={m.relation} />)}</div>);

  return <div className="ttree">{rows}</div>;
}
