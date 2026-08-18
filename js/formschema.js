/* =========================================================
   Family — Detailed matrimonial intake schema
   Comprehensive 19-section family-centered matrimonial schema.
   Schema is bilingual; translated live by the Lang engine.
   ========================================================= */

const OPT = {
  gender: [
    { value: "Female", en: "Bride", am: "ሙሽሪት" },
    { value: "Male", en: "Groom", am: "ሙሽራ" },
  ],
  marital: [
    { value: "never", en: "Never married", am: "ፈጽሞ ያላገባ/ች" },
    { value: "divorced", en: "Divorced", am: "የፈታ/ች" },
    { value: "widowed", en: "Widowed", am: "ባለቤቱ/ቷ የሞተበት/ባት" },
  ],
  familyPractice: [
    { value: "very", en: "Very Practicing", am: "በጣም አጥባቂ" },
    { value: "practicing", en: "Practicing", am: "ተግባራዊ የሚያደርግ" },
    { value: "moderate", en: "Moderate", am: "መካከለኛ" },
    { value: "cultural", en: "Cultural / Less Practicing", am: "ባህላዊ / ዝቅተኛ" },
  ],
  familyLifestyle: [
    { value: "traditional", en: "Traditional", am: "ባህላዊ" },
    { value: "balanced", en: "Balanced", am: "ሚዛናዊ" },
    { value: "modern", en: "Modern", am: "ዘመናዊ" },
  ],
  familyEconomic: [
    { value: "modest", en: "Modest", am: "ትሁት / ዝቅተኛ" },
    { value: "middle", en: "Middle", am: "መካከለኛ" },
    { value: "comfortable", en: "Comfortable", am: "ምቹ" },
    { value: "affluent", en: "Affluent", am: "ሀብታም" },
  ],
  ratings: [
    { value: "low", en: "Low", am: "ዝቅተኛ" },
    { value: "moderate", en: "Moderate", am: "መካከለኛ" },
    { value: "high", en: "High", am: "ከፍተኛ" },
    { value: "veryhigh", en: "Very High", am: "በጣም ከፍተኛ" },
  ],
  familyCloseness: [
    { value: "veryclose", en: "Very Close", am: "በጣም ቅርብ" },
    { value: "close", en: "Close", am: "ቅርብ" },
    { value: "moderate", en: "Moderately Close", am: "በመጠኑ ቅርብ" },
    { value: "independent", en: "Independent", am: "ነጻ / ገለልተኛ" },
  ],
  familyDecision: [
    { value: "highly", en: "Highly Involved", am: "በጣም ተሳታፊ" },
    { value: "somewhat", en: "Somewhat Involved", am: "በመጠኑ ተሳታፊ" },
    { value: "mostly", en: "Mostly Individual", am: "በአብዛኛው ግላዊ" },
    { value: "fully", en: "Fully Individual", am: "ሙሉ በሙሉ ግላዊ" },
  ],
  parentalApproval: [
    { value: "required", en: "Required", am: "ግዴታ ነው" },
    { value: "important", en: "Important", am: "አስፈላጊ ነው" },
    { value: "preferred", en: "Preferred", am: "ተመራጭ ነው" },
    { value: "notrequired", en: "Not Required", am: "አስፈላጊ አይደለም" },
  ],
  liveWithParents: [
    { value: "yes", en: "Yes", am: "አዎ" },
    { value: "no", en: "No", am: "አይ" },
    { value: "discussion", en: "Open to Discussion", am: "ለውይይት ክፍት" },
  ],
  financialParents: [
    { value: "expected", en: "Expected", am: "የሚጠበቅ" },
    { value: "sometimes", en: "Sometimes", am: "አልፎ አልፎ" },
    { value: "choice", en: "Individual Choice", am: "የግል ምርጫ" },
    { value: "none", en: "None", am: "ምንም" },
  ],
  level4: [
    { value: "high", en: "High", am: "ከፍተኛ" },
    { value: "moderate", en: "Moderate", am: "መካከለኛ" },
    { value: "low", en: "Low", am: "ዝቅተኛ" },
    { value: "none", en: "None / Private", am: "ምንም / ግላዊ" },
  ],
  childrenStatus: [
    { value: "fulltime", en: "Full Time With Me", am: "ሙሉ ጊዜ ከእኔ ጋር" },
    { value: "parttime", en: "Part Time With Me", am: "ከፊል ጊዜ ከእኔ ጋር" },
    { value: "no", en: "Not Living With Me", am: "ከእኔ ጋር አይኖሩም" },
  ],
  marriageReadiness: [
    { value: "now", en: "Ready Now", am: "አሁን ዝግጁ" },
    { value: "1year", en: "Within 1 Year", am: "በ1 ዓመት ውስጥ" },
    { value: "1to2", en: "Within 1–2 Years", am: "በ1-2 ዓመታት ውስጥ" },
    { value: "exploring", en: "Exploring Seriously", am: "በእውነት በመፈለግ ላይ" },
  ],
  careerStage: [
    { value: "building", en: "Building Career", am: "ስራ በመገንባት ላይ" },
    { value: "established", en: "Established", am: "የተረጋጋ" },
    { value: "senior", en: "Senior / Leadership", am: "ከፍተኛ / መሪ" },
    { value: "entrepreneur", en: "Entrepreneur / Business Owner", am: "የስራ ፈጣሪ / ባለቤት" },
    { value: "retired", en: "Retired / Semi-Retired", am: "በጡረታ ላይ" },
  ],
  financialStage: [
    { value: "building", en: "Building", am: "በመገንባት ላይ" },
    { value: "stable", en: "Stable", am: "የተረጋጋ" },
    { value: "wellestablished", en: "Well Established", am: "በጣም የተረጋጋ" },
  ],
  familyResponsibility: [
    { value: "limited", en: "Limited", am: "የተወሰነ" },
    { value: "moderate", en: "Moderate", am: "መካከለኛ" },
    { value: "significant", en: "Significant", am: "ከፍተኛ" },
  ],
  religion: [
    { value: "Islam", en: "Islam", am: "እስልምና" },
    { value: "Christianity", en: "Christianity", am: "ክርስቲያን" },
    { value: "Other", en: "Other", am: "ሌላ" },
  ],
  muslimTradition: [
    { value: "Sunni", en: "Sunni", am: "ሱኒ" },
    { value: "Shia", en: "Shia", am: "ሺአ" },
    { value: "Other", en: "Other", am: "ሌላ" },
  ],
  christianTradition: [
    { value: "Ethiopian Orthodox", en: "Ethiopian Orthodox Tewahedo", am: "የኢትዮጵያ ኦርቶዶክስ ተዋሕዶ" },
    { value: "Eritrean Orthodox", en: "Eritrean Orthodox Tewahedo", am: "የኤርትራ ኦርቶዶክስ ተዋሕዶ" },
    { value: "Protestant", en: "Protestant", am: "ፕሮቴስታንት" },
    { value: "Evangelical", en: "Evangelical", am: "ወንጌላዊ" },
    { value: "Catholic", en: "Catholic", am: "ካቶሊክ" },
    { value: "Other", en: "Other", am: "ሌላ" },
  ],
  religiousPractice: [
    { value: "very", en: "Very Practicing", am: "በጣም አጥባቂ" },
    { value: "practicing", en: "Practicing", am: "ተግባራዊ የሚያደርግ" },
    { value: "moderate", en: "Moderate", am: "መካከለኛ" },
    { value: "cultural", en: "Cultural / Less Practicing", am: "ባህላዊ / ዝቅተኛ" },
  ],
  faithImportance: [
    { value: "required", en: "Required", am: "ግዴታ ነው" },
    { value: "very", en: "Very Important", am: "በጣም አስፈላጊ" },
    { value: "important", en: "Important", am: "አስፈላጊ" },
    { value: "flexible", en: "Flexible", am: "ተለዋዋጭ" },
  ],
  sameReligionReq: [
    { value: "yes", en: "Yes", am: "አዎ" },
    { value: "no", en: "No", am: "አይ" },
  ],
  sameTraditionPref: [
    { value: "yes", en: "Yes", am: "አዎ" },
    { value: "no", en: "No", am: "አይ" },
    { value: "flexible", en: "Flexible", am: "ተለዋዋጭ" },
  ],
  childrenFaith: [
    { value: "very", en: "Very Important", am: "በጣም አስፈላጊ" },
    { value: "important", en: "Important", am: "አስፈላጊ" },
    { value: "flexible", en: "Flexible", am: "ተለዋዋጭ" },
  ],
  culturalCompat: [
    { value: "required", en: "Required", am: "ግዴታ ነው" },
    { value: "preferred", en: "Preferred", am: "ተመራጭ" },
    { value: "flexible", en: "Flexible", am: "ተለዋዋጭ" },
    { value: "notimportant", en: "Not Important", am: "አስፈላጊ አይደለም" },
  ],
  intercultural: [
    { value: "open", en: "Open", am: "ክፍት" },
    { value: "preferred", en: "Preferred Same Culture", am: "ተመሳሳይ ባህል ተመራጭ" },
    { value: "required", en: "Same Culture Required", am: "ተመሳሳይ ባህል ግዴታ" },
    { value: "nopref", en: "No Preference", am: "ምንም ልዩነት የለውም" },
  ],
  sharedLang: [
    { value: "required", en: "Required", am: "ግዴታ" },
    { value: "preferred", en: "Preferred", am: "ተመራጭ" },
    { value: "flexible", en: "Flexible", am: "ተለዋዋጭ" },
  ],
  academic: [
    { value: "elementary", en: "Elementary", am: "አንደኛ ደረጃ" },
    { value: "highschool", en: "High School", am: "ሁለተኛ ደረጃ" },
    { value: "preparatory", en: "Preparatory", am: "መሰናዶ" },
    { value: "diploma", en: "College / Diploma", am: "ኮሌጅ / ዲፕሎማ" },
    { value: "bachelor", en: "Bachelor's Degree", am: "የመጀመሪያ ዲግሪ" },
    { value: "master", en: "Master's Degree", am: "ሁለተኛ ዲግሪ (ማስተርስ)" },
    { value: "doctorate", en: "Doctorate / PhD", am: "ዶክተር ዲግሪ (PhD)" },
  ],
  yesno: [
    { value: "yes", en: "Yes", am: "አዎ" },
    { value: "no", en: "No", am: "አይ" },
  ],
  yesnomaybe: [
    { value: "yes", en: "Yes", am: "አዎ" },
    { value: "no", en: "No", am: "አይ" },
    { value: "maybe", en: "Maybe", am: "ምናልባት" },
  ],
  careerAmbition: [
    { value: "low", en: "Low", am: "ዝቅተኛ" },
    { value: "moderate", en: "Moderate", am: "መካከለኛ" },
    { value: "high", en: "High", am: "ከፍተኛ" },
  ],
  financialStyle: [
    { value: "saver", en: "Saver", am: "ቆጣቢ" },
    { value: "balanced", en: "Balanced", am: "ሚዛናዊ" },
    { value: "spender", en: "Spender", am: "አውጪ" },
  ],
  wantChildren: [
    { value: "yes", en: "Yes", am: "አዎ" },
    { value: "no", en: "No", am: "አይ" },
    { value: "undecided", en: "Undecided", am: "አልወሰንኩም" },
  ],
  parentingStyle: [
    { value: "traditional", en: "Traditional", am: "ባህላዊ" },
    { value: "balanced", en: "Balanced", am: "ሚዛናዊ" },
    { value: "modern", en: "Modern", am: "ዘመናዊ" },
  ],
  workRolePref: [
    { value: "preferred", en: "Preferred", am: "ተመራጭ" },
    { value: "acceptable", en: "Acceptable", am: "ተቀባይነት ያለው" },
    { value: "notpreferred", en: "Not Preferred", am: "ተመራጭ አይደለም" },
  ],
  openDepends: [
    { value: "yes", en: "Yes", am: "አዎ" },
    { value: "no", en: "No", am: "አይ" },
    { value: "depends", en: "Depends", am: "እንደ ሁኔታው" },
  ],
  prefWeights: [
    { value: "required", en: "Required", am: "ግዴታ" },
    { value: "strong", en: "Strong Preference", am: "ከፍተኛ ምርጫ" },
    { value: "preferred", en: "Preferred", am: "ተመራጭ" },
    { value: "flexible", en: "Flexible", am: "ተለዋዋጭ" },
  ],
  agePref: [
    { value: "notimportant", en: "Age is not important to me", am: "ዕድሜ ለእኔ አስፈላጊ አይደለም" },
    { value: "lifestage", en: "Prefer similar life stage", am: "ተመሳሳይ የሕይወት ደረጃ እመርጣለሁ" },
    { value: "younger", en: "Prefer younger partner", am: "ታናሽ አጋር እመርጣለሁ" },
    { value: "older", en: "Prefer older partner", am: "ታላቅ አጋር እመርጣለሁ" },
    { value: "open", en: "Open-minded", am: "ክፍት አእምሮ ያለው" },
  ],
};

