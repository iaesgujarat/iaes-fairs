/**
 * The browser's side of the Saarthi API.
 *
 * Everything goes to /api/saarthi/*, which the Netlify edge function in
 * netlify/edge-functions/saarthi-proxy.ts forwards to the Cloud Run service.
 * Same origin, so the session cookie is first-party and there is no CORS.
 */

import type {
  CaseResponse,
  Contacts,
  Me,
  RateLimited,
  TurnPayload,
} from "./types";

export const API_BASE = "/api/saarthi";

/** The server refuses a longer message, so the box stops the user first. */
export const MAX_MESSAGE_CHARS = 1000;

const ANON_KEY = "saarthi.anon_id";
const SESSION_KEY = "saarthi.session_id";

function randomId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }
  // Older in-app browsers (a real share of Indian traffic) have no randomUUID.
  // The id only has to be unique, not unguessable: it names an anonymous case
  // file and carries no authority of its own.
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    return (c === "x" ? r : (r & 0x3) | 0x8).toString(16);
  });
}

function stored(key: string): string {
  if (typeof window === "undefined") return randomId();
  try {
    const existing = window.localStorage.getItem(key);
    if (existing) return existing;
    const fresh = randomId();
    window.localStorage.setItem(key, fresh);
    return fresh;
  } catch {
    // Private mode, or storage blocked. The chat still works; it just will not
    // be recognised on the next visit.
    return randomId();
  }
}

/** The anonymous id for this browser. Persists until the user clears storage. */
export function anonId(): string {
  return stored(ANON_KEY);
}

/** The current conversation. "New chat" replaces it. */
export function sessionId(): string {
  return stored(SESSION_KEY);
}

export function newSession(): string {
  const fresh = randomId();
  try {
    window.localStorage.setItem(SESSION_KEY, fresh);
  } catch {
    /* nothing to do: the id is still used for this page's lifetime */
  }
  return fresh;
}

async function readJson<T>(response: Response): Promise<T> {
  const text = await response.text();
  try {
    return JSON.parse(text) as T;
  } catch {
    throw new Error(
      `Saarthi returned something unexpected (HTTP ${response.status}).`,
    );
  }
}

export async function getJson<T>(path: string): Promise<T> {
  const response = await fetch(`${API_BASE}${path}`, {
    credentials: "same-origin",
    headers: { Accept: "application/json" },
  });
  return readJson<T>(response);
}

export async function postJson<T>(
  path: string,
  body: unknown,
): Promise<{ status: number; data: T }> {
  const response = await fetch(`${API_BASE}${path}`, {
    method: "POST",
    credentials: "same-origin",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify(body),
  });
  return { status: response.status, data: await readJson<T>(response) };
}

// --- the chat turn --------------------------------------------------------

export type StreamHandlers = {
  /** A human line such as "Checking gov.uk...". Replaces the previous one. */
  onStatus?: (message: string) => void;
  /** A chunk of the answer as it is written. */
  onDelta?: (text: string) => void;
  /** The turn finished; this is the same payload POST /chat returns. */
  onDone?: (payload: TurnPayload) => void;
  /** The turn failed after the response had already started. */
  onError?: (message: string) => void;
};

export type StreamResult =
  | { status: "ok" }
  | { status: "rate_limited"; detail: RateLimited }
  | { status: "error"; message: string };

/**
 * Send a message and consume the SSE stream.
 *
 * EventSource cannot POST, so this reads the body itself. The service sends
 * `event:`/`data:` pairs separated by a blank line, and events now leave the
 * server as they happen rather than in one burst at the end.
 */
