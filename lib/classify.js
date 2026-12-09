export const CATEGORIES = [
  "Polity and Governance", "International Relations", "Economy",
  "Science and Technology", "Environment and Ecology", "Geography",
  "History and Culture", "Internal Security", "Social Issues",
  "Government Schemes", "Infrastructure", "Bihar Special", "Miscellaneous",
];

const RULES = [
  ["Bihar Special", /\b(bihar|patna|gaya|muzaffarpur|darbhanga|bhagalpur|nalanda|vaishali|mithila|bihar government)\b/i],
  ["Polity and Governance", /\b(parliament|supreme court|high court|election commission|governance|constitution|bill|act|judiciary|federalism|panchayat|cabinet| lok sabha|rajya sabha)\b/i],
  ["International Relations", /\b(united nations|un security council|bilateral|summit|treaty|foreign minister|diplomacy|indo[- ]|india.{0,18}(china|pakistan|nepal|bangladesh|usa|russia|japan))\b/i],
  ["Economy", /\b(rbi|inflation|gdp|fiscal|monetary policy|budget|trade deficit|exports?|imports?|taxation|employment|unemployment|economy|economic growth|sebi|rupee)\b/i],
  ["Science and Technology", /\b(isro|space mission|satellite|artificial intelligence|quantum|biotechnology|research|semiconductor|vaccine|nuclear energy|drdo)\b/i],
  ["Environment and Ecology", /\b(climate change|biodiversity|wildlife|forest|pollution|emissions|renewable energy|wetland|national park|conservation|cop\d+|greenhouse gas)\b/i],
  ["Geography", /\b(earthquake|cyclone|monsoon|river basin|glacier|himalaya|drought|flood|landslide|geological|geography)\b/i],
  ["History and Culture", /\b(archaeology|heritage|unesco|monument|historical|classical language|cultural heritage|freedom movement|museum)\b/i],
  ["Internal Security", /\b(border security|terrorism|cybersecurity|cyber security|left[- ]wing extremism|insurgency|coast guard|defence policy|military exercise)\b/i],
  ["Social Issues", /\b(public health|education policy|nutrition|gender|caste census|poverty|demographic|literacy|social justice|sanitation)\b/i],
  ["Government Schemes", /\b(scheme|yojana|mission|government programme|beneficiary|subsidy|central sector|flagship programme)\b/i],
  ["Infrastructure", /\b(railway|highway|expressway|freight corridor|port|airport|metro rail|infrastructure|bharatmala|sagarmala)\b/i],
];

const LOW_VALUE = /\b(celebrity|box office|movie review|bigg boss|fashion week|horoscope|match result|cricket score|ipl points table|viral video|gadget launch|discount offer|sponsored content)\b/i;
const MAINS = /\b(policy|bill|act|reform|impact|report|committee|inequality|governance|rights|challenge|climate change|federalism|constitutional|implementation|international relations)\b/i;
const PRELIMS = /\b(launched|notified|approved|rank|index|species|national park|convention|treaty|mission|isro|rbi|scheme|constitutional|article \d+|biosphere|wetland| unesco)\b/i;

export function classifyArticle(title, description, sourceName = "") {
  const text = `${title} ${description}`.replace(/\s+/g, " ").trim();
  const official = /\b(PIB|Press Information Bureau|Ministry of|Government of India)\b/i.test(sourceName);
  if (LOW_VALUE.test(text) && !/\b(policy|law|ban|court|regulation|government)\b/i.test(text)) return null;
  const matches = RULES.filter(([, rule]) => rule.test(text)).map(([name]) => name);
  if (!matches.length && !official) return null;
  if (!matches.length) matches.push("Government Schemes");
  const category = matches[0];
  const exams = [];
  if (PRELIMS.test(text) || official) exams.push("UPSC Prelims", "BPSC Prelims");
  if (MAINS.test(text) || official) exams.push("UPSC Mains");
  if (category === "Bihar Special" || /\b(bihar|patna|nalanda|mithila)\b/i.test(text)) exams.push("BPSC Mains");
  else if (MAINS.test(text) && !exams.includes("BPSC Mains")) exams.push("BPSC Mains");
  return { category, categories: matches, exams: [...new Set(exams)], keywords: [...new Set(text.toLowerCase().match(/[a-z][a-z0-9-]{3,}/g) || [])].slice(0, 12) };
}
