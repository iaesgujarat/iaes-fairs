"use client";

import type { Contacts } from "@/lib/saarthi/types";
import { LinkChip } from "./ui";

/**
 * Always visible (§10): WhatsApp, email, phone.
 *
 * The values come from GET /api/saarthi/contacts, which reads them from the
 * service's validated env config. They are never hard-coded here - the service
 * refuses to start on a bad one, and that check is worth nothing if a client
 * carries its own copy.
 *
 * These are plain contact links. A handover with a case reference and a summary
 * emailed to the counselling team is a different thing: the student asks for it
 * in the chat, and it only runs on a confirmed action.
 */
export function TalkToAPerson({ contacts }: { contacts: Contacts | null }) {
  if (!contacts) return null;

  return (
    <div className="rounded-lg border border-navy/10 bg-white p-4">
      <p className="text-sm font-medium text-navy">Talk to a person</p>
      <p className="mt-1 text-xs text-navy/55">
        {contacts.office_hours_message}
      </p>
      <div className="mt-2.5 flex flex-wrap gap-2">
        <LinkChip href={contacts.whatsapp_url}>WhatsApp</LinkChip>
        <LinkChip href={contacts.mailto_url} title={contacts.email}>
          Email
        </LinkChip>
        <LinkChip
          href={contacts.tel_url}
          title={contacts.open_now ? contacts.phone : contacts.office_hours}
        >
          {contacts.phone_chip_label}
        </LinkChip>
      </div>
    </div>
  );
}
