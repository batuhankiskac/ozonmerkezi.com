import { describe, expect, it } from "vitest";
import {
  articleBadge,
  effectivePublishedAt,
  isPublic,
} from "@/lib/article-status";

const now = new Date("2026-03-10T12:00:00.000Z");
const past = "2026-03-09T07:00:00.000Z";
const future = "2026-03-15T07:00:00.000Z";

describe("isPublic (AC3)", () => {
  it("legacy docs are public", () => {
    expect(isPublic({}, now)).toBe(true);
    expect(isPublic({ status: null }, now)).toBe(true);
    expect(isPublic({ status: undefined, publishAt: future }, now)).toBe(true);
  });

  it("scheduled in the past is public, in the future is not", () => {
    expect(isPublic({ status: "scheduled", publishAt: past }, now)).toBe(true);
    expect(isPublic({ status: "scheduled", publishAt: future }, now)).toBe(false);
  });

  it("exactly-equal publishAt counts as public", () => {
    expect(isPublic({ status: "scheduled", publishAt: now.toISOString() }, now)).toBe(true);
    expect(isPublic({ status: "scheduled", publishAt: now }, now)).toBe(true);
    expect(
      isPublic({ status: "scheduled", publishAt: new Date(now.getTime() + 1) }, now),
    ).toBe(false);
  });

  it("scheduled with missing or unparseable publishAt is not public", () => {
    expect(isPublic({ status: "scheduled" }, now)).toBe(false);
    expect(isPublic({ status: "scheduled", publishAt: null }, now)).toBe(false);
    expect(isPublic({ status: "scheduled", publishAt: "garbage" }, now)).toBe(false);
  });

  it.each(["pending", "rejected", "invalid", "weird"])(
    "%s is never public, even with a past publishAt",
    (status) => {
      expect(isPublic({ status, publishAt: past }, now)).toBe(false);
      expect(isPublic({ status }, now)).toBe(false);
    },
  );
});

describe("articleBadge (AC4)", () => {
  it("pending", () => {
    expect(articleBadge({ status: "pending" }, now)).toEqual({
      tone: "pending",
      label: "Onay bekliyor",
    });
  });

  it("future scheduled shows Istanbul date and time", () => {
    expect(articleBadge({ status: "scheduled", publishAt: future }, now)).toEqual({
      tone: "scheduled",
      label: "Planlandı: 15.03.2026 10:00",
    });
  });

  it("past scheduled and legacy are published", () => {
    expect(articleBadge({ status: "scheduled", publishAt: past }, now)).toEqual({
      tone: "published",
      label: "Yayında",
    });
    expect(articleBadge({ status: null }, now)).toEqual({
      tone: "published",
      label: "Yayında",
    });
    expect(articleBadge({}, now).label).toBe("Yayında");
  });

  it("rejected and invalid", () => {
    expect(articleBadge({ status: "rejected" }, now)).toEqual({
      tone: "rejected",
      label: "Reddedildi",
    });
    expect(articleBadge({ status: "invalid" }, now).label).toBe("Geçersiz durum");
  });
});

describe("effectivePublishedAt (AC4)", () => {
  it("prefers publishAt, falls back to createdAt", () => {
    expect(effectivePublishedAt({ publishAt: future, createdAt: past })).toBe(future);
    expect(effectivePublishedAt({ publishAt: null, createdAt: past })).toBe(past);
    expect(effectivePublishedAt({ createdAt: past })).toBe(past);
    expect(effectivePublishedAt({ createdAt: null })).toBeNull();
  });
});