export async function streamChat(
  message: string,
  handlers: StreamHandlers,
  signal?: AbortSignal,
): Promise<StreamResult> {
  let response: Response;
  try {
    response = await fetch(`${API_BASE}/chat/stream`, {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json", Accept: "text/event-stream" },
      body: JSON.stringify({
        user_id: anonId(),
        session_id: sessionId(),
        message,
      }),
      signal,
    });
  } catch {
    return {
      status: "error",
      message: "Couldn't reach Saarthi. Check your connection and try again.",
    };
  }

  // The daily cap and the per-minute limit are refused before the stream opens,
  // as JSON, so they can be shown as a message rather than a dead stream.
  if (response.status === 429) {
    return { status: "rate_limited", detail: await readJson<RateLimited>(response) };
  }
  if (!response.ok || !response.body) {
    return {
      status: "error",
      message: `Saarthi is not available right now (HTTP ${response.status}).`,
    };
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  const handleEvent = (block: string) => {
    let name = "message";
    const dataLines: string[] = [];
    for (const line of block.split("\n")) {
      if (line.startsWith("event:")) name = line.slice(6).trim();
      else if (line.startsWith("data:")) dataLines.push(line.slice(5).trim());
    }
    if (!dataLines.length) return;

    let data: unknown;
    try {
      data = JSON.parse(dataLines.join("\n"));
    } catch {
      return;
    }

    if (name === "status") {
      handlers.onStatus?.(String((data as { message?: string }).message ?? ""));
    } else if (name === "delta") {
      handlers.onDelta?.(String((data as { text?: string }).text ?? ""));
    } else if (name === "done") {
      handlers.onDone?.(data as TurnPayload);
    } else if (name === "error") {
      handlers.onError?.(
        String(
          (data as { message?: string }).message ??
            "Something went wrong. Please try again.",
        ),
      );
    }
  };

  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });

      let split = buffer.indexOf("\n\n");
      while (split !== -1) {
        handleEvent(buffer.slice(0, split));
        buffer = buffer.slice(split + 2);
        split = buffer.indexOf("\n\n");
      }
    }
    if (buffer.trim()) handleEvent(buffer);
  } catch {
    // An aborted read is the user pressing stop or leaving the page.
    if (signal?.aborted) return { status: "ok" };
    return {
      status: "error",
      message: "The connection dropped partway through. Please try again.",
    };
  }

  return { status: "ok" };
}

// --- the rest of the surface ---------------------------------------------

export function getCase(): Promise<CaseResponse> {
  return getJson<CaseResponse>(`/case?user_id=${encodeURIComponent(anonId())}`);
}

export function getContacts(): Promise<Contacts> {
  return getJson<Contacts>("/contacts");
}

export function getMe(): Promise<Me> {
  return getJson<Me>("/me");
}

export function sendFeedback(
  interactionId: string,
  rating: 1 | -1,
  correction?: string,
) {
  return postJson<{ status: string }>("/feedback", {
    interaction_id: interactionId,
    rating,
    correction: correction?.trim() ? correction.trim() : null,
  });
}

export function settleAction(actionId: string, decision: "confirm" | "cancel") {
  return postJson<{ status: string; [key: string]: unknown }>(
    `/actions/${encodeURIComponent(actionId)}/${decision}`,
    { user_id: anonId() },
  );
}

export function startOtp(
  email: string,
  ageBand: "under18" | "18plus",
  guardianEmail?: string,
) {
  return postJson<{ status: string; message?: string }>("/auth/otp/start", {
    email,
    age_band: ageBand,
    guardian_email: guardianEmail || null,
  });
}

export function verifyOtp(args: {
  email: string;
  code: string;
  ageBand: "under18" | "18plus";
  guardianEmail?: string;
  guardianConsent?: boolean;
}) {
  return postJson<{ status: string; email?: string; merged?: boolean }>(
    "/auth/otp/verify",
    {
      email: args.email,
      code: args.code,
      age_band: args.ageBand,
      guardian_email: args.guardianEmail || null,
      guardian_consent: Boolean(args.guardianConsent),
      // Lets the server merge this browser's anonymous case file into the
      // account it just verified.
      anon_id: anonId(),
    },
  );
}

export function logout() {
  return postJson<{ status: string }>("/auth/logout", {});
}

export async function deleteMe(): Promise<{
  status: number;
  data: { status?: string; rows_deleted?: Record<string, number> };
}> {
  const response = await fetch(`${API_BASE}/me`, {
    method: "DELETE",
    credentials: "same-origin",
    headers: { Accept: "application/json" },
  });
  return {
    status: response.status,
    data: await readJson<{ status?: string }>(response),
  };
}
