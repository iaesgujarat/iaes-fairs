import type { Fair } from "@/types";

// Machine-readable event details (schema.org Event, as JSON-LD) for a
// fair's public page. Search engines and AI agents read this block to
// answer "when / where / how much" without parsing the page layout.
// Only public facts go in here — the same ones the page already shows.

const SITE_URL =
  process.env.NEXT_PUBLIC_APP_URL || "https://fairs.iaesgujarat.org";

function statusToSchema(fair: Fair): string {
  return fair.status === "CANCELLED"
    ? "https://schema.org/EventCancelled"
    : "https://schema.org/EventScheduled";
}

export function fairJsonLd(fair: Fair): Record<string, unknown> {
  const start = fair.fair_date_start || fair.fair_date;
  const end = fair.fair_date_end || start;
  const mainStop = fair.itinerary?.find((s) => s.is_main_fair);

  const location = {
    "@type": "Place",
    name: mainStop?.venue_name || fair.venue || fair.city,
    address: {
      "@type": "PostalAddress",
      ...(mainStop?.address ? { streetAddress: mainStop.address } : {}),
      addressLocality: mainStop?.city || fair.city,
      addressRegion: "Gujarat",
      addressCountry: "IN",
    },
  };

  // Booth prices are for exhibiting universities, and only while
  // registration is open. Students' entry is not priced here.
  const registrationOpen = (fair.status ?? "PUBLISHED") === "PUBLISHED";
  const registerUrl = `${SITE_URL}/register/university`;
  const offers: Record<string, unknown>[] = [];
  if (registrationOpen) {
    const addOffer = (
      name: string,
      price: number | null | undefined,
      validThrough?: string | null
    ) => {
      if (price == null || price <= 0) return;
      offers.push({
        "@type": "Offer",
        name,
        price,
        priceCurrency: "USD",
        availability: "https://schema.org/InStock",
        url: registerUrl,
        ...(validThrough ? { validThrough } : {}),
      });
    };
    addOffer(
      "University booth — early bird",
      fair.price_earlybird_usd,
      fair.earlybird_deadline
    );
    addOffer(
      "University booth — standard",
      fair.price_standard_usd ?? fair.booth_price_usd,
      fair.registration_deadline
    );
    addOffer(
      "University booth — premium",
      fair.price_premium_usd,
      fair.premium_deadline
    );
  }

  return {
    "@context": "https://schema.org",
    "@type": "Event",
    name: fair.name,
    ...(fair.description ? { description: fair.description } : {}),
    url: `${SITE_URL}/fair/${fair.id}`,
    startDate: start,
    endDate: end,
    eventStatus: statusToSchema(fair),
    eventAttendanceMode: "https://schema.org/OfflineEventAttendanceMode",
    location,
    organizer: {
      "@type": "Organization",
      name: "Indo American Education Society",
      url: "https://iaesgujarat.org",
    },
    ...(offers.length ? { offers } : {}),
  };
}

/** Serialise for a <script type="application/ld+json"> tag safely. */
export function jsonLdScript(data: Record<string, unknown>): string {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}