const NOPREF = { value: "any", en: "No preference", am: "ችግር የለውም" };
const withNoPref = (arr) => arr.concat([NOPREF]);

const FORM_SCHEMA = [
  {
    id: "step1_family",
    en: "Step 1 — Your Family",
    am: "ደረጃ 1 — ቤተሰብዎ",
    note: { en: "Family is the foundation of a lasting marriage. Tell us about your background.", am: "ቤተሰብ የጸና ትዳር መሰረት ነው። ስለ ቤተሰብዎ ዳራ ይንገሩን።" },
    fields: [
      { id: "familyOrigin", type: "text", required: true, en: "Family Origin / Hometown", am: "የቤተሰብ መነሻ / ትውልድ ቦታ", ph: { en: "e.g. Gondar, Ethiopia", am: "ለምሳሌ ጎንደር፣ ኢትዮጵያ" } },
      { id: "familyLocation", type: "text", required: true, en: "Current Family Location", am: "የቤተሰብ አሁን ያለበት ቦታ", ph: { en: "e.g. Addis Ababa", am: "ለምሳሌ አዲስ አበባ" } },
      { id: "familyEthnicity", type: "text", required: true, en: "Ethnic Background", am: "የብሔር ዳራ", ph: { en: "e.g. Amhara, Oromo, Tigray, Gurage...", am: "ለምሳሌ አማራ፣ ኦሮሞ፣ ትግራይ፣ ጉራጌ..." } },
      { id: "familyCulture", type: "text", en: "Cultural Background", am: "የባህል ዳራ", ph: { en: "e.g. Ethiopian, Eritrean...", am: "ለምሳሌ ኢትዮጵያዊ፣ ኤርትራዊ..." } },
      { id: "familyReligion", core: "religion", type: "select", required: true, en: "Family Religion", am: "የቤተሰብ ሃይማኖት", options: OPT.religion },
      { id: "familyPractice", type: "select", required: true, en: "Family Religious Practice", am: "የቤተሰብ የሃይማኖት ትግበራ", options: OPT.familyPractice },
      { id: "familyLifestyle", type: "select", required: true, en: "Family Lifestyle", am: "የቤተሰብ የአኗኗር ዘይቤ", options: OPT.familyLifestyle },
      { id: "numSiblings", type: "number", min: 0, max: 20, en: "Number of Siblings", am: "የወንድምና እህቶች ብዛት", ph: { en: "3", am: "3" } },
      { id: "birthOrder", type: "text", en: "Birth Order", am: "የልደት ቅደም ተከተል", ph: { en: "e.g. 1st born (eldest), 2nd born...", am: "ለምሳሌ 1ኛ (የመጀመሪያ)፣ 2ኛ..." } },
      { id: "familyEducation", type: "select", en: "General Family Education Level", am: "የቤተሰብ አጠቃላይ የትምህርት ደረጃ", options: OPT.academic },
      { id: "familyProfession", type: "text", en: "General Family Professional Background", am: "የቤተሰብ አጠቃላይ የስራ ዳራ", ph: { en: "e.g. Civil Service, Education, Business", am: "ለምሳሌ රාጅ ነክ፣ ትምህርት፣ ንግድ" } },
      { id: "familyEconomic", type: "select", en: "General Family Economic Background", am: "የቤተሰብ አጠቃላይ የኢኮኖሚ ደረጃ", options: OPT.familyEconomic },
      { id: "familyCommunity", type: "text", en: "Family Community Involvement", am: "የቤተሰብ በማህበረሰብ ተሳትፎ", ph: { en: "e.g. Active in local church/mosque, Iddir", am: "ለምሳሌ በቤተክርስቲያን/መስጊድ፣ ዕድር" } },
      { id: "familyDescription", type: "textarea", span: 2, en: "Short Family Description", am: "ስለ ቤተሰብዎ አጭር መግለጫ", ph: { en: "Describe your family values, closeness, and background...", am: "ስለ ቤተሰብዎ እሴቶች፣ መቀራረብና ዳራ በጥቂቱ ያብራሩ..." } },
      
      { id: "fatherStatus", type: "select", en: "Father Status", am: "የአባት ሁኔታ", options: [{ value: "living", en: "Living", am: "በህይወት ያለ" }, { value: "deceased", en: "Deceased", am: "ያረፈ" }] },
      { id: "fatherEdu", type: "select", en: "Father Education", am: "የአባት ትምህርት", options: OPT.academic },
      { id: "fatherProf", type: "text", en: "Father Profession / Former Profession", am: "የአባት ሙያ", ph: { en: "e.g. Civil Engineer (Retired)", am: "ለምሳሌ ሲቪል መሐንዲስ" } },
      { id: "fatherResidence", type: "text", en: "Father Country of Residence", am: "የአባት የመኖሪያ ሀገር", ph: { en: "e.g. Ethiopia", am: "ለምሳሌ ኢትዮጵያ" } },

      { id: "motherStatus", type: "select", en: "Mother Status", am: "የእናት ሁኔታ", options: [{ value: "living", en: "Living", am: "በህይወት ያለች" }, { value: "deceased", en: "Deceased", am: "ያረፈች" }] },
      { id: "motherEdu", type: "select", en: "Mother Education", am: "የእናት ትምህርት", options: OPT.academic },
      { id: "motherProf", type: "text", en: "Mother Profession / Former Profession", am: "የእናት ሙያ", ph: { en: "e.g. Teacher", am: "ለምሳሌ መምህርት" } },
      { id: "motherResidence", type: "text", en: "Mother Country of Residence", am: "የእናት የመኖሪያ ሀገር", ph: { en: "e.g. Ethiopia", am: "ለምሳሌ ኢትዮጵያ" } },
    ],
  },
  {
    id: "step2_about",
    en: "Step 2 — About You",
    am: "ደረጃ 2 — ስለ እርስዎ",
    note: { en: "Your personal background and current life stage.", am: "የግል ዳራዎና አሁን ያሉበት የሕይወት ደረጃ።" },
    fields: [
      { id: "email", core: "email", type: "email", required: true, en: "Email Address", am: "ኢሜይል አድራሻ", ph: { en: "you@email.com", am: "you@email.com" } },
      { id: "password", core: "password", type: "password", required: true, en: "Password", am: "የይለፍ ቃል", ph: { en: "At least 6 characters", am: "ቢያንስ 6 ቁምፊ" } },
      { id: "fullName", core: "name", type: "text", required: true, en: "First Name", am: "ስም", ph: { en: "Your first name", am: "የእርስዎ ስም" } },
      { id: "gender", core: "gender", type: "select", required: true, en: "Gender", am: "ጾታ", options: OPT.gender },
      { id: "dob", core: "dob", type: "text", required: true, en: "Date of Birth (Private)", am: "የልደት ቀን (ግላዊ)", ph: { en: "YYYY-MM-DD (Used privately for age verification)", am: "ዓዓዓዓ-ወወ-ቀቀ (ለማረጋገጫ ብቻ)" } },
      { id: "country", core: "country", type: "select", required: true, en: "Country of Residence", am: "የመኖሪያ ሀገር", options: (typeof COUNTRIES !== "undefined" ? COUNTRIES : []).map((c) => ({ value: c, en: c, am: c })) },
      { id: "city", core: "city", type: "text", required: true, en: "City", am: "ከተማ", ph: { en: "e.g. Addis Ababa", am: "ለምሳሌ አዲስ አበባ" } },
      { id: "nationality", type: "text", en: "Nationality", am: "ዜግነት", ph: { en: "e.g. Ethiopian", am: "ለምሳሌ ኢትዮጵያዊ" } },
      { id: "countryRaisedIn", type: "text", en: "Country Raised In", am: "ያደጉበት ሀገር", ph: { en: "e.g. Ethiopia", am: "ለምሳሌ ኢትዮጵያ" } },
      { id: "height", type: "number", min: 100, max: 230, en: "Height (cm) — Optional", am: "ቁመት (ሴሜ) — አማራጭ", ph: { en: "170", am: "170" } },
      { id: "prevMarital", type: "select", required: true, en: "Marital Status", am: "የጋብቻ ሁኔታ", options: OPT.marital },
      { id: "numChildren", type: "number", min: 0, max: 20, en: "Number of Children", am: "የልጆች ብዛት", ph: { en: "0", am: "0" } },
      { id: "childrenStatus", type: "select", en: "Children Living Arrangement", am: "የልጆች አኗኗር ሁኔታ", options: OPT.childrenStatus },
      
      { id: "marriageReadiness", type: "select", required: true, en: "Marriage Readiness", am: "የትዳር ዝግጁነት", options: OPT.marriageReadiness },
      { id: "careerStage", type: "select", required: true, en: "Career Stage", am: "የስራ ደረጃ", options: OPT.careerStage },
      { id: "financialStage", type: "select", required: true, en: "Financial Stage", am: "የፋይናንስ ደረጃ", options: OPT.financialStage },
      { id: "familyResponsibility", type: "select", en: "Family Responsibility", am: "የቤተሰብ ኃላፊነት", options: OPT.familyResponsibility },
      { id: "aboutSelf", core: "about", type: "textarea", span: 2, en: "Short Personal Introduction", am: "አጭር የግል መግለጫ", ph: { en: "Share a few words about your values, personality, and life goals...", am: "ስለ እሴቶችዎ፣ ባህሪዎና የሕይወት ግቦችዎ በጥቂቱ ይንገሩን..." } },
    ],
  },
  {
    id: "step3_faith_culture",
    en: "Step 3 — Faith & Culture",
    am: "ደረጃ 3 — እምነትና ባህል",
    note: { en: "Shared spiritual values and cultural traditions.", am: "መንፈሳዊ እሴቶችና ባህላዊ ወጎች።" },
    fields: [
      { id: "religion", core: "religion", type: "select", required: true, en: "Religion", am: "ሃይማኖት", options: OPT.religion },
      { id: "muslimTradition", type: "select", en: "Islamic Tradition", am: "የእስልምና ወግ", options: OPT.muslimTradition, showIf: { religion: "Islam" } },
      { id: "christianTradition", type: "select", en: "Christian Tradition", am: "የክርስቲያን ወግ", options: OPT.christianTradition, showIf: { religion: "Christianity" } },
      { id: "religiousPractice", type: "select", required: true, en: "Personal Religious Practice", am: "የግል የሃይማኖት ትግበራ", options: OPT.religiousPractice },
      { id: "faithInMarriage", type: "select", en: "Importance of Religion in Marriage", am: "የሃይማኖት አስፈላጊነት በትዳር ውስጥ", options: OPT.faithImportance },
      { id: "sameReligionRequired", type: "select", en: "Same Religion Required?", am: "ተመሳሳይ ሃይማኖት ግዴታ ነው?", options: OPT.sameReligionReq },
      { id: "sameTraditionPref", type: "select", en: "Same Tradition Preferred?", am: "ተመሳሳይ ወግ ተመራጭ ነው?", options: OPT.sameTraditionPref },
      { id: "raiseChildrenFaith", type: "select", en: "Importance of Raising Children in Faith", am: "ልጆችን በእምነት የማሳደግ አስፈላጊነት", options: OPT.childrenFaith },
      
      { id: "applicantEthnicity", core: "community", type: "text", required: true, en: "Applicant Ethnicity", am: "የእርስዎ ብሔር", ph: { en: "e.g. Oromo", am: "ለምሳሌ ኦሮሞ" } },
      { id: "fatherEthnicity", type: "text", en: "Father's Ethnicity", am: "የአባት ብሔር", ph: { en: "e.g. Oromo", am: "ለምሳሌ ኦሮሞ" } },
      { id: "motherEthnicity", type: "text", en: "Mother's Ethnicity", am: "የእናት ብሔር", ph: { en: "e.g. Amhara", am: "ለምሳሌ አማራ" } },
      { id: "culturalLifestyle", type: "select", en: "Cultural Lifestyle", am: "ባህላዊ የአኗኗር ዘይቤ", options: OPT.culturalLifestyle },
      { id: "culturalCompatImportance", type: "select", en: "Importance of Cultural Compatibility", am: "የባህል ተስማሚነት አስፈላጊነት", options: OPT.culturalCompat },
      { id: "interculturalMarriage", type: "select", en: "Intercultural Marriage View", am: "ስለ ተለያየ ባህል ትዳር እይታ", options: OPT.intercultural },
      
      { id: "nativeLanguage", type: "text", required: true, en: "Native Language", am: "የናት ቋንቋ", ph: { en: "e.g. Amharic, Afaan Oromo, Tigrinya...", am: "ለምሳሌ አማርኛ፣ አፋን ኦሮሞ፣ ትግርኛ..." } },
      { id: "otherLanguages", type: "text", en: "Other Languages Spoken", am: "ሌሎች የሚችሏቸው ቋንቋዎች", ph: { en: "e.g. English, Arabic", am: "ለምሳሌ እንግሊዝኛ፣ ዓረብኛ" } },
      { id: "preferredSpouseLang", type: "text", en: "Preferred Language With Spouse", am: "ከአጋር ጋር ተመራጭ ቋንቋ", ph: { en: "e.g. Amharic / English", am: "ለምሳሌ አማርኛ / እንግሊዝኛ" } },
      { id: "sharedLangImportance", type: "select", en: "Importance of Shared Language", am: "የጋራ ቋንቋ አስፈላጊነት", options: OPT.sharedLang },
    ],
  },
  {
    id: "step4_education_career",
    en: "Step 4 — Education & Career",
    am: "ደረጃ 4 — ትምህርትና ስራ",
    note: { en: "Educational baseline, professional growth, and financial stability.", am: "የትምህርት ደረጃ፣ የሙያ እድገትና የፋይናንስ መረጋጋት።" },
    fields: [
      { id: "highestEducation", type: "select", required: true, en: "Highest Education Level", am: "ከፍተኛ የትምህርት ደረጃ", options: OPT.academic },
      { id: "degreeTitle", type: "text", en: "Degree / Diploma Title", am: "የዲግሪ / ዲፕሎማ ስም", ph: { en: "e.g. B.Sc. Computer Science", am: "ለምሳሌ ቢ.ኤስ.ሲ በኮምፒውተር ሳይንስ" } },
      { id: "fieldOfStudy", type: "text", en: "Field of Study", am: "የተማሩበት ዘርፍ", ph: { en: "e.g. Engineering, Nursing, Accounting", am: "ለምሳሌ መሐንዲስነት፣ ጤና፣ ሂሳብ" } },
      { id: "institution", type: "text", en: "University / Institution (Optional)", am: "ዩኒቨርሲቲ / ተቋም (አማራጭ)", ph: { en: "e.g. Addis Ababa University", am: "ለምሳሌ አዲስ አበባ ዩኒቨርሲቲ" } },
      { id: "currentlyStudying", type: "select", en: "Currently Studying?", am: "አሁን እየተማሩ ነው?", options: OPT.yesno },
      
      { id: "employmentStatus", type: "text", required: true, en: "Employment Status", am: "የስራ ሁኔታ", ph: { en: "e.g. Employed Full-Time, Self-Employed", am: "ለምሳሌ በሙሉ ጊዜ ተቀጣሪ፣ የግል ስራ" } },
      { id: "occupation", core: "profession", type: "text", required: true, en: "Profession / Occupation", am: "ሙያ / የስራ ዘርፍ", ph: { en: "e.g. Civil Engineer", am: "ለምሳሌ ሲቪል መሐንዲስ" } },
      { id: "industry", type: "text", en: "Industry", am: "የስራው ዘርፍ", ph: { en: "e.g. Construction, Healthcare, Education", am: "ለምሳሌ ግንባታ፣ ጤና፣ ትምህርት" } },
      { id: "yearsExperience", type: "number", min: 0, max: 60, en: "Years of Experience", am: "የስራ ልምድ (ዓመታት)", ph: { en: "5", am: "5" } },
      { id: "isBusinessOwner", type: "select", en: "Business Owner?", am: "የንግድ ድርጅት ባለቤት ነው?", options: OPT.yesno },
      { id: "careerAmbition", type: "select", en: "Career Ambition Level", am: "የሙያ ምኞት ደረጃ", options: OPT.careerAmbition },
      { id: "financialStyle", type: "select", en: "Financial Style", am: "የአጠቃቀም ዘይቤ", options: OPT.financialStyle },
      { id: "relocateCareer", type: "select", en: "Willing to Relocate for Career?", am: "ለስራ ለመዛወር ፈቃደኛ?", options: OPT.yesnomaybe },
    ],
  },
  {
    id: "step5_marriage_goals",
    en: "Step 5 — Marriage Goals",
    am: "ደረጃ 5 — የጋብቻ ግቦች",
    note: { en: "Expectations regarding marriage timeline, family life, and household roles.", am: "ስለ ትዳር ጊዜ፣ የቤተሰብ ሕይወትና የቤት ውስጥ ኃላፊነቶች ያሉዎት ግቦች።" },
    fields: [
      { id: "marriageReason", type: "textarea", span: 2, en: "Why Are You Seeking Marriage?", am: "ትዳር ለምን ይፈልጋሉ?", ph: { en: "Share your purpose and expectations for building a family...", am: "ቤተሰብ ለመመስረት ያለዎትን ዓላማና እይታ ያብራሩ..." } },
      { id: "marriageTimeline", type: "select", required: true, en: "Desired Marriage Timeline", am: "ተመራጭ የጋብቻ ጊዜ", options: OPT.marriageReadiness },
      { id: "wantChildren", type: "select", required: true, en: "Want Children?", am: "ልጆች ይፈልጋሉ?", options: OPT.wantChildren },
      { id: "numChildrenPref", type: "text", en: "Preferred Number of Children", am: "ተመራጭ የልጆች ብዛት", ph: { en: "e.g. 2 to 4", am: "ለምሳሌ 2 እስከ 4" } },
      { id: "parentingStyle", type: "select", en: "Parenting Philosophy", am: "የልጅ አስተዳደግ እይታ", options: OPT.parentingStyle },
      { id: "dualCareerPref", type: "select", en: "Dual-Career Marriage", am: "ሁለቱም የሚሰሩበት ትዳር", options: OPT.workRolePref },
      { id: "stayAtHomePref", type: "select", en: "Stay-at-Home Parent Option", am: "ቤት የሚቀመጥ ወላጅ", options: OPT.workRolePref },
      { id: "relocateMarriage", type: "select", en: "Willing to Relocate After Marriage?", am: "ከጋብቻ በኋላ ለመዛወር ፈቃደኛ?", options: OPT.yesnomaybe },
      
      { id: "expectedInLawsRel", type: "text", en: "Expected Relationship With In-Laws", am: "ከአማቶች ጋር የሚጠበቅ ግንኙነት", ph: { en: "e.g. Close & respectful, independent...", am: "ለምሳሌ ቅርብና አከባባሪ..." } },
      { id: "visitFrequency", type: "text", en: "Expected Frequency of Family Visits", am: "የቤተሰብ ጉብኝት ድግግሞሽ", ph: { en: "e.g. Weekly, Holidays...", am: "ለምሳሌ በየሳምንቱ፣ በበዓላት..." } },
      { id: "liveWithParents", type: "select", en: "Living With Parents After Marriage?", am: "ከጋብቻ በኋላ ከወላጆች ጋር መኖር?", options: OPT.liveWithParents },
      { id: "financialSupportParents", type: "select", en: "Financial Support Toward Parents", am: "ለወላጆች የፋይናንስ ድጋፍ", options: OPT.financialParents },
      { id: "childRaisingInvolvement", type: "select", en: "Extended Family Child Raising Involvement", am: "የዘመድ በልጅ አስተዳደግ ተሳትፎ", options: OPT.level4 },
      { id: "maritalDecisionInvolvement", type: "select", en: "Family Involvement in Marital Decisions", am: "የቤተሰብ በትዳር ውሳኔዎች ተሳትፎ", options: OPT.level4 },
    ],
  },
  {
    id: "step6_preferred_match",
    en: "Step 6 — Your Preferred Match",
    am: "ደረጃ 6 — የሚፈልጉት ተዛማጅ",
    note: { en: "Identify what matters most to you in a spouse and their family.", am: "በአጋርዎና በቤተሰባቸው ውስጥ ይበልጥ የሚፈልጉትን ይግለጹ።" },
    fields: [
      { id: "agePref", type: "select", required: true, en: "Age Preference Approach", am: "የዕድሜ ምርጫ አቀራረብ", options: OPT.agePref },
      
      { id: "prefFamilyBackground", type: "select", en: "Importance of Family Background", am: "የቤተሰብ ዳራ አስፈላጊነት", options: OPT.prefWeights },
      { id: "prefFamilyValues", type: "select", en: "Importance of Family Values", am: "የቤተሰብ እሴቶች አስፈላጊነት", options: OPT.prefWeights },
      { id: "prefFaith", type: "select", en: "Importance of Faith & Practice", am: "የእምነትና ትግበራ አስፈላጊነት", options: OPT.prefWeights },
      { id: "prefCulture", type: "select", en: "Importance of Cultural Compatibility", am: "የባህል ተስማሚነት አስፈላጊነት", options: OPT.prefWeights },
      { id: "prefEducation", type: "select", en: "Importance of Education & Career", am: "የትምህርትና ስራ አስፈላጊነት", options: OPT.prefWeights },
      { id: "prefMarriageGoals", type: "select", en: "Importance of Marriage Goals", am: "የጋብቻ ግቦች አስፈላጊነት", options: OPT.prefWeights },
      
      { id: "openPrevMarried", type: "select", en: "Open to Someone Previously Married?", am: "ቀደም ሲል ያገባ/ች ለመቀበል ክፍት?", options: OPT.openDepends },
      { id: "openWithChildren", type: "select", en: "Open to Someone With Children?", am: "ልጆች ያሉት/ ያሏት ለመቀበል ክፍት?", options: OPT.openDepends },
      { id: "pExtraNotes", type: "textarea", span: 2, en: "Additional Preferences & Considerations", am: "ተጨማሪ ምርጫዎችና አስተያየቶች", ph: { en: "Write anything else important to your search...", am: "ለፍለጋዎ አስፈላጊ የሆነ ሌላ ማንኛውንም ነገር ይጻፉ..." } },
    ],
  },
];


