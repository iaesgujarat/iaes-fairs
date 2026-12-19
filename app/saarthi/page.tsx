import type { Metadata } from "next";
import Link from "next/link";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";
import { SaarthiChat } from "@/components/saarthi/SaarthiChat";

export const metadata: Metadata = {
  title: "IAES Saarthi — AI study-abroad guide",
  description:
    "Ask the Indo American Education Society's AI study-abroad guide about courses, costs in rupees, visa rules and deadlines. Every answer is traced to an official source.",
  // Unlisted until the service behind /api/saarthi/* is deployed: an indexed
  // page that cannot answer is worse than no page.
  robots: "noindex, nofollow",
};

export default function SaarthiPage() {
  return (
    <>
      <SiteHeader variant="light" />
      <main className="mx-auto max-w-6xl px-6 py-10 sm:py-14">
        <header className="mb-8 max-w-3xl">
          <h1 className="font-serif text-3xl font-semibold text-navy sm:text-4xl">
            IAES Saarthi
          </h1>
          <p className="mt-2 text-lg text-navy/70">
            An AI study-abroad guide from the Indo American Education Society.
          </p>
          <p className="mt-4 text-[15px] leading-relaxed text-navy/75">
            Saarthi works on your plan across the whole conversation: a country
            comparison, a shortlist, a budget in rupees and a month-by-month
            timeline. It answers from official sources and shows you which, it
            tells you when your numbers don&apos;t add up, and it hands you to a
            human counsellor when that is the right answer.
          </p>
          <p className="mt-3 text-xs leading-relaxed text-navy/55">
            IAES is an independent education society in Gujarat. It is not
            affiliated with EducationUSA, the US Embassy or any government body.
            Read our{" "}
            <Link href="/privacy" className="underline">
              privacy policy
            </Link>
            .
          </p>
        </header>

        <SaarthiChat />
      </main>
      <SiteFooter />
    </>
  );
}
