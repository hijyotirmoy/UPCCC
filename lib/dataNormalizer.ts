import { CallStatus, SlotConfirmedStatus, WillingnessStatus } from "./types";

export const CANONICAL_REASONS = {
  LEAVE_WORK: "Cannot get leave",
  OTHER: "Other",
  DISTANCE: "Long Distance",
  HEALTH_IMPROVED: "Feeling healthy / No need",
  OUT_OF_STATION: "Out of station / Migration",
  TRANSPORTATION: "Lack of transportation",
  NONE: "N/A",
} as const;

export type CanonicalReason = (typeof CANONICAL_REASONS)[keyof typeof CANONICAL_REASONS];

/**
 * Standardize free-text reason for not availing into high-level categories
 * Ignores "No", "NA", "-", and empty responses
 */
export function normalizeReasonForNotAvailing(rawReason?: string | null): CanonicalReason {
  if (!rawReason || typeof rawReason !== "string") {
    return CANONICAL_REASONS.NONE;
  }

  const text = rawReason.trim().toLowerCase();

  // 1. Filter out empty, punctuation, blanks, and numbers
  if (
    !text ||
    text === "-" ||
    text === "--" ||
    text === "---" ||
    text === "0" ||
    text === "1" ||
    text === "nil" ||
    text === "none" ||
    text === "null" ||
    text === "undefined" ||
    text === "false" ||
    text === "true" ||
    text === "." ||
    text === "?"
  ) {
    return CANONICAL_REASONS.NONE;
  }

  // 2. Strictly filter out any NA variations
  if (
    text === "na" ||
    text === "n/a" ||
    text === "n.a" ||
    text === "n.a." ||
    text === "na." ||
    text === "n/a." ||
    text === "na/na" ||
    text === "n/a / n/a" ||
    text.startsWith("na ") ||
    text.startsWith("n/a ") ||
    text.startsWith("n.a ") ||
    text.startsWith("na-") ||
    text.startsWith("n/a-") ||
    text.startsWith("na/") ||
    text.startsWith("n/a/") ||
    text.startsWith("na:") ||
    text.startsWith("n/a:") ||
    text.startsWith("na (") ||
    text.startsWith("n/a (") ||
    text.startsWith("not applicable") ||
    text.startsWith("not available") ||
    text === "not applicable" ||
    text === "not available"
  ) {
    return CANONICAL_REASONS.NONE;
  }

  // 3. Strictly filter out call dispositions and connection statuses
  if (
    text.includes("switched off") ||
    text.includes("power off") ||
    text.includes("not reachable") ||
    text.includes("unreachable") ||
    text.includes("out of coverage") ||
    text.includes("out of network") ||
    text.includes("network issue") ||
    text.includes("network error") ||
    text.includes("sim not working") ||
    text.includes("phone not working") ||
    text.includes("ringing") ||
    text.includes("busy") ||
    text.includes("waiting") ||
    text.includes("disconnected") ||
    text.includes("call disconnect") ||
    text.includes("call dropped") ||
    text.includes("call cut") ||
    text.includes("wrong number") ||
    text.includes("invalid number") ||
    text.includes("does not exist") ||
    text.includes("not answered") ||
    text.includes("not answering") ||
    text.includes("no answer") ||
    text.includes("no response") ||
    text.includes("not connected") ||
    text.includes("call not connected") ||
    text.includes("connected with ip") ||
    text.includes("call completed")
  ) {
    return CANONICAL_REASONS.NONE;
  }

  // 4. Strictly filter out standalone willingness, appointment, or placeholder answers (without a stated barrier)
  if (
    text === "yes" ||
    text === "no" ||
    text === "y" ||
    text === "n" ||
    text === "no." ||
    text === "no," ||
    text === "interested" ||
    text === "willing" ||
    text === "agreed" ||
    text === "ready" ||
    text === "not interested" ||
    text === "not willing" ||
    text === "refused" ||
    text === "declined" ||
    text === "not interested in availing" ||
    text === "not interested to visit" ||
    text === "undecided" ||
    text === "not decided" ||
    text === "not sure" ||
    text === "thinking" ||
    text === "confirm later" ||
    text === "confirm letter" ||
    text === "can confirm later" ||
    text === "can confirm" ||
    text === "call back" ||
    text === "callback" ||
    text === "call back later" ||
    text === "callback later" ||
    text === "call back for confirmation" ||
    text === "callback for confirmation" ||
    text === "confirmed" ||
    text === "slot confirmed" ||
    text === "booked" ||
    text === "no reason" ||
    text === "no reason given" ||
    text === "no specific reason"
  ) {
    return CANONICAL_REASONS.NONE;
  }

  // 1. Cannot get leave & Work / Factory shift conflict
  if (
    text.includes("leave") ||
    text.includes("chutti") ||
    text.includes("chhutti") ||
    text.includes("cant get leave") ||
    text.includes("cannot get leave") ||
    text.includes("no leave") ||
    text.includes("shift") ||
    text.includes("daily wage") ||
    text.includes("wage earner") ||
    text.includes("salary") ||
    text.includes("boss") ||
    text.includes("permission") ||
    text.includes("manager") ||
    /\b(duty|work|office|job|shift duty|factory|plant|working|at work|busy at work|at office)\b/.test(text)
  ) {
    return CANONICAL_REASONS.LEAVE_WORK;
  }

  // 2. Lack of transportation
  if (
    text.includes("lack of transport") ||
    text.includes("no transport") ||
    text.includes("no direct bus") ||
    text.includes("conveyance") ||
    text.includes("fare") ||
    text.includes("commute") ||
    /\b(transport|transportation|vehicle|vehicles|bus|buses|train|auto|rickshaw|tempo|fare|travel fare)\b/.test(text)
  ) {
    return CANONICAL_REASONS.TRANSPORTATION;
  }

  // 3. Long Distance & Location
  if (
    text.includes("long distance") ||
    text.includes("distance") ||
    text.includes("too far") ||
    text.includes("far away") ||
    /\b(far|remote|kilometer|kilometers|km|kms|location|long route)\b/.test(text)
  ) {
    return CANONICAL_REASONS.DISTANCE;
  }

  // 4. Out of station & Migration
  if (
    text.includes("out of station") ||
    text.includes("out of town") ||
    text.includes("migration") ||
    text.includes("migrated") ||
    text.includes("shifted") ||
    text.includes("relocated") ||
    text.includes("native") ||
    text.includes("village") ||
    text.includes("outside") ||
    text.includes("staying outside") ||
    text.includes("transferred") ||
    text.includes("travelling") ||
    text.includes("traveling") ||
    text.includes("not in tinsukia") ||
    text.includes("not in town") ||
    text.includes("not in assam") ||
    /\b(bihar|bengal|up|u\.p\.|uttar pradesh|lakhimpur|guwahati|dibrugarh|jorhat)\b/.test(text)
  ) {
    return CANONICAL_REASONS.OUT_OF_STATION;
  }

  // 5. Feeling healthy / No need / Condition improved
  if (
    text.includes("healthy") ||
    text.includes("feeling healthy") ||
    text.includes("feel healthy") ||
    text.includes("no need") ||
    text.includes("no problem") ||
    text.includes("no pain") ||
    text.includes("cure") ||
    text.includes("cured") ||
    text.includes("recovered") ||
    text.includes("no disease") ||
    text.includes("no issue") ||
    /\b(fine|fit|alright|ok|okay|all ok|health is fine|health is good)\b/.test(text)
  ) {
    return CANONICAL_REASONS.HEALTH_IMPROVED;
  }

  // 6. Default for any other valid stated reasons
  return CANONICAL_REASONS.OTHER;
}

