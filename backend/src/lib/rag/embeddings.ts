import type { SupportedLanguage } from "@/db/schema";

export const ACTIVE_EMBEDDING_MODEL = "multilingual-concept-v1";
export const EMBEDDING_DIMENSIONS = 256;

interface MultilingualConcept {
  id: string;
  dim: number;
  terms: string[];
  labelEn: string;
  labelTe: string;
  labelHi: string;
}

/**
 * Shared cross-lingual concept lexicon mapping English, Telugu (Unicode + transliterated),
 * and Hindi (Devanagari + transliterated) frontline health concepts into common vector dimensions.
 * This ensures offline, deterministic cross-language semantic retrieval (EN <-> TE <-> HI)
 * without requiring external model downloads or crashing offline.
 */
export const MULTILINGUAL_CONCEPTS: MultilingualConcept[] = [
  {
    id: "ors_dehydration",
    dim: 0,
    terms: [
      "ors",
      "oral rehydration",
      "dehydration",
      "rehydration",
      "electrolyte",
      "packet",
      "sachet",
      "clean water",
      "zinc",
      "ఓఆర్ఎస్",
      "ఓ ఆర్ ఎస్",
      "డీహైడ్రేషన్",
      "నీటి కొరత",
      "ద్రవాలు",
      "జింక్",
      "ओआरएस",
      "ओ आर एस",
      "निर्जलीकरण",
      "डिहाइड्रेशन",
      "जीवन रक्षक घोल",
      "जिंक",
    ],
    labelEn: "ORS & Rehydration",
    labelTe: "ఓఆర్ఎస్ మరియు డీహైడ్రేషన్ నిర్వహణ",
    labelHi: "ओआरएस और निर्जलीकरण प्रबंधन",
  },
  {
    id: "diarrhea",
    dim: 4,
    terms: [
      "diarrhea",
      "diarrhoea",
      "loose stools",
      "watery stool",
      "dysentery",
      "విరేచనాలు",
      "నీళ్ల విరేచనాలు",
      "లూజ్ మోషన్",
      "అతిసారం",
      "दस्त",
      "पतले दस्त",
      "पेचिश",
      "अतिसार",
    ],
    labelEn: "Childhood Diarrhea",
    labelTe: "పిల్లలలో విరేచనాలు",
    labelHi: "बच्चों में दस्त",
  },
  {
    id: "antenatal_maternal",
    dim: 8,
    terms: [
      "antenatal",
      "anc",
      "pregnant",
      "pregnancy",
      "maternal",
      "expectant mother",
      "trimester",
      "iron",
      "folic acid",
      "ifa",
      "గర్భిణీ",
      "గర్భధారణ",
      "ప్రసవ పూర్వ",
      "మాతృ",
      "ఐరన్",
      "ఫోలిక్",
      "गर्भवती",
      "गर्भावस्था",
      "प्रसव पूर्व",
      "मातृ",
      "आयरन",
      "फोलिक",
    ],
    labelEn: "Antenatal & Maternal Care",
    labelTe: "గర్భిణీ మరియు మాతృ సంరక్షణ",
    labelHi: "प्रसव-पूर्व एवं मातृ देखभाल",
  },
  {
    id: "danger_signs_emergency",
    dim: 12,
    terms: [
      "danger sign",
      "danger signs",
      "red flag",
      "warning sign",
      "emergency",
      "urgent",
      "critical",
      "immediate",
      "unconscious",
      "convulsion",
      "seizure",
      "fits",
      "ప్రమాద సంకేతాలు",
      "ప్రమాద లక్షణాలు",
      "అత్యవసర",
      "మూర్ఛ",
      "స్పృహ కోల్పోవడం",
      "खतरे के संकेत",
      "खतरे के लक्षण",
      "आपातकालीन",
      "दौरे",
      "बेहोशी",
    ],
    labelEn: "Emergency Danger Signs",
    labelTe: "అత్యవసర ప్రమాద సంకేతాలు",
    labelHi: "आपातकालीन खतरे के संकेत",
  },
  {
    id: "bleeding_hemorrhage",
    dim: 16,
    terms: [
      "bleeding",
      "vaginal bleeding",
      "hemorrhage",
      "haemorrhage",
      "heavy bleeding",
      "blood loss",
      "రక్తస్రావం",
      "తీవ్ర రక్తస్రావం",
      "రక్తం రావడం",
      "रक्तस्राव",
      "खून बहना",
      "तेज रक्तस्राव",
    ],
    labelEn: "Bleeding & Hemorrhage",
    labelTe: "రక్తస్రావం",
    labelHi: "रक्तस्राव",
  },
  {
    id: "hypertension_preeclampsia",
    dim: 20,
    terms: [
      "blood pressure",
      "bp",
      "hypertension",
      "preeclampsia",
      "pre-eclampsia",
      "eclampsia",
      "severe headache",
      "blurred vision",
      "swelling",
      "బీపీ",
      "రక్తపోటు",
      "అధిక రక్తపోటు",
      "తీవ్ర తలనొప్పి",
      "మసక చూపు",
      "వాపు",
      "बीपी",
      "रक्तचाप",
      "उच्च रक्तचाप",
      "तेज सिरदर्द",
      "धुंधला दिखना",
      "सूजन",
    ],
    labelEn: "Blood Pressure & Pre-eclampsia",
    labelTe: "అధిక రక్తపోటు మరియు ప్రీ-ఎక్లాంప్సియా",
    labelHi: "उच्च रक्तचाप और प्री-एक्लेम्पसिया",
  },
  {
    id: "fever_infection",
    dim: 24,
    terms: [
      "fever",
      "high fever",
      "temperature",
      "pyrexia",
      "chills",
      "malaria",
      "dengue",
      "infection",
      "జ్వరం",
      "అధిక జ్వరం",
      "ఉష్ణోగ్రత",
      "చలి జ్వరం",
      "మలేరియా",
      "డెంగ్యూ",
      "बुखार",
      "तेज बुखार",
      "तापमान",
      "ठंड लगना",
      "मलेरिया",
      "डेंगू",
    ],
    labelEn: "Fever & Infection Triage",
    labelTe: "జ్వరం మరియు ఇన్ఫెక్షన్ పరిశీలన",
    labelHi: "बुखार और संक्रमण मूल्यांकन",
  },
  {
    id: "newborn_neonatal",
    dim: 28,
    terms: [
      "newborn",
      "neonate",
      "neonatal",
      "infant",
      "baby",
      "low birth weight",
      "kangaroo",
      "kmc",
      "umbilical cord",
      "hypothermia",
      "warmth",
      "నవజాత శిశువు",
      "శిశువు",
      "పసిపిల్ల",
      "వెచ్చదనం",
      "బొడ్డు తాడు",
      "कंगारू",
      "नवजात",
      "नवजात शिशु",
      "शिशु",
      "गर्माहट",
      "नाल की देखभाल",
    ],
    labelEn: "Newborn Care",
    labelTe: "నవజాత శిశు సంరక్షణ",
    labelHi: "नवजात शिशु देखभाल",
  },
  {
    id: "breastfeeding_nutrition",
    dim: 32,
    terms: [
      "breastfeeding",
      "breast milk",
      "colostrum",
      "exclusive breastfeeding",
      "nutrition",
      "malnutrition",
      "muac",
      "stunting",
      "wasting",
      "తల్లిపాలు",
      "కొలొస్ట్రమ్",
      "పోషకాహారం",
      "పోషకాహార లోపం",
      "स्तनपान",
      "मां का दूध",
      "पोषण",
      "कुपोषण",
    ],
    labelEn: "Breastfeeding & Child Nutrition",
    labelTe: "తల్లిపాలు మరియు శిశు పోషణ",
    labelHi: "स्तनपान और बाल पोषण",
  },
  {
    id: "immunization_vaccine",
    dim: 36,
    terms: [
      "immunization",
      "immunisation",
      "vaccine",
      "vaccination",
      "bcg",
      "opv",
      "pentavalent",
      "measles",
      "polio",
      "schedule",
      "cold chain",
      "టీకా",
      "టీకాలు",
      "వ్యాక్సిన్",
      "పోలియో",
      "బీసీజీ",
      "टीका",
      "टीकाकरण",
      "वैक्सीन",
      "पोलियो",
      "खसरा",
    ],
    labelEn: "Immunization Schedule",
    labelTe: "టీకాల షెడ్యూల్",
    labelHi: "टीकाकरण अनुसूची",
  },
  {
    id: "respiratory_oxygen",
    dim: 40,
    terms: [
      "breathing",
      "fast breathing",
      "respiratory",
      "chest indrawing",
      "pneumonia",
      "cough",
      "spo2",
      "oxygen",
      "wheezing",
      "శ్వాస",
      "వేగంగా శ్వాస",
      "శ్వాస తీసుకోవడంలో ఇబ్బంది",
      "దగ్గు",
      "న్యుమోనియా",
      "ఆక్సిజన్",
      "सांस",
      "तेज सांस",
      "सांस लेने में तकलीफ",
      "खांसी",
      "निमोनिया",
      "ऑक्सीजन",
    ],
    labelEn: "Respiratory & Oxygen Assessment",
    labelTe: "శ్వాసకోశ మరియు ఆక్సిజన్ పరిశీలన",
    labelHi: "श्वसन और ऑक्सीजन मूल्यांकन",
  },
  {
    id: "referral_facility",
    dim: 44,
    terms: [
      "referral",
      "refer",
      "phc",
      "chc",
      "hospital",
      "ambulance",
      "transport",
      "transfer",
      "escalation",
      "supervisor",
      "రిఫరల్",
      "ఆసుపత్రి",
      "అంబులెన్స్",
      "పీహెచ్‌సీ",
      "ప్రాథమిక ఆరోగ్య కేంద్రం",
      "रेफरल",
      "अस्पताल",
      "एम्बुलेंस",
      "पीएचसी",
      "प्राथमिक स्वास्थ्य केंद्र",
    ],
    labelEn: "Referral & Escalation Pathway",
    labelTe: "రిఫరల్ మరియు ఆసుపత్రి బదిలీ మార్గదర్శకం",
    labelHi: "रेफरल और अस्पताल स्थानांतरण प्रक्रिया",
  },
  {
    id: "sanitation_hygiene",
    dim: 48,
    terms: [
      "handwashing",
      "hand washing",
      "soap",
      "clean water",
      "boiled water",
      "sanitation",
      "hygiene",
      "చేతులు కడుక్కోవడం",
      "సబ్బు",
      "శుభ్రమైన నీరు",
      "పరిశుభ్రత",
      "हाथ धोना",
      "साबुन",
      "साफ पानी",
      "स्वच्छता",
    ],
    labelEn: "Hygiene & Safe Water",
    labelTe: "పరిశుభ్రత మరియు శుభ్రమైన నీరు",
    labelHi: "स्वच्छता और सुरक्षित पेयजल",
  },
  {
    id: "postnatal_visit",
    dim: 52,
    terms: [
      "postnatal",
      "pnc",
      "after delivery",
      "postpartum",
      "home visit",
      "day 1",
      "day 3",
      "day 7",
      "day 42",
      "ప్రసవానంతర",
      "కాన్పు తర్వాత",
      "ఇంటి సందర్శన",
      "प्रसवोत्तर",
      "प्रसव के बाद",
      "गृह भेंट",
    ],
    labelEn: "Postnatal Home Visits",
    labelTe: "ప్రసవానంతర గృహ సందర్శనలు",
    labelHi: "प्रसवोत्तर गृह भ्रमण",
  },
  {
    id: "anemia_screening",
    dim: 56,
    terms: [
      "anemia",
      "anaemia",
      "hemoglobin",
      "hb",
      "pallor",
      "fatigue",
      "రక్తహీనత",
      "హిమోగ్లోబిన్",
      "పాలిపోవడం",
      "एनीमिया",
      "खून की कमी",
      "हीमोग्लोबिन",
    ],
    labelEn: "Anemia Screening",
    labelTe: "రక్తహీనత పరీక్ష",
    labelHi: "एनीमिया जांच",
  },
  {
    id: "tuberculosis_chronic",
    dim: 60,
    terms: [
      "tuberculosis",
      "tb",
      "sputum",
      "persistent cough",
      "two weeks",
      "weight loss",
      "night sweats",
      "క్షయ",
      "టీబీ",
      "రెండు వారాల దగ్గు",
      "तपेदिक",
      "टीबी",
      "दो सप्ताह से खांसी",
    ],
    labelEn: "TB Symptom Screening",
    labelTe: "టీబీ లక్షణాల పరీక్ష",
    labelHi: "टीबी लक्षण जांच",
  },
];

