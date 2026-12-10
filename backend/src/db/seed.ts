import "dotenv/config";
import { eq, count } from "drizzle-orm";
import { db } from "./index";
import {
  users,
  households,
  patients,
  visits,
  followUps,
  facilities,
  referrals,
  safetyRules,
  safetyAlerts,
  safetyAuditLogs,
  protocolDocuments,
  type UserRole,
  type SupportedLanguage,
} from "./schema";
import { hashPassword } from "../lib/auth";
import { computeContentHash, indexProtocolDocument } from "../lib/rag/processor";

let seededPromise: Promise<void> | null = null;

/**
 * Repeatable, idempotent, non-destructive seed initializer.
 * Checks if synthetic demo seed records exist before inserting, preserving all existing data.
 */
export async function ensureSeeded(): Promise<void> {
  if (seededPromise) return seededPromise;
  seededPromise = runSeedInternal().catch((err) => {
    seededPromise = null;
    throw err;
  });
  return seededPromise;
}

async function runSeedInternal(): Promise<void> {
  const [{ value: userCount }] = await db.select({ value: count() }).from(users);

  // 1. Ensure Demo Users
  const demoUsers: Array<{
    email: string;
    name: string;
    role: UserRole;
    assignedArea: string;
    preferredLanguage: SupportedLanguage;
  }> = [
    {
      email: "asha@arogyasathi.demo",
      name: "Lakshmi Devi (Synthetic ASHA)",
      role: "health_worker",
      assignedArea: "Nalgonda Rural Cluster - Sector 4",
      preferredLanguage: "te",
    },
    {
      email: "worker2@arogyasathi.demo",
      name: "Sunita Kumari (Synthetic ANM)",
      role: "health_worker",
      assignedArea: "Warangal East Block - Sector 2",
      preferredLanguage: "hi",
    },
    {
      email: "supervisor@arogyasathi.demo",
      name: "Dr. Rajesh Rao (Synthetic Supervisor)",
      role: "supervisor",
      assignedArea: "District Health Monitoring Unit",
      preferredLanguage: "en",
    },
    {
      email: "reviewer@arogyasathi.demo",
      name: "Dr. Meena Nair (Synthetic Protocol Reviewer)",
      role: "protocol_reviewer",
      assignedArea: "Clinical Governance Committee (Demo)",
      preferredLanguage: "en",
    },
    {
      email: "admin@arogyasathi.demo",
      name: "Kiran Verma (Synthetic Admin)",
      role: "admin",
      assignedArea: "State Program Office (Demo)",
      preferredLanguage: "en",
    },
  ];

  const defaultPassHash = hashPassword("DemoPass123!");
  for (const u of demoUsers) {
    await db
      .insert(users)
      .values({
        ...u,
        passwordHash: defaultPassHash,
      })
      .onConflictDoNothing({ target: users.email });
  }

  const allUsers = await db.select().from(users);
  const asha = allUsers.find((u) => u.email === "asha@arogyasathi.demo") || allUsers[0];
  const worker2 = allUsers.find((u) => u.email === "worker2@arogyasathi.demo") || asha;
  const supervisor = allUsers.find((u) => u.email === "supervisor@arogyasathi.demo") || asha;
  const reviewer = allUsers.find((u) => u.email === "reviewer@arogyasathi.demo") || supervisor;

  // 2. Ensure Deterministic Synthetic Demo Safety Rules
  const demoRules = [
    {
      ruleCode: "DEMO-SAFE-001",
      name: "Severe Maternal Danger Indicators (Demo Rule)",
      description:
        "SYNTHETIC DEMO RULE — NOT FOR CLINICAL USE. Flags reports of vaginal bleeding, convulsions, or unconsciousness for immediate emergency escalation.",
      severity: "emergency_concern" as const,
      category: "maternal",
      conditionJson: {
        symptomKeywords: [
          "vaginal bleeding",
          "heavy bleeding",
          "convulsion",
          "seizure",
          "unconscious",
          "రక్తస్రావం",
          "మూర్ఛ",
          "స్పృహ కోల్పోవడం",
          "रक्तस्राव",
          "दौरे",
          "बेहोशी",
        ],
      },
      recommendedActionEn:
        "SYNTHETIC DEMO GUIDANCE: Do not delay for AI review. Arrange immediate emergency transfer to the nearest 24x7 facility and notify your supervisor.",
      recommendedActionTe:
        "సింథటిక్ డెమో సూచన: AI ప్రాసెసింగ్ కోసం ఆలస్యం చేయవద్దు. వెంటనే సమీప 24x7 ఆసుపత్రికి అత్యవసర బదిలీ ఏర్పాటు చేసి సూపర్‌వైజర్‌కు తెలియజేయండి.",
      recommendedActionHi:
        "सिंथेटिक डेमो मार्गदर्शन: AI प्रतीक्षा न करें। तुरंत निकटतम 24x7 स्वास्थ्य केंद्र में आपातकालीन रेफरल की व्यवस्था करें और पर्यवेक्षक को सूचित करें।",
      isSyntheticDemo: true,
      approved: true,
      version: "1.0-demo",
    },
    {
      ruleCode: "DEMO-SAFE-002",
      name: "Critical Oxygen Saturation Indicator (Demo Rule)",
      description:
        "SYNTHETIC DEMO RULE — NOT FOR CLINICAL USE. Triggers emergency concern when demo SpO2 reading is <= 92% or severe breathing difficulty is logged.",
      severity: "emergency_concern" as const,
      category: "respiratory",
      conditionJson: {
        vitalField: "spo2" as const,
        operator: "lte" as const,
        threshold: 92,
        symptomKeywords: [
          "chest indrawing",
          "gasping",
          "severe breathing difficulty",
          "శ్వాస తీసుకోవడంలో తీవ్ర ఇబ్బంది",
          "सांस लेने में गंभीर तकलीफ",
        ],
      },
      recommendedActionEn:
        "SYNTHETIC DEMO GUIDANCE: Flag as Emergency Concern, escalate immediately to supervising officer, and initiate facility referral without delay.",
      recommendedActionTe:
        "సింథటిక్ డెమో సూచన: అత్యవసర హెచ్చరికగా గుర్తించి, వెంటనే సూపర్‌వైజర్‌కు తెలియజేసి ఆసుపత్రికి రిఫర్ చేయండి.",
      recommendedActionHi:
        "सिंथेटिक डेमो मार्गदर्शन: आपातकालीन चेतावनी के रूप में चिह्नित करें और बिना देरी किए उच्च केंद्र में रेफर करें।",
      isSyntheticDemo: true,
      approved: true,
      version: "1.0-demo",
    },
    {
      ruleCode: "DEMO-SAFE-003",
      name: "Elevated Blood Pressure Screen (Demo Rule)",
      description:
        "SYNTHETIC DEMO RULE — NOT FOR CLINICAL USE. Flags systolic BP >= 140 mmHg or severe headache/blurred vision for urgent medical officer assessment.",
      severity: "urgent_attention" as const,
      category: "maternal",
      conditionJson: {
        vitalField: "systolicBp" as const,
        operator: "gte" as const,
        threshold: 140,
        symptomKeywords: [
          "blurred vision",
          "severe headache",
          "మసక చూపు",
          "తీవ్ర తలనొప్పి",
          "धुंधला दिखना",
          "तेज सिरदर्द",
        ],
      },
      recommendedActionEn:
        "SYNTHETIC DEMO GUIDANCE: Urgent Attention required. Re-check vitals per local protocol, notify supervisor, and coordinate prompt PHC medical officer evaluation.",
      recommendedActionTe:
        "సింథటిక్ డెమో సూచన: తక్షణ శ్రద్ధ అవసరం. సూపర్‌వైజర్‌కు తెలియజేసి PHC వైద్య అధికారి పరిశీలన కోసం త్వరగా రిఫర్ చేయండి.",
      recommendedActionHi:
        "सिंथेटिक डेमो मार्गदर्शन: तत्काल ध्यान आवश्यक है। पर्यवेक्षक को सूचित करें और पीएचसी चिकित्सा अधिकारी से शीघ्र जांच कराएं।",
      isSyntheticDemo: true,
      approved: true,
      version: "1.0-demo",
    },
    {
      ruleCode: "DEMO-SAFE-004",
      name: "High Temperature Screening Flag (Demo Rule)",
      description:
        "SYNTHETIC DEMO RULE — NOT FOR CLINICAL USE. Flags temperature >= 38.5°C for urgent field triage and supervisor awareness.",
      severity: "urgent_attention" as const,
      category: "general",
      conditionJson: {
        vitalField: "temperatureC" as const,
        operator: "gte" as const,
        threshold: 38.5,
      },
      recommendedActionEn:
        "SYNTHETIC DEMO GUIDANCE: Urgent Attention. Document duration of fever, assess for danger signs, and schedule prompt PHC evaluation.",
      recommendedActionTe:
        "సింథటిక్ డెమో సూచన: తక్షణ శ్రద్ధ అవసరం. జ్వరం వ్యవధిని నమోదు చేసి, ప్రమాద సంకేతాలను తనిఖీ చేసి PHC పరీక్షకు పంపండి.",
      recommendedActionHi:
        "सिंथेटिक डेमो मार्गदर्शन: तत्काल ध्यान आवश्यक है। बुखार की अवधि दर्ज करें, खतरे के संकेतों की जांच करें और पीएचसी पर मूल्यांकन कराएं।",
      isSyntheticDemo: true,
      approved: true,
      version: "1.0-demo",
    },
    {
      ruleCode: "DEMO-SAFE-005",
      name: "Childhood Dehydration / Loose Stools Review (Demo Rule)",
      description:
        "SYNTHETIC DEMO RULE — NOT FOR CLINICAL USE. Prompts review-required check when diarrhea or dehydration indicators are noted.",
      severity: "review_required" as const,
      category: "pediatric",
      conditionJson: {
        symptomKeywords: [
          "diarrhea",
          "loose stools",
          "dehydration",
          "sunken eyes",
          "విరేచనాలు",
          "నీళ్ల విరేచనాలు",
          "दस्त",
          "निर्जलीकरण",
        ],
      },
      recommendedActionEn:
        "SYNTHETIC DEMO GUIDANCE: Review Required. Consult approved dehydration protocol, document fluid intake status, and arrange supervisor follow-up.",
      recommendedActionTe:
        "సింథటిక్ డెమో సూచన: సమీక్ష అవసరం. ఆమోదించబడిన డీహైడ్రేషన్ ప్రోటోకాల్ పరిశీలించి, ద్రవాల సేవన స్థితిని నమోదు చేయండి.",
      recommendedActionHi:
        "सिंथेटिक डेमो मार्गदर्शन: समीक्षा आवश्यक है। स्वीकृत निर्जलीकरण प्रोटोकॉल देखें और फॉलो-अप दर्ज करें।",
      isSyntheticDemo: true,
      approved: true,
      version: "1.0-demo",
    },
    {
      ruleCode: "DEMO-SAFE-006",
      name: "Routine Preventive Counseling Reminder (Demo Rule)",
      description:
        "SYNTHETIC DEMO RULE — NOT FOR CLINICAL USE. Informational alert when fatigue, mild cough, or immunization reminder keywords are logged.",
      severity: "informational" as const,
      category: "preventive",
      conditionJson: {
        symptomKeywords: [
          "fatigue",
          "mild cough",
          "missed vaccine",
          "immunization due",
          "అలసట",
          "టీకా",
          "थकान",
          "टीकाकरण",
        ],
      },
      recommendedActionEn:
        "SYNTHETIC DEMO GUIDANCE: Informational flag. Schedule routine follow-up and provide approved preventive counseling.",
      recommendedActionTe:
        "సింథటిక్ డెమో సూచన: సమాచార హెచ్చరిక. సాధారణ ఫాలో-అప్ షెడ్యూల్ చేసి నివారణ అవగాహన అందించండి.",
      recommendedActionHi:
        "सिंथेटिक डेमो मार्गदर्शन: सूचनात्मक संकेत। नियमित फॉलो-अप निर्धारित करें और निवारक परामर्श दें।",
      isSyntheticDemo: true,
      approved: true,
      version: "1.0-demo",
    },
  ];

  for (const r of demoRules) {
    await db
      .insert(safetyRules)
      .values(r)
      .onConflictDoNothing({ target: safetyRules.ruleCode });
  }

  // 3. Ensure Facilities Directory
  const [{ value: facilityCount }] = await db.select({ value: count() }).from(facilities);
  if (facilityCount === 0) {
    await db.insert(facilities).values([
      {
        name: "Nalgonda Rural Primary Health Centre (Demo PHC)",
        facilityType: "PHC",
        district: "Nalgonda (Synthetic)",
        address: "Main Panchayat Road, Sector 4",
        phone: "DEMO-PHC-001 (Synthetic)",
        distanceKm: 4.2,
        servicesJson: ["Antenatal Care", "Immunization", "ORS Corner", "Basic Lab", "24x7 Delivery"],
        hasAmbulance: true,
        has24x7Emergency: true,
      },
      {
        name: "Miryalaguda Community Health Centre (Demo CHC)",
        facilityType: "CHC",
        district: "Nalgonda (Synthetic)",
        address: "Block Headquarters Junction",
        phone: "DEMO-CHC-002 (Synthetic)",
        distanceKm: 14.5,
        servicesJson: ["Emergency Triage", "Obstetric Care", "Pediatric Stabilization", "Oxygen Support"],
        hasAmbulance: true,
        has24x7Emergency: true,
      },
      {
        name: "District General Hospital (Demo Referral Hub)",
        facilityType: "District Hospital",
        district: "Nalgonda (Synthetic)",
        address: "Civil Hospital Campus, District Center",
        phone: "DEMO-DGH-003 (Synthetic)",
        distanceKm: 29.0,
        servicesJson: ["NICU", "Blood Storage", "Emergency Surgery", "Specialist Care", "ICU"],
        hasAmbulance: true,
        has24x7Emergency: true,
      },
      {
        name: "Kothagudem Health Sub-Center (Demo HSC)",
        facilityType: "Sub-Center",
        district: "Warangal East (Synthetic)",
        address: "Village Anganwadi Complex",
        phone: "DEMO-HSC-004 (Synthetic)",
        distanceKm: 1.8,
        servicesJson: ["Immunization", "ANC Screening", "Growth Monitoring", "BP Check"],
        hasAmbulance: false,
        has24x7Emergency: false,
      },
      {
        name: "Suryapet Maternal & Child Care Home (Demo)",
        facilityType: "Maternity Home",
        district: "Suryapet (Synthetic)",
        address: "Station Road, East Wing",
        phone: "DEMO-MCH-005 (Synthetic)",
        distanceKm: 18.0,
        servicesJson: ["High-Risk Pregnancy Care", "Postnatal Care", "Newborn Stabilization"],
        hasAmbulance: true,
        has24x7Emergency: true,
      },
    ]);
  }

  // 4. Ensure Synthetic Households, Patients, Visits, Follow-ups, Referrals, Alerts (only on fresh DB)
  if (userCount === 0) {
    const allFacilities = await db.select().from(facilities);
    const phc = allFacilities[0];
    const chc = allFacilities[1] || phc;

    const insertedHouseholds = await db
      .insert(households)
      .values([
        {
          householdCode: "HH-DEMO-101",
          headName: "Ramesh Goud (Synthetic)",
          village: "Chintapally",
          ward: "Ward 2",
          address: "House 2-14, Near Primary School, Chintapally",
          phone: "90000-00101",
          assignedWorkerId: asha.id,
          riskCategory: "high",
          waterSource: "Borewell",
          notes: "Expectant mother in third trimester; periodic BP monitoring scheduled.",
        },
        {
          householdCode: "HH-DEMO-102",
          headName: "Venkatesh Reddy (Synthetic)",
          village: "Chintapally",
          ward: "Ward 4",
          address: "House 4-08, Temple Street, Chintapally",
          phone: "90000-00102",
          assignedWorkerId: asha.id,
          riskCategory: "moderate",
          waterSource: "Piped Water",
          notes: "Infant due for 14-week immunization review.",
        },
        {
          householdCode: "HH-DEMO-103",
          headName: "Mohammed Salim (Synthetic)",
          village: "Peddavoora",
          ward: "Ward 1",
          address: "House 1-22, Market Lane, Peddavoora",
          phone: "90000-00103",
          assignedWorkerId: asha.id,
          riskCategory: "moderate",
          waterSource: "Community Tap",
          notes: "Child recovering from mild diarrhea episode; hydration counseling provided.",
        },
        {
          householdCode: "HH-DEMO-104",
          headName: "Prakash Yadav (Synthetic)",
          village: "Narsampet",
          ward: "Ward 3",
          address: "House 3-11, Canal Road, Narsampet",
          phone: "90000-00104",
          assignedWorkerId: worker2.id,
          riskCategory: "low",
          waterSource: "Piped Water",
          notes: "Routine senior citizen blood pressure tracking.",
        },
        {
          householdCode: "HH-DEMO-105",
          headName: "Srinivas Naik (Synthetic)",
          village: "Devarakonda",
          ward: "Ward 5",
          address: "House 5-03, Hill Colony, Devarakonda",
          phone: "90000-00105",
          assignedWorkerId: worker2.id,
          riskCategory: "high",
          waterSource: "Hand Pump",
          notes: "Postnatal mother and newborn requiring day-7 home visit.",
        },
      ])
      .returning();

    const insertedPatients = await db
      .insert(patients)
      .values([
        {
          patientCode: "PAT-DEMO-001",
          householdId: insertedHouseholds[0].id,
          fullName: "Anitha Devi (Synthetic)",
          age: 26,
          gender: "female",
          phone: "90000-00101",
          category: "maternal",
          bloodGroup: "B+",
          riskLevel: "high",
          knownConditions: "Third trimester pregnancy; prior mild anemia",
          preferredLanguage: "te",
        },
        {
          patientCode: "PAT-DEMO-002",
          householdId: insertedHouseholds[1].id,
          fullName: "Baby Aarav Reddy (Synthetic)",
          age: 1,
          gender: "male",
          phone: "90000-00102",
          category: "pediatric",
          bloodGroup: "O+",
          riskLevel: "moderate",
          knownConditions: "Due for immunization follow-up",
          preferredLanguage: "te",
        },
        {
          patientCode: "PAT-DEMO-003",
          householdId: insertedHouseholds[2].id,
          fullName: "Zoya Begum (Synthetic)",
          age: 3,
          gender: "female",
          phone: "90000-00103",
          category: "pediatric",
          bloodGroup: "A+",
          riskLevel: "moderate",
          knownConditions: "Recent watery stools — ORS hydration tracking",
          preferredLanguage: "hi",
        },
        {
          patientCode: "PAT-DEMO-004",
          householdId: insertedHouseholds[3].id,
          fullName: "Narayana Rao (Synthetic)",
          age: 64,
          gender: "male",
          phone: "90000-00104",
          category: "elderly",
          bloodGroup: "O+",
          riskLevel: "moderate",
          knownConditions: "Tracked hypertension history",
          preferredLanguage: "te",
        },
        {
          patientCode: "PAT-DEMO-005",
          householdId: insertedHouseholds[4].id,
          fullName: "Kavitha Naik (Synthetic)",
          age: 23,
          gender: "female",
          phone: "90000-00105",
          category: "maternal",
          bloodGroup: "AB+",
          riskLevel: "high",
          knownConditions: "Postnatal Day 6; newborn warmth monitoring",
          preferredLanguage: "hi",
        },
        {
          patientCode: "PAT-DEMO-006",
          householdId: insertedHouseholds[0].id,
          fullName: "Savithri Goud (Synthetic)",
          age: 58,
          gender: "female",
          phone: "90000-00101",
          category: "chronic",
          bloodGroup: "B+",
          riskLevel: "low",
          knownConditions: "Routine blood sugar screening",
          preferredLanguage: "te",
        },
      ])
      .returning();

    const now = Date.now();
    const dayMs = 24 * 60 * 60 * 1000;

    const insertedVisits = await db
      .insert(visits)
      .values([
        {
          patientId: insertedPatients[0].id,
          householdId: insertedHouseholds[0].id,
          workerId: asha.id,
          visitType: "antenatal",
          status: "completed",
          scheduledAt: new Date(now - 2 * dayMs),
          completedAt: new Date(now - 2 * dayMs + 3600000),
          vitalsJson: {
            temperatureC: 36.9,
            systolicBp: 144,
            diastolicBp: 92,
            pulseBpm: 88,
            spo2: 98,
            weightKg: 61,
          },
          symptomsText: "Mild headache reported during routine ANC visit.",
          notes: "Flagged elevated BP synthetic demo alert; coordinated PHC medical officer check.",
        },
        {
          patientId: insertedPatients[2].id,
          householdId: insertedHouseholds[2].id,
          workerId: asha.id,
          visitType: "follow_up",
          status: "completed",
          scheduledAt: new Date(now - dayMs),
          completedAt: new Date(now - dayMs + 2400000),
          vitalsJson: {
            temperatureC: 37.6,
            pulseBpm: 112,
            spo2: 98,
            weightKg: 13.4,
          },
          symptomsText: "Loose stools improving after ORS hydration counseling.",
          notes: "Mother demonstrated clean water preparation; child alert and drinking fluids.",
        },
        {
          patientId: insertedPatients[4].id,
          householdId: insertedHouseholds[4].id,
          workerId: worker2.id,
          visitType: "postnatal",
          status: "scheduled",
          scheduledAt: new Date(now + dayMs),
          vitalsJson: {},
          symptomsText: "",
          notes: "Day 7 postnatal home visit & newborn warmth/breastfeeding check.",
        },
        {
          patientId: insertedPatients[1].id,
          householdId: insertedHouseholds[1].id,
          workerId: asha.id,
          visitType: "immunization",
          status: "scheduled",
          scheduledAt: new Date(now + 2 * dayMs),
          vitalsJson: {},
          symptomsText: "",
          notes: "Verify vaccination card and counsel caregiver for upcoming PHC clinic session.",
        },
        {
          patientId: insertedPatients[3].id,
          householdId: insertedHouseholds[3].id,
          workerId: worker2.id,
          visitType: "general_checkup",
          status: "completed",
          scheduledAt: new Date(now - 4 * dayMs),
          completedAt: new Date(now - 4 * dayMs + 1800000),
          vitalsJson: {
            temperatureC: 36.7,
            systolicBp: 132,
            diastolicBp: 84,
            pulseBpm: 76,
            spo2: 97,
          },
          symptomsText: "No acute complaints; mild fatigue.",
          notes: "Encouraged regular PHC review and salt moderation.",
        },
      ])
      .returning();

    await db.insert(followUps).values([
      {
        patientId: insertedPatients[0].id,
        visitId: insertedVisits[0].id,
        workerId: asha.id,
        title: "Repeat ANC Blood Pressure Check & PHC Confirmation",
        dueDate: new Date(now + dayMs),
        priority: "urgent",
        status: "pending",
        notes: "Verify PHC medical officer review completed after elevated BP demo flag.",
      },
      {
        patientId: insertedPatients[2].id,
        visitId: insertedVisits[1].id,
        workerId: asha.id,
        title: "48-Hour Pediatric Hydration & Diarrhea Recovery Check",
        dueDate: new Date(now + dayMs),
        priority: "high",
        status: "pending",
        notes: "Check feeding appetite, fluid intake, and ensure no danger signs.",
      },
      {
        patientId: insertedPatients[1].id,
        workerId: asha.id,
        title: "Immunization Clinic Reminder Call",
        dueDate: new Date(now - dayMs),
        priority: "medium",
        status: "overdue",
        notes: "Caregiver requested Telugu reminder before Wednesday session.",
      },
      {
        patientId: insertedPatients[3].id,
        visitId: insertedVisits[4].id,
        workerId: worker2.id,
        title: "Monthly BP Monitoring Follow-up",
        dueDate: new Date(now - 3 * dayMs),
        priority: "low",
        status: "completed",
        completedAt: new Date(now - 3 * dayMs),
        notes: "Completed during household visit.",
      },
    ]);

    if (phc) {
      await db.insert(referrals).values([
        {
          patientId: insertedPatients[0].id,
          visitId: insertedVisits[0].id,
          facilityId: phc.id,
          workerId: asha.id,
          urgency: "urgent",
          reason: "Elevated systolic BP (144/92) in third trimester ANC visit — medical officer review.",
          status: "accepted",
          transportArranged: true,
          outcomeNotes: "PHC duty officer notified; scheduled for same-day evaluation.",
        },
        {
          patientId: insertedPatients[4].id,
          facilityId: chc.id,
          workerId: worker2.id,
          urgency: "routine",
          reason: "Postnatal day-7 check and newborn weight assessment at CHC.",
          status: "pending",
          transportArranged: false,
          outcomeNotes: "Awaiting caregiver confirmation.",
        },
        {
          patientId: insertedPatients[2].id,
          visitId: insertedVisits[1].id,
          facilityId: phc.id,
          workerId: asha.id,
          urgency: "routine",
          reason: "Pediatric diarrhea recovery verification if symptoms persist.",
          status: "completed",
          transportArranged: false,
          outcomeNotes: "Child hydrated and stable; cleared for home follow-up.",
        },
      ]);
    }

    // Seed initial deterministic safety alerts & audit trail
    const allRules = await db.select().from(safetyRules);
    const bpRule = allRules.find((r) => r.ruleCode === "DEMO-SAFE-003");
    const diarrheaRule = allRules.find((r) => r.ruleCode === "DEMO-SAFE-005");

    if (bpRule) {
      const [alert1] = await db
        .insert(safetyAlerts)
        .values({
          patientId: insertedPatients[0].id,
          visitId: insertedVisits[0].id,
          ruleId: bpRule.id,
          ruleCode: bpRule.ruleCode,
          severity: "urgent_attention",
          title: `[SYNTHETIC DEMO] ${bpRule.name}`,
          details:
            "systolicBp (144) gte demo threshold 140. Guidance: Coordinate prompt PHC medical officer evaluation. (SYNTHETIC DEMO RULE — NOT FOR CLINICAL USE)",
          triggerSnapshotJson: { systolicBp: 144, diastolicBp: 92, visitType: "antenatal" },
          status: "escalated",
          createdById: asha.id,
          reviewedById: supervisor.id,
          escalatedTo: "Nalgonda Rural PHC Medical Officer",
          reviewNotes: "Reviewed by supervisor; PHC referral confirmed.",
        })
        .returning();

      await db.insert(safetyAuditLogs).values([
        {
          alertId: alert1.id,
          actorId: asha.id,
          action: "created",
          details: "Deterministic rule DEMO-SAFE-003 triggered during ANC visit.",
        },
        {
          alertId: alert1.id,
          actorId: supervisor.id,
          action: "escalated",
          details: "Escalated to Nalgonda Rural PHC Medical Officer for same-day evaluation.",
        },
      ]);
    }

    if (diarrheaRule) {
      const [alert2] = await db
        .insert(safetyAlerts)
        .values({
          patientId: insertedPatients[2].id,
          visitId: insertedVisits[1].id,
          ruleId: diarrheaRule.id,
          ruleCode: diarrheaRule.ruleCode,
          severity: "review_required",
          title: `[SYNTHETIC DEMO] ${diarrheaRule.name}`,
          details:
            'Matched indicator: "loose stools". Guidance: Consult approved dehydration protocol and monitor fluid intake. (SYNTHETIC DEMO RULE — NOT FOR CLINICAL USE)',
          triggerSnapshotJson: { symptomsText: "Loose stools improving after ORS counseling" },
          status: "open",
          createdById: asha.id,
        })
        .returning();

      await db.insert(safetyAuditLogs).values({
        alertId: alert2.id,
        actorId: asha.id,
        action: "created",
        details: "Deterministic rule DEMO-SAFE-005 triggered during pediatric follow-up.",
      });
    }
  }

  // 5. Ensure Approved & Unapproved Synthetic Demo Knowledge Base Protocols
  const seedDocs = [
    {
      title: "Maternal Antenatal Care & Danger Signs Field Guide (Synthetic Demo)",
      filename: "maternal-anc-danger-signs-demo.md",
      mimeType: "text/markdown",
      language: "en" as const,
      category: "maternal_health",
      version: "2.1-demo",
      approvalStatus: "approved" as const,
      reviewNotes: "Approved synthetic demo protocol for hackathon multilingual RAG testing.",
      rawText: [
        "MATERNAL ANTENATAL CARE (ANC) SCHEDULE — SYNTHETIC DEMO PROTOCOL (NOT FOR CLINICAL USE)\n" +
          "Frontline health workers should encourage expectant mothers to register pregnancy early and attend regular antenatal check-ups at the Sub-Center or Primary Health Centre (PHC).\n" +
          "Core preventive counseling during ANC home visits includes checking maternal blood pressure records, reviewing iron and folic acid supplement adherence per local medical officer advice, promoting balanced nutritious meals, and ensuring clean drinking water and rest.\n" +
          "Always document the expected delivery plan, identified nearest 24x7 facility, and household transport preparedness in advance.",
        "MATERNAL EMERGENCY DANGER SIGNS — IMMEDIATE ESCALATION\n" +
          "Frontline workers must immediately recognize key maternal danger signs during pregnancy and postnatal care:\n" +
          "1. Vaginal bleeding or heavy bleeding at any stage of pregnancy or after delivery.\n" +
          "2. Severe headache accompanied by blurred vision or sudden swelling of face and hands (pre-eclampsia warning signs).\n" +
          "3. Convulsions, fits, or loss of consciousness.\n" +
          "4. High fever, severe abdominal pain, or reduced fetal movement.\n" +
          "5. Fast or difficult breathing and severe pallor or exhaustion.\n" +
          "Action: Never delay emergency referral while waiting for AI or network sync. Immediately alert the supervising officer and arrange urgent transfer to the nearest 24x7 PHC/CHC or District Hospital.",
        "POSTNATAL HOME VISITS & REFERRAL COORDINATION\n" +
          "After delivery, schedule structured postnatal home visits on Day 1, Day 3, Day 7, and Day 42 to monitor both mother and newborn.\n" +
          "When creating a facility referral, record patient identification, observed symptoms, recent vitals, transport arrangement status, and inform the receiving PHC or CHC facility so care begins promptly on arrival.",
      ].join("\n---PAGE---\n"),
    },
    {
      title: "Childhood Diarrhea, ORS & Dehydration Counseling Guide (Synthetic Demo)",
      filename: "childhood-diarrhea-ors-demo.md",
      mimeType: "text/markdown",
      language: "en" as const,
      category: "pediatric_health",
      version: "1.4-demo",
      approvalStatus: "approved" as const,
      reviewNotes: "Approved synthetic demo protocol for ORS & dehydration counseling.",
      rawText: [
        "CHILDHOOD DIARRHEA & ORAL REHYDRATION (ORS) — SYNTHETIC DEMO PROTOCOL (NOT FOR CLINICAL USE)\n" +
          "When a child experiences watery loose stools or diarrhea, preventing dehydration is the top frontline priority.\n" +
          "Counsel caregivers to wash hands thoroughly with soap and clean water before preparing Oral Rehydration Solution (ORS).\n" +
          "Prepare the ORS sachet strictly using clean, safe drinking water according to the official printed instructions on the approved ORS packet, and offer small, frequent sips using a clean cup and spoon.\n" +
          "Encourage caregivers to continue breastfeeding or age-appropriate feeding during recovery, and coordinate with the PHC/ANM for approved zinc supplementation counseling.",
        "DEHYDRATION DANGER SIGNS & HYGIENE PREVENTION\n" +
          "Refer the child urgently to the nearest PHC or CHC if any dehydration danger signs are observed:\n" +
          "- Child is unusually drowsy, lethargic, or difficult to wake.\n" +
          "- Sunken eyes, crying without tears, or very dry mouth.\n" +
          "- Unable to drink fluids or vomiting repeatedly.\n" +
          "- Blood in stool or persistent high fever.\n" +
          "Preventive community hygiene: Promote handwashing with soap after toilet use and before feeding, safe covered storage of boiled or clean drinking water, and clean sanitation practices.",
      ].join("\n---PAGE---\n"),
    },
    {
      title: "నవజాత శిశు సంరక్షణ మరియు టీకాల మార్గదర్శకం (Newborn Care & Immunization — Telugu Synthetic Demo)",
      filename: "newborn-care-immunization-te-demo.md",
      mimeType: "text/markdown",
      language: "te" as const,
      category: "newborn_immunization",
      version: "1.2-demo",
      approvalStatus: "approved" as const,
      reviewNotes:
        "Approved Telugu-language synthetic demo protocol to verify English-to-Telugu cross-language retrieval.",
      rawText: [
        "నవజాత శిశు సంరక్షణ మార్గదర్శకం (సింథటిక్ డెమో ప్రోటోకాల్ — వైద్య ధృవీకరణ కాదు)\n" +
          "నవజాత శిశువు పుట్టిన వెంటనే వెచ్చగా ఉంచడం చాలా ముఖ్యం. తల్లి చర్మానికి తగిలేలా కంగారూ మదర్ కేర్ (KMC) ద్వారా శిశువుకు వెచ్చదనం అందించాలి.\n" +
          "పుట్టిన మొదటి గంటలోనే తల్లిపాలు (కొలొస్ట్రమ్) ప్రారంభించి, మొదటి ఆరు నెలల పాటు కేవలం తల్లిపాలు మాత్రమే ఇవ్వాలని తల్లులకు అవగాహన కల్పించాలి.\n" +
          "శిశువు బొడ్డు తాడును శుభ్రంగా, పొడిగా ఉంచాలి మరియు అపరిశుభ్ర పదార్థాలు పూయకూడదు.\n" +
          "ప్రమాద సంకేతాలు: శిశువు పాలు తాగకపోవడం, వేగంగా శ్వాస తీసుకోవడం, చల్లగా పడిపోవడం లేదా జ్వరం ఉంటే వెంటనే PHC లేదా ఆసుపత్రికి రిఫర్ చేయాలి.",
        "శిశు టీకాల షెడ్యూల్ మరియు ఫాలో-అప్ (IMMUNIZATION SCHEDULE DEMO)\n" +
          "ఆరోగ్య కార్యకర్తలు ప్రతి శిశువు యొక్క టీకా కార్డును తనిఖీ చేసి, సమయానికి టీకాలు అందేలా కుటుంబాలకు గుర్తు చేయాలి.\n" +
          "పుట్టినప్పుడు, 6 వారాలు, 10 వారాలు, 14 వారాలు మరియు 9 నెలల దశలలో ప్రభుత్వ ప్రాథమిక ఆరోగ్య కేంద్రం (PHC) లేదా సబ్-సెంటర్‌లో BCG, OPV, పెంటావాలెంట్ మరియు మీజిల్స్ టీకాల షెడ్యూల్‌ను అనుసరించాలి.\n" +
          "టీకా వేయించుకున్న తర్వాత సాధారణ ఫాలో-అప్ సందర్శన నమోదు చేసి, ఏవైనా అసాధారణ లక్షణాలు ఉంటే వెంటనే సూపర్‌వైజర్‌కు తెలియజేయాలి.",
      ].join("\n---PAGE---\n"),
    },
    {
      title: "Fever, Malaria & Vector-Borne Illness Screening Checklist (Pending Review Demo)",
      filename: "fever-malaria-pending-review.md",
      mimeType: "text/markdown",
      language: "en" as const,
      category: "infectious_disease",
      version: "0.9-pending",
      approvalStatus: "pending_review" as const,
      reviewNotes: "Awaiting Protocol Reviewer approval — intentionally NOT indexed into trusted RAG.",
      rawText:
        "PENDING REVIEW — DO NOT USE FOR RAG ANSWERS UNTIL APPROVED.\n" +
        "This synthetic demo draft outlines community mosquito net promotion, stagnant water removal, and fever referral screening for malaria and dengue surveillance.",
    },
    {
      title: "Community Tuberculosis Symptom Screening Notes (Draft Demo)",
      filename: "tb-screening-draft.txt",
      mimeType: "text/plain",
      language: "en" as const,
      category: "chronic_infectious",
      version: "0.5-draft",
      approvalStatus: "draft" as const,
      reviewNotes: "Unapproved internal draft — must remain excluded from AI retrieval.",
      rawText:
        "UNAPPROVED DRAFT.\n" +
        "Screen community members with persistent cough lasting more than two weeks, night sweats, or unexplained weight loss for sputum evaluation at the designated PHC microscopy center.",
    },
  ];

  for (const item of seedDocs) {
    const contentHash = computeContentHash(item.rawText);
    const existing = await db
      .select()
      .from(protocolDocuments)
      .where(eq(protocolDocuments.contentHash, contentHash))
      .limit(1);

    let docId: number;
    if (existing.length === 0) {
      const [inserted] = await db
        .insert(protocolDocuments)
        .values({
          title: item.title,
          filename: item.filename,
          mimeType: item.mimeType,
          fileSizeBytes: Buffer.byteLength(item.rawText, "utf-8"),
          contentHash,
          language: item.language,
          category: item.category,
          version: item.version,
          approvalStatus: item.approvalStatus,
          reviewNotes: item.reviewNotes,
          uploadedById: reviewer.id,
          reviewedById: item.approvalStatus === "approved" ? reviewer.id : null,
          reviewedAt: item.approvalStatus === "approved" ? new Date() : null,
          pageCount: item.rawText.split("---PAGE---").length,
          rawText: item.rawText,
          translationMetadataJson: {
            originalLanguage: item.language,
            translations: {},
          },
        })
        .returning();
      docId = inserted.id;
    } else {
      docId = existing[0].id;
    }

    // Ensure approved docs are indexed and unapproved docs remain skipped_unapproved
    const current = await db
      .select()
      .from(protocolDocuments)
      .where(eq(protocolDocuments.id, docId))
      .limit(1);
    if (current[0]) {
      if (current[0].approvalStatus === "approved" && current[0].indexingStatus !== "indexed") {
        await indexProtocolDocument(docId);
      } else if (
        current[0].approvalStatus !== "approved" &&
        current[0].indexingStatus !== "skipped_unapproved"
      ) {
        await indexProtocolDocument(docId);
      }
    }
  }
}

// Allow direct CLI execution via `npx tsx src/db/seed.ts`
if (require.main === module) {
  ensureSeeded()
    .then(() => {
      console.log("ArogyaSathi AI synthetic demo database seeded successfully.");
      process.exit(0);
    })
    .catch((err) => {
      console.error("Seed error:", err);
      process.exit(1);
    });
}
