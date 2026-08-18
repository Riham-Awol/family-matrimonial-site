import { useLang } from "../lib/i18n.jsx";

export default function Services() {
  const { t } = useLang();
  const svcs = [
    ["💕", t("Matchmaking & Compatibility", "ማገናኘትና ተስማሚነት"),
      t("Find the right person — introduced and guided by a matchmaker, never left to chance.", "ትክክለኛውን ሰው ያግኙ — በአገናኝ የሚተዋወቁና የሚመሩ፣ በአጋጣሚ የማይተዉ።"),
      [t("Verified brides and grooms across Ethiopia and the diaspora", "በኢትዮጵያና በዲያስፖራ የተረጋገጡ ሙሽሮች"),
       t("Strict same-faith matching within your own community", "በራስዎ ማህበረሰብ ውስጥ ጥብቅ ተመሳሳይ-እምነት ማጣጣም"),
       t("Matches ranked by the preferences you set", "ባስቀመጧቸው ምርጫዎች መሰረት የተደረደሩ ተዛማጆች"),
       t("A dedicated matchmaker introduces you and keeps it exclusive", "የተመደበ አገናኝ ያስተዋውቅዎና ብቸኛ ያደርገዋል"),
       t("Match of the Day surfaces a fresh compatible profile daily", "የዕለቱ ተዛማጅ በየቀኑ አዲስ ተስማሚ መገለጫ ያሳያል")]],
    ["👪", t("Family Connection & Detailed Profiles", "የቤተሰብ ግንኙነትና ዝርዝር መገለጫ"),
      t("Marriage joins two families — so we put family at the centre of every profile.", "ትዳር ሁለት ቤተሰቦችን ያገናኛል — ስለዚህ ቤተሰብን በእያንዳንዱ መገለጫ መሃል እናደርጋለን።"),
      [t("Rich profiles: faith, education, work, family and health in one place", "ሙሉ መገለጫዎች፡ እምነት፣ ትምህርት፣ ስራ፣ ቤተሰብና ጤና በአንድ ቦታ"),
       t("Birthplace and community shown so you know the background", "የትውልድ ቦታና ማህበረሰብ ይታያል፣ ዳራውን እንዲያውቁ"),
       t("Send family-to-family connection requests", "ከቤተሰብ ወደ ቤተሰብ የግንኙነት ጥያቄ ይላኩ"),
       t("View each other's family tree once both sides approve", "ሁለቱም ወገኖች ሲፈቅዱ የእርስ በርስ የቤተሰብ ሐረግ ይመልከቱ"),
       t("Privacy-first: locked details unlock only after a match", "ግላዊነት ቅድሚያ፡ የተቆለፉ ዝርዝሮች ከተዛመዱ በኋላ ብቻ ይከፈታሉ")]],
    ["🤝", t("Guided Counselling", "የሚመራ ምክር"),
      t("Support from a trusted middleman, from your very first meeting all the way to marriage.", "ከመጀመሪያ ስብሰባዎ እስከ ትዳር ድረስ ከታመነ አገናኝ የሚደረግ ድጋፍ።"),
      [t("A matchmaker sets your in-person appointment and attends it", "አገናኝ የአካል ቀጠሮዎን ያዘጋጅና ይገኛል"),
       t("Smart scheduling by priority and first-come-first-serve", "በቅድሚያና በመጡበት ቅደም ተከተል ብልጥ መርሐ ግብር"),
       t("Optional guided Zoom course — 2 classes/week for up to 2 months", "አማራጭ የሚመራ የዙም ኮርስ — በሳምንት 2 ክፍሎች እስከ 2 ወር"),
       t("Unlocks if you can't meet in person within 3 months", "በ3 ወር ውስጥ በአካል መገናኘት ካልቻሉ ይከፈታል"),
       t("Marriage and family guidance rooted in your values", "በእሴቶችዎ ላይ የተመሰረተ የትዳርና የቤተሰብ ምክር")]],
  ];
  return (
    <section className="view view--active" id="view-services">
      <div className="page__head">
        <h1>{t("Our Services", "አገልግሎቶቻችን")}</h1>
        <p>{t("Everything you need on the journey to marriage.", "ወደ ትዳር በሚደረገው ጉዞ የሚያስፈልግዎ ሁሉ።")}</p>
      </div>
      <div className="services3">
        {svcs.map(([icon, title, lead, list]) => (
          <article className="svc" key={title}>
            <div className="svc__icon">{icon}</div>
            <h3 className="svc__title">{title}</h3>
            <p className="svc__lead">{lead}</p>
            <ul className="svc__list">{list.map((li, i) => <li key={i}>{li}</li>)}</ul>
          </article>
        ))}
      </div>
    </section>
  );
}
