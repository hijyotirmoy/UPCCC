import { BeneficiaryRecord } from "./types";
import { normalizeReasonForNotAvailing } from "./dataNormalizer";

export const ALL_14_AGENTS = [
  "Ananya Sharma",
  "Bikash Gogoi",
  "Deepak Gupta",
  "Jitu Saikia",
  "Kavita Baruah",
  "Manish Das",
  "Pooja Phukan",
  "Pranjal Bora",
  "Priya Roy",
  "Rahul Verma",
  "Rupali Dutta",
  "Sneha Sonowal",
  "Sunita Kalita",
  "Vikram Patel",
];

const DISTRICTS = [
  "Tinsukia",
  "Dibrugarh",
  "Sivasagar",
  "Jorhat",
  "Golaghat",
  "Nagaon",
  "Guwahati",
];

const FIRST_NAMES = [
  "Bhaben", "Dipen", "Pranab", "Jonali", "Mina", "Dhiren", "Parag", "Ranjit",
  "Anjali", "Bishnu", "Diganta", "Monika", "Hemanta", "Nabanita", "Utpal", "Rumi",
  "Mukesh", "Shashi", "Ashok", "Suman", "Vikas", "Rekha", "Ajay", "Shobha",
  "Sanjay", "Sarita", "Pramod", "Kusum", "Vinod", "Manju", "Prakash", "Seema"
];

const LAST_NAMES = [
  "Gogoi", "Saikia", "Bora", "Phukan", "Baruah", "Dutta", "Sonowal", "Kalita",
  "Das", "Chakraborty", "Sharma", "Moran", "Mout", "Chetia", "Hazarika", "Devi"
];

const SURVEY_DATES_SLOTS = [
  "Monday, Sep 1 (10:00 AM)",
  "Tuesday, Sep 2 (09:30 AM)",
  "Wednesday, Sep 3 (11:00 AM)",
  "Thursday, Sep 4 (10:30 AM)",
  "Friday, Sep 5 (09:00 AM)",
  "Monday, Sep 8 (11:30 AM)",
  "Tuesday, Sep 9 (10:00 AM)",
  "Wednesday, Sep 10 (09:30 AM)",
  "Thursday, Sep 11 (10:00 AM)",
  "Friday, Sep 12 (11:00 AM)",
];

const RAW_REASONS = [
  "Long distance from Tinsukia tea garden estate, no direct bus",
  "Cannot get leave from tea factory shift duty on weekdays",
  "Already got checkup done at local Civil Hospital last week",
  "Husband is daily wage earner, cannot spare travel expenses",
  "Nobody at home to look after children and elderly parents",
  "Out of station for family function in Lakhimpur",
  "Health condition is fine right now, feeling healthy",
  "Fear of blood test needles and hospital procedures",
  "Timing 9 AM to 12 PM clashes with factory morning shift",
  "Too far away, transport fare is high from remote block",
  "Consulted private physician in Margherita and taking medicines",
  "Not interested in preventive screening at this time",
];

