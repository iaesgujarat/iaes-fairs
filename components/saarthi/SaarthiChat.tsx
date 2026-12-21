"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  MAX_MESSAGE_CHARS,
  getCase,
  getContacts,
  getMe,
  newSession,
  streamChat,
} from "@/lib/saarthi/client";
import type {
  CaseResponse,
  ChatTurn,
  Contacts,
  Me,
  TurnPayload,
} from "@/lib/saarthi/types";
import { Message } from "./Message";
import { PlanPanel } from "./PlanPanel";
import { SignIn } from "./SignIn";
import { TalkToAPerson } from "./TalkToAPerson";
import { Chip, Disclaimer } from "./ui";

/** Shown on an empty conversation, before the agent has suggested anything. */
const STARTERS = [
  "What does a 2-year MS in the US actually cost in rupees?",
  "Which country fits a 3-year B.Com and a budget of 25 lakh?",
  "What are the UK student visa funds rules?",
  "Help me plan a Fall 2027 application timeline",
];

/** §4.1: offered once, so the agent can set the tone it answers in. */
const ROLES: [string, string][] = [
  ["I'm a student", "I'm a student"],
  ["I'm a parent", "I'm a parent"],
  ["I represent a university", "I represent a university"],
];

function turnId(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export function SaarthiChat() {
  const [turns, setTurns] = useState<ChatTurn[]>([]);
  const [draft, setDraft] = useState("");
  const [status, setStatus] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const [caseData, setCaseData] = useState<CaseResponse | null>(null);
  const [caseLoading, setCaseLoading] = useState(true);
  const [contacts, setContacts] = useState<Contacts | null>(null);
  const [me, setMe] = useState<Me | null>(null);
  const [role, setRole] = useState<TurnPayload["role"]>(null);

  const threadRef = useRef<HTMLDivElement | null>(null);
  const boxRef = useRef<HTMLTextAreaElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const refreshCase = useCallback(async () => {
    setCaseLoading(true);
    try {
      setCaseData(await getCase());
    } catch {
      /* the panel simply stays as it was */
    } finally {
      setCaseLoading(false);
    }
  }, []);

  const refreshMe = useCallback(async () => {
    try {
      setMe(await getMe());
    } catch {
      setMe({ signed_in: false });
    }
    // Signing in merges the anonymous case file into the account, so the panel
    // has to be re-read rather than kept.
    void refreshCase();
  }, [refreshCase]);

  useEffect(() => {
    void refreshCase();
    void refreshMe();
    getContacts()
      .then(setContacts)
      .catch(() => setContacts(null));
    // refreshMe already depends on refreshCase; this runs once on mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    threadRef.current?.scrollTo({
      top: threadRef.current.scrollHeight,
      behavior: "smooth",
    });
  }, [turns, status]);

  // Leaving mid-turn should stop the request rather than leave it running.
  useEffect(() => () => abortRef.current?.abort(), []);

  const send = useCallback(
    async (text: string) => {
      const message = text.trim();
      if (!message || sending) return;

      setNotice(null);
      setDraft("");
      setSending(true);
      setStatus("Thinking...");

      const replyId = turnId();
      setTurns((current) => [
        ...current,
        { id: turnId(), role: "user", text: message },
        { id: replyId, role: "saarthi", text: "" },
      ]);

      const controller = new AbortController();
      abortRef.current = controller;

      const patch = (changes: Partial<ChatTurn>) =>
        setTurns((current) =>
          current.map((turn) =>
            turn.id === replyId ? { ...turn, ...changes } : turn,
          ),
        );

      let streamed = "";
      let finished: TurnPayload | null = null;

      const result = await streamChat(
        message,
        {
          onStatus: setStatus,
          onDelta: (chunk) => {
            streamed += chunk;
            patch({ text: streamed });
          },
          onDone: (payload) => {
            finished = payload;
            // The done event carries the authoritative reply: the deltas are a
            // preview, and the critic may have rewritten the answer (§4.5).
            patch({ text: payload.reply, payload });
            setRole(payload.role);
          },
          onError: (text) => patch({ text, failed: true }),
        },
        controller.signal,
      );

      if (result.status === "rate_limited") {
        patch({ text: result.detail.message, failed: true });
        setNotice(result.detail.message);
      } else if (result.status === "error") {
        patch({ text: result.message, failed: true });
      } else if (!finished && !streamed) {
        patch({
          text: "Saarthi didn't manage to answer that. Please try again.",
          failed: true,
        });
      }

      setStatus(null);
      setSending(false);
      abortRef.current = null;
      void refreshCase();
    },
    [refreshCase, sending],
  );

  const startNewChat = () => {
    abortRef.current?.abort();
    newSession();
    setTurns([]);
    setStatus(null);
    setNotice(null);
    setRole(null);
    void refreshCase();
  };

  const prefill = (text: string) => {
    setDraft(text);
    boxRef.current?.focus();
  };

  const lastPayload = [...turns]
    .reverse()
    .find((turn) => turn.payload)?.payload;
  const suggestions = lastPayload?.suggested_questions ?? [];

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
      <section className="flex min-h-[60vh] flex-col">
        <div className="mb-3 flex items-center justify-between gap-3">
          <p className="text-xs text-navy/55">
            {role
              ? `Answering as if you are a ${role.replace("_", " ")}.`
              : "IAES Saarthi — AI study-abroad guide"}
          </p>
          <button
            type="button"
            onClick={startNewChat}
            className="rounded-md border border-navy/15 px-2.5 py-1 text-xs text-navy/70 transition hover:border-navy/35 hover:bg-cream"
          >
            New chat
          </button>
        </div>

        <div
          ref={threadRef}
          className="flex-1 space-y-4 overflow-y-auto rounded-lg bg-cream/40 p-4"
        >
          {turns.length === 0 ? (
            <div className="space-y-4">
              <div className="rounded-2xl rounded-bl-sm border border-navy/10 bg-white px-4 py-3 shadow-card">
                <p className="text-[15px] leading-relaxed text-navy/90">
                  I&apos;m IAES Saarthi, the Indo American Education
                  Society&apos;s AI study-abroad guide. I answer from official
                  sources and show you where each fact came from. Who am I
                  talking to?
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  {ROLES.map(([label, text]) => (
                    <Chip key={label} tone="gold" onClick={() => send(text)}>
                      {label}
                    </Chip>
                  ))}
                </div>
              </div>

              <div>
                <p className="mb-2 text-[11px] uppercase tracking-wide text-navy/45">
                  Or start here
                </p>
                <div className="flex flex-wrap gap-2">
                  {STARTERS.map((starter) => (
                    <Chip key={starter} onClick={() => send(starter)}>
                      {starter}
                    </Chip>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            turns.map((turn, index) => (
              <Message
                key={turn.id}
                turn={turn}
                status={
                  index === turns.length - 1 && turn.role === "saarthi"
                    ? status
                    : null
                }
              />
            ))
          )}
        </div>

        {suggestions.length && !sending ? (
          <div className="mt-3 flex flex-wrap gap-2">
            {suggestions.map((question) => (
              <Chip key={question} onClick={() => send(question)}>
                {question}
              </Chip>
            ))}
          </div>
        ) : null}

        {notice ? (
          <p className="mt-3 rounded-md border border-amber-600/30 bg-amber-50 px-3 py-2 text-sm text-amber-900">
            {notice}
          </p>
        ) : null}

        <form
          className="mt-3"
          onSubmit={(event) => {
            event.preventDefault();
            void send(draft);
          }}
        >
          <label htmlFor="saarthi-box" className="sr-only">
            Ask Saarthi a question
          </label>
          <div className="rounded-lg border border-navy/15 bg-white focus-within:border-navy/40">
            <textarea
              id="saarthi-box"
              ref={boxRef}
              value={draft}
              rows={2}
              maxLength={MAX_MESSAGE_CHARS}
              onChange={(event) => setDraft(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter" && !event.shiftKey) {
                  event.preventDefault();
                  void send(draft);
                }
              }}
              placeholder="Ask about courses, costs, visas or deadlines..."
              className="w-full resize-none rounded-lg px-3 py-2.5 text-[15px] text-navy placeholder:text-navy/35 focus:outline-none"
            />
            <div className="flex items-center justify-between gap-3 border-t border-navy/[0.07] px-3 py-1.5">
              <span className="text-[11px] text-navy/40">
                {draft.length}/{MAX_MESSAGE_CHARS}
              </span>
              <button
                type="submit"
                disabled={sending || !draft.trim()}
                className="rounded-md bg-navy px-3.5 py-1.5 text-sm font-medium text-white transition hover:bg-navy-700 disabled:opacity-40"
              >
                {sending ? "Sending..." : "Send"}
              </button>
            </div>
          </div>
          <p className="mt-2 text-[11px] text-navy/45">
            Please don&apos;t share your passport number, Aadhaar number or bank
            details here.
          </p>
        </form>

        <div className="mt-4">
          <Disclaimer />
        </div>
      </section>

      <div className="space-y-4">
        <PlanPanel data={caseData} loading={caseLoading} onAsk={prefill} />
        <TalkToAPerson contacts={contacts} />
        <SignIn me={me} onChanged={refreshMe} />
      </div>
    </div>
  );
}
