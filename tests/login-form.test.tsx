import { isValidElement, type ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  signIn: vi.fn(),
  replace: vi.fn(),
  setState: vi.fn(),
}));
vi.mock("@/firebase/config", () => ({ auth: {} }));
vi.mock("firebase/auth", () => ({
  signInWithEmailAndPassword: m.signIn,
  signOut: vi.fn(async () => {}),
}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: m.replace, refresh: vi.fn() }),
}));
// The component is called as a function; its state always has the first value,
// as for fields that were filled in before the page became interactive.
vi.mock("react", async (original) => ({
  ...(await original<typeof import("react")>()),
  useState: (initial: unknown) => [initial, m.setState],
}));

import LoginForm from "@/app/login/LoginForm";

type Submit = (event: unknown) => Promise<void>;

function submit() {
  const form: ReactNode = LoginForm();
  if (!isValidElement<{ onSubmit: Submit }>(form)) throw new Error("no form");
  const values: Record<string, string> = { email: "a@b.c", password: "secret" };
  return form.props.onSubmit({
    preventDefault: () => {},
    currentTarget: { elements: { namedItem: (name: string) => ({ value: values[name] }) } },
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  m.signIn.mockResolvedValue({ user: { getIdToken: async () => "token" } });
});

describe("LoginForm (BH-55)", () => {
  it("sends what the fields show, even if filled in before hydration", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({ ok: true })));
    await submit();
    expect(m.signIn).toHaveBeenCalledWith({}, "a@b.c", "secret");
    expect(m.replace).toHaveBeenCalledWith("/admin/makaleler");
    vi.unstubAllGlobals();
  });

  it("does not blame the password when the connection drops", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => Promise.reject(new TypeError("Failed to fetch"))));
    await submit();
    expect(m.setState).toHaveBeenCalledWith(expect.stringContaining("Bağlantı hatası"));
    expect(m.replace).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });
});
