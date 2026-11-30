import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
vi.mock("@/lib/env", () => ({ isSupabaseConfigured: vi.fn(() => false) }));
vi.mock("@/lib/auth/session", () => ({ getSessionUser: vi.fn() }));
vi.mock("@/lib/prompts/catalog", () => ({ listPublishedPrompts: vi.fn() }));
import { isSupabaseConfigured } from "@/lib/env";
import { getSessionUser } from "@/lib/auth/session";
import { listPublishedPrompts } from "@/lib/prompts/catalog";
import { GET } from "./route";
import { promptSamples } from "@/data/prompts";
describe("catalog responses", () => {
  beforeEach(() => vi.mocked(isSupabaseConfigured).mockReturnValue(false));
  it("returns separate pages without duplicates", async () => {
    const first = await (await GET(new NextRequest("http://localhost/api/prompts?limit=3&offset=0"))).json();
    const second = await (await GET(new NextRequest("http://localhost/api/prompts?limit=3&offset=3"))).json();
    expect(first.prompts.map((p: { id: string }) => p.id)).toEqual(promptSamples.slice(0, 3).map(p => p.id));
    expect(second.prompts.map((p: { id: string }) => p.id)).toEqual(promptSamples.slice(3, 6).map(p => p.id));
  });
  it("filters before applying the offset", async () => {
    const data = await (await GET(new NextRequest("http://localhost/api/prompts?category=Image&limit=1&offset=1"))).json();
    expect(data.prompts).toEqual(promptSamples.filter(p => p.category === "Image").slice(1, 2));
  });
  it("returns an empty last page", async () => {
    const data = await (await GET(new NextRequest("http://localhost/api/prompts?offset=9999"))).json();
    expect(data.prompts).toEqual([]);
  });
  it("reports a backend outage without substituting sample content", async () => {
    vi.mocked(isSupabaseConfigured).mockReturnValue(true);
    vi.mocked(getSessionUser).mockResolvedValue({ user: null, status: "unauthenticated", profile: null });
    vi.mocked(listPublishedPrompts).mockRejectedValueOnce(new Error("offline"));
    const response = await GET(new NextRequest("http://localhost/api/prompts"));
    expect(response.status).toBe(503);
    expect((await response.json()).prompts).toBeUndefined();
  });

});
