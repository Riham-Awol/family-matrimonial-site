/* =========================================================
   Family Compatibility — the platform's signature score.
   Compares the viewer and a candidate across 7 key dimensions:
     1. Family Values (Values, Closeness, Support, Expectations)
     2. Faith (Religion, Tradition, Practice, Raising Children)
     3. Culture (Ethnicity, Cultural Lifestyle, Languages)
     4. Education (Highest Education, Family Learning, Ambition)
     5. Marriage Goals (Timeline, Children, Parenting, Roles)
     6. Lifestyle (Family Lifestyle, Financial Style, Relocation)
     7. Life Stage (Readiness, Career Stage, Financial Stage)
   ========================================================= */

const SCALES = [
  ["low", "moderate", "high", "veryhigh"],
  ["cultural", "moderate", "practicing", "very"],
  ["traditional", "balanced", "modern"],
  ["elementary", "highschool", "preparatory", "diploma", "bachelor", "master", "doctorate"],
  ["exploring", "1to2", "1year", "now"],
  ["building", "stable", "established", "wellestablished"],
  ["building", "established", "senior", "entrepreneur", "retired"],
  ["limited", "moderate", "significant"],
  ["modest", "middle", "comfortable", "affluent"],
  ["independent", "moderate", "close", "veryclose"],
  ["fully", "mostly", "somewhat", "highly"],
  ["required", "strong", "preferred", "flexible"],
  ["required", "important", "preferred", "notrequired"],
  ["yes", "discussion", "no"],
  ["expected", "sometimes", "choice", "none"],
];

function similar(a, b) {
  if (a == null || b == null || a === "" || b === "") return null;
  if (a === b) return 1;
  for (const s of SCALES) {
    const ia = s.indexOf(a), ib = s.indexOf(b);
    if (ia >= 0 && ib >= 0) return Math.max(0, 1 - Math.abs(ia - ib) / (s.length - 1));
  }
  return String(a).toLowerCase().trim() === String(b).toLowerCase().trim() ? 1 : 0.2;
}

function dimScore(mine, theirs, keys) {
  const vals = keys.map((k) => similar(mine[k], theirs[k])).filter((v) => v !== null);
  if (!vals.length) return null;
  return Math.round((vals.reduce((s, v) => s + v, 0) / vals.length) * 100);
}

const DIMENSIONS = [
  { key: "family", en: "Family Values", am: "የቤተሰብ እሴቶች", weight: 24,
    keys: ["familyReligion", "familyPractice", "familyLifestyle", "familyEducation", "familyEconomic", "familyCommunity", "fatherEdu", "motherEdu", "liveWithParents", "financialSupportParents", "childRaisingInvolvement", "maritalDecisionInvolvement"] },
  { key: "faith", en: "Faith", am: "እምነት", weight: 22,
    keys: ["religion", "familyReligion", "familyPractice", "muslimTradition", "christianTradition", "religiousPractice", "faithInMarriage", "sameReligionRequired", "sameTraditionPref", "raiseChildrenFaith"] },
  { key: "culture", en: "Culture", am: "ባህል", weight: 14,
    keys: ["familyEthnicity", "applicantEthnicity", "fatherEthnicity", "motherEthnicity", "familyCulture", "culturalLifestyle", "culturalCompatImportance", "interculturalMarriage", "nativeLanguage", "otherLanguages", "preferredSpouseLang"] },
  { key: "education", en: "Education", am: "ትምህርት", weight: 12,
    keys: ["highestEducation", "familyEducation", "fatherEdu", "motherEdu", "currentlyStudying", "careerAmbition"] },
  { key: "marriage", en: "Marriage Goals", am: "የጋብቻ ግቦች", weight: 14,
    keys: ["marriageReadiness", "marriageTimeline", "wantChildren", "parentingStyle", "dualCareerPref", "stayAtHomePref", "relocateMarriage"] },
  { key: "lifestyle", en: "Lifestyle", am: "አኗኗር", weight: 7,
    keys: ["familyLifestyle", "culturalLifestyle", "financialStyle", "relocateCareer"] },
  { key: "lifestage", en: "Life Stage", am: "የሕይወት ደረጃ", weight: 7,
    keys: ["marriageReadiness", "careerStage", "financialStage", "familyResponsibility"] },
];

export function familyCompatibility(mine, theirs, myReligion, theirReligion) {
  const a = { ...(mine || {}) }, b = { ...(theirs || {}) };
  if (myReligion) a.religion = myReligion;
  if (theirReligion) b.religion = theirReligion;

  const dims = DIMENSIONS.map((d) => ({ ...d, score: dimScore(a, b, d.keys) ?? 75 })).filter((d) => d.score !== null);
  const totalW = dims.reduce((s, d) => s + d.weight, 0);
  const overall = Math.round(dims.reduce((s, d) => s + d.weight * d.score, 0) / totalW);

  const breakdown = {};
  dims.forEach((d) => { breakdown[d.key] = d.score; });

  const strong = dims.filter((d) => d.score >= 80).sort((x, y) => y.score - x.score);
  return {
    overall,
    breakdown,
    dimensions: dims.map((d) => ({ key: d.key, en: d.en, am: d.am, score: d.score })),
    strongKeys: strong.map((d) => d.key),
    explanation: overall >= 85
      ? "Both candidates come from close-knit, education-oriented families with similar religious practice, family involvement expectations, and views on marriage and children."
      : overall >= 70
      ? "Good family match with strong alignment on faith, cultural lifestyle, and marriage timeline."
      : "Moderate alignment on family values with distinct individual approaches.",
    headline: overall >= 85 ? ["Strong Family Match", "ጠንካራ የቤተሰብ ተዛማጅ"]
      : overall >= 70 ? ["Good Family Match", "ጥሩ የቤተሰብ ተዛማጅ"]
      : overall >= 50 ? ["Moderate Match", "መካከለኛ ተዛማጅ"]
      : ["Some Differences", "አንዳንድ ልዩነቶች"],
  };
}

