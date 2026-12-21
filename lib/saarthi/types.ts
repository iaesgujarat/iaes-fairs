/**
 * The shapes the Saarthi service returns.
 *
 * These mirror server/main.py in the iaes-saarthi repo. They are written by
 * hand rather than generated, so when that service changes its payload this
 * file has to change with it.
 */

export type SourceKind = "official" | "other";

export type Source = {
  url: string;
  title: string;
  domain: string;
  /**
   * Set by a server-side callback from a domain allowlist, never by the model.
   * The UI must not promote a source to "official" on its own.
   */
  kind: SourceKind;
};

export type PendingAction = {
  action_id: string;
  kind: string;
  channel?: string | null;
  expires_at: string;
};

export type DeliverableKind =
  | "country_fit"
  | "shortlist"
  | "budget_plan"
  | "timeline";

export type DeliverableStatus = "current" | "stale" | "not_started";

export type DeliverableProgress = {
  status: DeliverableStatus;
  version: number | null;
  blocked_on: string[];
};

export type Progress = {
  deliverables: Record<DeliverableKind, DeliverableProgress>;
  ready_count: number;
  total: number;
  progress_label: string;
};

export type TurnPayload = {
  interaction_id: string;
  reply: string;
  suggested_questions: string[];
  sources: Source[];
  tools_used: string[];
  role: "student" | "parent" | "university_rep" | null;
  pending_actions: PendingAction[];
  progress: Progress;
  known_fields: string[];
  cost: { inr: number; usd: number };
  disclaimer: string;
};

export type RateLimited = {
  error: "rate_limited";
  message: string;
  retry_after_seconds: number;
};

export type CaseFile = {
  profile: Record<string, unknown>;
  goal: Record<string, unknown>;
  open_questions: string[];
};

export type CaseResponse = {
  owner: "account" | "anonymous";
  case_file: CaseFile;
  known: string[];
  missing: string[];
  progress: Progress;
};

export type Contacts = {
  whatsapp_url: string;
  email: string;
  mailto_url: string;
  phone: string;
  tel_url: string;
  support_email: string;
  fair_site: string;
  office_hours: string;
  open_now: boolean;
  office_hours_message: string;
  phone_chip_label: string;
};

export type Me = {
  signed_in: boolean;
  email?: string;
  account?: { age_band?: string; guardian_verified_at?: string | null } | null;
};

/** What the chat transcript holds, which is not quite what the API returns. */
export type ChatTurn = {
  id: string;
  role: "user" | "saarthi";
  text: string;
  /** Present once the turn has finished. */
  payload?: TurnPayload;
  /** The turn failed; `text` holds what to show. */
  failed?: boolean;
  rating?: 1 | -1;
};

export const DELIVERABLE_LABELS: Record<DeliverableKind, string> = {
  country_fit: "Country fit",
  shortlist: "Shortlist",
  budget_plan: "Budget plan",
  timeline: "Timeline",
};

export const DELIVERABLE_ORDER: DeliverableKind[] = [
  "country_fit",
  "shortlist",
  "budget_plan",
  "timeline",
];