/* Rendering ----------------------------------------------------------- */
function fieldControl(f) {
  const req = f.required ? " required" : "";
  const ph = f.ph ? ` data-en-ph="${f.ph.en}" data-am-ph="${f.ph.am}" placeholder="${Lang.current === "am" ? f.ph.am : f.ph.en}"` : "";
  const minmax = (f.min != null ? ` min="${f.min}"` : "") + (f.max != null ? ` max="${f.max}"` : "");
  if (f.type === "select") {
    const opts = ['<option value="" data-en="Select" data-am="ይምረጡ">' + (Lang.current === "am" ? "ይምረጡ" : "Select") + "</option>"]
      .concat(f.options.map((o) => `<option value="${o.value}" data-en="${o.en}" data-am="${o.am}">${Lang.current === "am" ? o.am : o.en}</option>`))
      .join("");
    return `<select id="d_${f.id}"${req}>${opts}</select>`;
  }
  if (f.type === "textarea") return `<textarea id="d_${f.id}" rows="3"${ph}></textarea>`;
  if (f.type === "checks") {
    return `<div class="checks">` + f.options.map((o) =>
      `<label class="chk"><input type="checkbox" id="d_${f.id}_${o.value}" value="${o.value}" /> <span data-en="${o.en}" data-am="${o.am}">${Lang.current === "am" ? o.am : o.en}</span></label>`
    ).join("") + `</div>`;
  }
  const type = f.type === "number" ? "number" : f.type === "email" ? "email" : f.type === "password" ? "password" : f.type === "tel" ? "tel" : "text";
  const ac = f.type === "email" ? ' autocomplete="email"' : f.type === "password" ? ' autocomplete="new-password"' : f.type === "tel" ? ' autocomplete="tel"' : "";
  return `<input type="${type}" id="d_${f.id}"${req}${minmax}${ac}${ph} />`;
}