export function detectLanguage(text: string): SupportedLanguage {
  const teluguChars = (text.match(/[\u0C00-\u0C7F]/g) || []).length;
  const devanagariChars = (text.match(/[\u0900-\u097F]/g) || []).length;

  if (teluguChars >= 2 && teluguChars >= devanagariChars) {
    return "te";
  }
  if (devanagariChars >= 2 && devanagariChars > teluguChars) {
    return "hi";
  }
  return "en";
}

function fnv1aHash(str: string): number {
  let hash = 2166136261;
  for (let i = 0; i < str.length; i++) {
    hash ^= str.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function termMatchesNormalized(normalizedText: string, term: string): boolean {
  const t = term.toLowerCase();
  if (/^[a-z0-9\s-]+$/.test(t)) {
    const escaped = t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const re = new RegExp(`(?:^|[^a-z0-9])${escaped}(?:$|[^a-z0-9])`);
    return re.test(normalizedText);
  }
  return normalizedText.includes(t);
}

export function extractConcepts(text: string): string[] {
  const normalized = text.toLowerCase().replace(/[^\p{L}\p{M}\p{N}\s-]/gu, " ");
  const matched: string[] = [];
  for (const concept of MULTILINGUAL_CONCEPTS) {
    for (const term of concept.terms) {
      if (termMatchesNormalized(normalized, term)) {
        matched.push(concept.id);
        break;
      }
    }
  }
  return matched;
}

/**
 * Generates a normalized 256-dim dense vector combining:
 *  - Dimensions 0..63: Cross-lingual concept semantic embeddings (weight 3.0 per match)
 *  - Dimensions 64..255: Word & character n-gram hashed lexical projections
 */
const STOP_WORDS = new Set([
  "the",
  "and",
  "for",
  "with",
  "from",
  "that",
  "this",
  "what",
  "when",
  "where",
  "which",
  "should",
  "would",
  "could",
  "have",
  "about",
  "into",
  "your",
  "their",
  "there",
  "protocol",
  "protocols",
  "guide",
  "notes",
  "demo",
  "synthetic",
  "health",
  "care",
  "community",
  "clinical",
  "approved",
  "field",
  "worker",
  "workers",
  "frontline",
]);

export function generateMultilingualEmbedding(text: string): {
  vector: number[];
  concepts: string[];
  model: string;
} {
  const vector = new Array<number>(EMBEDDING_DIMENSIONS).fill(0);
  // IMPORTANT: Keep \p{M} (Unicode combining marks) so Telugu and Devanagari vowel signs remain intact!
  const normalized = text.toLowerCase().replace(/[^\p{L}\p{M}\p{N}\s-]/gu, " ");
  const matchedConcepts: string[] = [];

  for (const concept of MULTILINGUAL_CONCEPTS) {
    let hitCount = 0;
    for (const term of concept.terms) {
      if (termMatchesNormalized(normalized, term)) {
        hitCount += 1;
      }
    }
    if (hitCount > 0) {
      matchedConcepts.push(concept.id);
      const boost = 2.6 + Math.min(hitCount, 4) * 0.45;
      // Spread smoothly across 4 concept dims for richer cosine geometry
      vector[concept.dim] += boost;
      vector[concept.dim + 1] += boost * 0.65;
      vector[concept.dim + 2] += boost * 0.35;
      vector[concept.dim + 3] += boost * 0.2;
    }
  }

  // Token + character trigram hashing into dimensions 64..255 (excluding generic stop-words)
  const tokens = normalized
    .split(/\s+/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 2 && !STOP_WORDS.has(t));

  for (const token of tokens) {
    const slot = 64 + (fnv1aHash(token) % (EMBEDDING_DIMENSIONS - 64));
    vector[slot] += 0.9;

    if (token.length >= 4) {
      for (let i = 0; i <= token.length - 3; i++) {
        const tri = token.slice(i, i + 3);
        const triSlot = 64 + (fnv1aHash(tri) % (EMBEDDING_DIMENSIONS - 64));
        vector[triSlot] += 0.25;
      }
    }
  }

  // L2 Normalize
  let normSq = 0;
  for (let i = 0; i < vector.length; i++) {
    normSq += vector[i] * vector[i];
  }
  const norm = Math.sqrt(normSq);
  if (norm > 0) {
    for (let i = 0; i < vector.length; i++) {
      vector[i] = Number((vector[i] / norm).toFixed(6));
    }
  }

  return {
    vector,
    concepts: matchedConcepts,
    model: ACTIVE_EMBEDDING_MODEL,
  };
}

export function cosineSimilarity(a: number[], b: number[]): number {
  if (!a.length || a.length !== b.length) return 0;
  let dot = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
  }
  return Math.max(0, Math.min(1, dot));
}
