import "server-only";

import { FieldValue } from "firebase-admin/firestore";
import { getAdminDb } from "./firebase-admin";
import { isPublicPath } from "./public-paths";
import { SITE_URL } from "./site";
import {
  buildIncrementData,
  istanbulDate,
  istanbulHour,
  periodDates,
  summarize,
  type ContactEventPayload,
  type ContactSummary,
  type DayDoc,
} from "./contact-stats";

const COLLECTION = "contactStats";
// Siteler aynı Firebase projesini paylaşsa bile sayaçlar karışmasın diye
// belge kimliği alan adıyla başlar.
const SITE_KEY = new URL(SITE_URL).host.replace(/^www\./, "");
const docId = (date: string) => `${SITE_KEY}_${date}`;

export async function recordContactEvent(
  payload: ContactEventPayload,
  now = new Date(),
): Promise<void> {
  const db = getAdminDb();
  if (!db) return;
  const date = istanbulDate(now);
  // Only real pages become field names, which keeps the daily document bounded.
  const landing = payload.event === "landing";
  const includePage = !landing && (await isPublicPath(payload.path));
  if (payload.event === "view" && !includePage) return;
  const entry = landing ? payload.path : payload.entry;
  const includeEntry = Boolean(entry) && (await isPublicPath(entry as string));
  await db
    .collection(COLLECTION)
    .doc(docId(date))
    .set(
      buildIncrementData(payload, date, FieldValue.increment(1), {
        hour: istanbulHour(now),
        includePage,
        includeEntry,
      }),
      { merge: true },
    );
}

// Summary of `days` days; skip = days gives the period before.
export async function readContactSummary(days = 30, skip = 0): Promise<ContactSummary> {
  const db = getAdminDb();
  if (!db) return summarize([]);
  const refs = periodDates(days, skip).map((date) =>
    db.collection(COLLECTION).doc(docId(date)),
  );
  const snaps = await db.getAll(...refs);
  return summarize(snaps.filter((d) => d.exists).map((d) => d.data() as DayDoc));
}