/**
 * Standardize Call Status
 */
export function normalizeCallStatus(rawStatus?: string | null): CallStatus {
  if (!rawStatus) return "Not Reachable";
  const s = String(rawStatus).trim().toLowerCase();

  if (s.includes("connect") || s.includes("spoke") || s.includes("answered") || s.includes("completed")) {
    return "Connected";
  }
  if (s.includes("switch") || s.includes("power off") || s.includes("off")) {
    return "Switched Off";
  }
  if (s.includes("busy") || s.includes("waiting")) {
    return "Busy";
  }
  if (s.includes("disconnect") || s.includes("cut") || s.includes("dropped")) {
    return "Call Disconnected";
  }
  if (s.includes("wrong") || s.includes("not known")) {
    return "Wrong Number";
  }
  if (s.includes("invalid") || s.includes("does not exist") || s.length < 5) {
    return "Invalid Number";
  }
  return "Not Reachable";
}

/**
 * Standardize Willingness
 */
export function normalizeWillingness(raw?: string | null): WillingnessStatus {
  if (!raw) return "Not Sure";
  const s = String(raw).trim().toLowerCase();

  if (s === "yes" || s === "y" || s.includes("willing") || s.includes("agreed") || s.includes("ready") || s === "1") {
    return "Yes";
  }
  if (s.includes("callback") || s.includes("later") || s.includes("followup") || s.includes("think")) {
    return "Callback Later";
  }
  if (s === "no" || s === "n" || s.includes("not willing") || s.includes("refused") || s.includes("declined") || s === "0") {
    return "No";
  }
  return "Not Sure";
}

/**
 * Standardize Slot Confirmed
 */
export function normalizeSlotConfirmed(raw?: string | null): SlotConfirmedStatus {
  if (!raw) return "Not Confirmed";
  const s = String(raw).trim().toLowerCase();

  if (s === "confirmed" || s === "yes" || s === "booked" || s === "scheduled" || s.includes("confirm") || s === "1") {
    return "Confirmed";
  }
  if (s.includes("pending") || s.includes("tentative") || s.includes("callback") || s.includes("holding")) {
    return "Pending";
  }
  if (s.includes("decline") || s.includes("cancelled") || s.includes("rejected")) {
    return "Declined";
  }
  return "Not Confirmed";
}