function renderDetailForm(container) {
  container.innerHTML = FORM_SCHEMA.map((sec) => `
    <fieldset class="fs">
      <legend><span data-en="${sec.en}" data-am="${sec.am}">${Lang.current === "am" ? sec.am : sec.en}</span></legend>
      ${sec.note ? `<p class="fs__note" data-en="${sec.note.en}" data-am="${sec.note.am}">${Lang.current === "am" ? sec.note.am : sec.note.en}</p>` : ""}
      <div class="fs__grid">
        ${sec.fields.map((f) => `
          <div class="field${f.span === 2 ? " field--wide" : ""}" data-field="${f.id}"${f.showIf ? ` data-showif="${Object.keys(f.showIf)[0]}" data-showif-val="${f.showIf[Object.keys(f.showIf)[0]]}" hidden` : ""}>
            <label data-en="${f.en}${f.required ? " *" : ""}" data-am="${f.am}${f.required ? " *" : ""}">${(Lang.current === "am" ? f.am : f.en) + (f.required ? " *" : "")}</label>
            ${fieldControl(f)}
          </div>`).join("")}
      </div>
    </fieldset>`).join("");
  Lang.apply(container);
}

/* Collect values into a details object + derive core account fields --- */
function collectDetails() {
  const details = {};
  const core = {};
  FORM_SCHEMA.forEach((sec) => sec.fields.forEach((f) => {
    let val;
    if (f.type === "checks") {
      val = f.options.filter((o) => document.getElementById("d_" + f.id + "_" + o.value)?.checked).map((o) => o.value);
      if (!val.length) val = undefined;
    } else {
      const el = document.getElementById("d_" + f.id);
      val = el ? el.value.trim() : "";
      if (val === "") val = undefined;
    }
    if (val === undefined) return;
    if (f.core) core[f.core] = f.type === "number" ? +val : val;
    else details[f.id] = val;
  }));
  return { details, core };
}

/* Fill the form from an existing details object (for editing). */
function fillDetailForm(details, core) {
  const set = (id, v) => { const el = document.getElementById("d_" + id); if (el && v != null) el.value = v; };
  FORM_SCHEMA.forEach((sec) => sec.fields.forEach((f) => {
    if (f.core && core && core[f.core] != null) { set(f.id, core[f.core]); return; }
    const v = details ? details[f.id] : null;
    if (v == null) return;
    if (f.type === "checks" && Array.isArray(v)) v.forEach((val) => { const c = document.getElementById("d_" + f.id + "_" + val); if (c) c.checked = true; });
    else set(f.id, v);
  }));
}

/* Human-readable label + value for display (respects language). */
function detailFieldMeta(id) {
  for (const sec of FORM_SCHEMA) {
    const f = sec.fields.find((x) => x.id === id);
    if (f) return { field: f, section: sec };
  }
  return null;
}
function detailDisplayValue(f, val) {
  if (f.options) {
    if (Array.isArray(val)) return val.map((v) => { const o = f.options.find((x) => x.value === v); return o ? t(o.en, o.am) : v; }).join(", ");
    const o = f.options.find((x) => x.value === val); return o ? t(o.en, o.am) : val;
  }
  return val;
}
