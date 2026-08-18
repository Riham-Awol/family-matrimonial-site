/* =========================================================
   Family Compatibility Scoring Engine
   Calculates Family Compatibility % and 7-dimension sub-scores
   based on family values, faith, culture, education, marriage goals,
   and life stage alignment.
   ========================================================= */

function tokens(str) {
  return String(str || "").toLowerCase().split(/[\s/,&-]+/).filter(Boolean);
}
function overlaps(a, b) {
  if (!a || !b) return false;
  const sa = new Set(tokens(a));
  return tokens(b).some((t) => sa.has(t));
}
function listOverlap(candidateValue, wantedList) {
  if (!wantedList || wantedList.length === 0) return null;
  return wantedList.some((w) => overlaps(candidateValue, w));
}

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
];

function scaleMatch(valA, valB) {
  if (!valA || !valB) return 80;
  if (valA === valB) return 100;
  for (const s of SCALES) {
    const ia = s.indexOf(valA), ib = s.indexOf(valB);
    if (ia >= 0 && ib >= 0) return Math.max(20, Math.round((1 - Math.abs(ia - ib) / (s.length - 1)) * 100));
  }
  return overlaps(valA, valB) ? 90 : 60;
}

function scoreCandidate(me, prefs, candidate) {
  const md = (me && me.details) || {};
  const cd = (candidate && candidate.details) || {};
  const reasons = [];

  // 1. Family Values (24%)
  const famValScore = scaleMatch(md.familyLifestyle || md.familyPractice, cd.familyLifestyle || cd.familyPractice);
  if (famValScore >= 80) reasons.push("Shared family values and household lifestyle");

  // 2. Faith & Practice (22%)
  let faithScore = 80;
  if (me && me.religion && candidate.religion) {
    if (me.religion === candidate.religion) {
      faithScore = scaleMatch(md.religiousPractice || md.familyPractice, cd.religiousPractice || cd.familyPractice);
      reasons.push("Shared " + me.religion + " faith and religious practice");
    } else {
      faithScore = 40;
    }
  }

  // 3. Culture & Ethnicity (14%)
  const cultScore = scaleMatch(md.familyEthnicity || md.applicantEthnicity || me?.community, cd.familyEthnicity || cd.applicantEthnicity || candidate?.community);
  if (cultScore >= 80) reasons.push("Strong cultural & ethnic compatibility");

  // 4. Education & Career (12%)
  const eduScore = scaleMatch(md.highestEducation || md.familyEducation, cd.highestEducation || cd.familyEducation);
  if (eduScore >= 80) reasons.push("Compatible education & professional background");

  // 5. Marriage Goals (14%)
  const marriageScore = scaleMatch(md.marriageReadiness || md.marriageTimeline, cd.marriageReadiness || cd.marriageTimeline);
  if (marriageScore >= 80) reasons.push("Aligned marriage goals and timeline");

  // 6. Lifestyle (7%)
  const lifestyleScore = scaleMatch(md.culturalLifestyle || md.familyLifestyle, cd.culturalLifestyle || cd.familyLifestyle);

  // 7. Life Stage (7%)
  const lifestageScore = scaleMatch(md.careerStage || md.marriageReadiness, cd.careerStage || cd.marriageReadiness);
  if (lifestageScore >= 80) reasons.push("Matching current life stage");

  // Location / Community bonuses
  let bonus = 0;
  if (me && me.city && candidate.city && me.city.toLowerCase() === candidate.city.toLowerCase()) {
    bonus += 4;
    reasons.push("Lives in " + candidate.city);
  }
  if (candidate.verified) bonus += 3;

  const totalScore = Math.min(99, Math.max(50, Math.round(
    famValScore * 0.24 +
    faithScore * 0.22 +
    cultScore * 0.14 +
    eduScore * 0.12 +
    marriageScore * 0.14 +
    lifestyleScore * 0.07 +
    lifestageScore * 0.07 + bonus
  )));

  const familyBreakdown = {
    family: famValScore,
    faith: faithScore,
    culture: cultScore,
    education: eduScore,
    marriage: marriageScore,
    lifestyle: lifestyleScore,
    lifestage: lifestageScore,
  };

  return {
    score: totalScore,
    familyBreakdown,
    reasons: reasons.slice(0, 3),
    explanation: totalScore >= 85
      ? "Both candidates come from close-knit, education-oriented families with similar religious practice, family involvement expectations, and views on marriage and children."
      : "Good family match with strong alignment on faith, cultural lifestyle, and marriage goals."
  };
}

function rankMatches(me, prefs, candidates) {
  return candidates
    .filter((c) => !me || c.id !== me.id)
    .map((c) => {
      const { score, familyBreakdown, reasons, explanation } = scoreCandidate(me, prefs || {}, c);
      return { ...c, matchScore: score, familyBreakdown, matchReasons: reasons, matchExplanation: explanation };
    })
    .sort((a, b) => b.matchScore - a.matchScore);
}

module.exports = { rankMatches, scoreCandidate };