function generateRealisticSampleRecords(count: number = 420): BeneficiaryRecord[] {
  const records: BeneficiaryRecord[] = [];
  const baseDate = new Date("2026-08-01");

  for (let i = 1; i <= count; i++) {
    const agent = ALL_14_AGENTS[i % ALL_14_AGENTS.length];
    const district = DISTRICTS[(i * 3 + 2) % DISTRICTS.length];
    const firstName = FIRST_NAMES[(i * 7) % FIRST_NAMES.length];
    const lastName = LAST_NAMES[(i * 5) % LAST_NAMES.length];
    const fullName = `${firstName} ${lastName}`;
    const phone = `+91 94${Math.floor(10000000 + ((i * 9876543) % 90000000))}`;
    
    const dayOffset = (i * 7) % 30;
    const callDateObj = new Date(baseDate.getTime() + dayOffset * 24 * 60 * 60 * 1000);
    const callDate = callDateObj.toISOString().split("T")[0];

    const statusRoll = (i * 13) % 100;
    let callStatus: BeneficiaryRecord["callStatus"] = "Connected";
    let willingness: BeneficiaryRecord["willingness"] = "No";
    let slotConfirmed: BeneficiaryRecord["slotConfirmed"] = "Not Confirmed";
    let slotDateStr: string = "";
    let rawReason: string | undefined = undefined;
    let callDurationSeconds = 0;

    if (statusRoll < 72) {
      // Connected
      callStatus = "Connected";
      callDurationSeconds = 65 + ((i * 37) % 320);

      const willingRoll = (i * 17) % 100;
      if (willingRoll < 55) {
        willingness = "Yes";
        const slotRoll = (i * 19) % 100;
        if (slotRoll < 76) {
          slotConfirmed = "Confirmed";
          slotDateStr = SURVEY_DATES_SLOTS[(i * 3) % SURVEY_DATES_SLOTS.length];
        } else if (slotRoll < 90) {
          slotConfirmed = "Pending";
          slotDateStr = "Tentative next week";
        } else {
          slotConfirmed = "Declined";
          rawReason = RAW_REASONS[(i * 2) % RAW_REASONS.length];
        }
      } else if (willingRoll < 70) {
        willingness = "Callback Later";
        slotConfirmed = "Pending";
      } else {
        willingness = "No";
        slotConfirmed = "Not Confirmed";
        rawReason = RAW_REASONS[i % RAW_REASONS.length];
      }
    } else if (statusRoll < 82) {
      callStatus = "Not Reachable";
      callDurationSeconds = 12 + ((i * 3) % 15);
    } else if (statusRoll < 91) {
      callStatus = "Switched Off";
      callDurationSeconds = 8 + ((i * 2) % 10);
    } else if (statusRoll < 96) {
      callStatus = "Busy";
      callDurationSeconds = 15 + ((i * 4) % 20);
    } else {
      callStatus = "Call Disconnected";
      callDurationSeconds = 25 + ((i * 5) % 30);
    }

    const age = 24 + ((i * 11) % 52);
    const gender = (i % 2 === 0) ? "Female" : "Male";
    const normalizedReason = normalizeReasonForNotAvailing(rawReason);

    // Exact Tinsukia Survey Excel Row
    const rawRow = {
      "Agent Name": agent,
      "IP Name": fullName,
      "Contact Number": phone,
      "Call Status": callStatus,
      "Would you be interested in visiting ESIC Hospital, Tinsukia for this free preventive check-up?": willingness,
      "If Yes, The desk is open Mon–Fri, 9 AM–12 PM. Which Date/day this week or next suits you best?": slotDateStr || (willingness === "Yes" ? "Confirmed" : "-"),
      "If Not interested, May I know the reason for not taking advantage of this free check-up?": rawReason || "-",
      "District": district,
      "Call Date": callDate,
      "Talktime (Seconds)": callDurationSeconds,
      "Assigned Hospital": "ESIC Hospital, Tinsukia",
      "Age": age,
      "Gender": gender,
      "Remarks": slotConfirmed === "Confirmed" ? `Booked for ${slotDateStr}` : undefined,
    };

    records.push({
      id: `ben-${1000 + i}`,
      beneficiaryName: fullName,
      phone,
      agentName: agent,
      callStatus,
      willingness,
      slotConfirmed,
      preferredSlotDate: slotDateStr || undefined,
      callDate,
      callDurationSeconds,
      reasonForNotAvailing: rawReason,
      normalizedReason,
      age,
      gender,
      district,
      hospitalLocation: "ESIC Hospital, Tinsukia",
      remarks: slotConfirmed === "Confirmed" ? `Booked for ${slotDateStr}` : undefined,
      uploadId: "tinsukia-esic-survey-2026",
      createdAt: callDateObj.getTime() + (i * 10000),
      rawRow,
    });
  }

  return records;
}

export const SAMPLE_BENEFICIARY_DATA: BeneficiaryRecord[] = generateRealisticSampleRecords(420);

export const SAMPLE_DATASET_META = {
  id: "tinsukia-esic-survey-2026",
  fileName: "Tinsukia_ESIC_Hospital_Beneficiary_Survey_Aug2026.xlsx",
  fileSize: 184520,
  uploadedAt: Date.now() - 3600000 * 24,
  totalRecords: SAMPLE_BENEFICIARY_DATA.length,
  connectedCount: SAMPLE_BENEFICIARY_DATA.filter((r) => r.callStatus === "Connected").length,
  willingCount: SAMPLE_BENEFICIARY_DATA.filter((r) => r.willingness === "Yes").length,
  slotConfirmedCount: SAMPLE_BENEFICIARY_DATA.filter((r) => r.slotConfirmed === "Confirmed").length,
  notInterestedCount: SAMPLE_BENEFICIARY_DATA.filter((r) => r.willingness === "No").length,
  agentCount: ALL_14_AGENTS.length,
  status: "processed" as const,
  rawHeaders: [
    "Agent Name",
    "IP Name",
    "Contact Number",
    "Call Status",
    "Would you be interested in visiting ESIC Hospital, Tinsukia for this free preventive check-up?",
    "If Yes, The desk is open Mon–Fri, 9 AM–12 PM. Which Date/day this week or next suits you best?",
    "If Not interested, May I know the reason for not taking advantage of this free check-up?",
    "District",
    "Call Date",
    "Talktime (Seconds)",
    "Assigned Hospital",
    "Age",
    "Gender",
    "Remarks",
  ],
};
