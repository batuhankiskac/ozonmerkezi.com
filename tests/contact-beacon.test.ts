import { afterEach, beforeEach, expect, it, vi } from "vitest";

// One browser tab: sessionStorage survives page loads, module memory does not.
let store: Map<string, string>;
let sent: string[];

async function load(
  search: string,
  { referrer = "", type = "navigate" }: { referrer?: string; type?: string } = {},
) {
  vi.resetModules();
  vi.stubGlobal("window", {
    location: { search, hostname: "ozonmerkezi.com", pathname: "/" },
    sessionStorage: {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => void store.set(key, value),
    },
  });
  vi.stubGlobal("document", { referrer });
  vi.stubGlobal("performance", { getEntriesByType: () => [{ type }] });
  vi.stubGlobal("navigator", {});
  vi.stubGlobal("fetch", async (_url: string, init: { body: string }) => {
    const { event, source, campaign } = JSON.parse(init.body);
    sent.push([event, source, campaign].filter(Boolean).join(" "));
  });
  const beacon = await import("@/lib/contact-beacon");
  beacon.trackLandingOnce();
  return beacon;
}

beforeEach(() => {
  store = new Map();
  sent = [];
});
afterEach(() => vi.unstubAllGlobals());

it("BH-57: an ad clicked later in the same tab counts as a new visit", async () => {
  await load("", { referrer: "https://www.google.com/" });
  const page = await load("?gad_campaignid=42&gclid=x", { referrer: "https://www.google.com/" });
  page.sendContactEvent("phone");
  expect(sent).toEqual(["landing organic", "landing ads 42", "phone ads 42"]);
});

it("reloading or returning to the ad address does not count again", async () => {
  await load("?gad_campaignid=42");
  await load("?gad_campaignid=42", { type: "reload" });
  await load("?gad_campaignid=42", { type: "back_forward" });
  await load("/iletisim");
  expect(sent).toEqual(["landing ads 42"]);
});

it("going back to an old ad address does not replace a newer source", async () => {
  await load("?gad_campaignid=42");
  await load("?gad_campaignid=43");
  await load("?gad_campaignid=42", { type: "back_forward" });
  expect(sent).toEqual(["landing ads 42", "landing ads 43"]);
});

it("BH-58: a site link opened in a new tab is not a second landing", async () => {
  const page = await load("", { referrer: "https://www.ozonmerkezi.com/" });
  page.sendContactEvent("phone");
  expect(sent).toEqual(["phone direct"]);
});
