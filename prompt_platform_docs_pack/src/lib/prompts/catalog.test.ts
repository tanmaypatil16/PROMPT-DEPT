import { beforeEach, describe, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => {
  const calls: string[] = [];
  const query = {
    abortSignal: vi.fn(() => query), select: vi.fn(() => query), eq: vi.fn(() => query), order: vi.fn(() => query),
    or: vi.fn(() => { calls.push("filter"); return query; }),
    range: vi.fn(() => { calls.push("page"); return Promise.resolve<{ data: unknown[] | null; error: null | { code?: string; message: string } }>({ data: [], error: null }); }),
    maybeSingle: vi.fn(() => Promise.resolve({ data: null, error: null })),
  };
  return { calls, query, from: vi.fn(() => query), premiumAccess: vi.fn(async () => false) };
});
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => ({ from: mocks.from }) }));
vi.mock("@/lib/auth/entitlements", () => ({ userHasPremiumAccess: mocks.premiumAccess }));
import { CatalogUnavailableError, listPublishedPrompts } from "./catalog";
describe("published catalog queries", () => {
  beforeEach(() => { vi.clearAllMocks(); mocks.calls.length = 0; mocks.premiumAccess.mockResolvedValue(false); });
  it("searches the database before pagination", async () => {
    await listPublishedPrompts({ query: "portrait", offset: 12, limit: 12 });
    expect(mocks.calls).toEqual(["filter", "page"]);
    expect(mocks.query.or).toHaveBeenCalledWith("title.ilike.%portrait%,description.ilike.%portrait%,and(access_tier.neq.premium,prompt_text.ilike.%portrait%)");
    expect(mocks.premiumAccess).not.toHaveBeenCalled();
    expect(mocks.query.eq).toHaveBeenCalledWith("status", "published");
    expect(mocks.query.eq).toHaveBeenCalledWith("visibility", "public");
  });
  it("does not return unrelated prompts for an unknown category", async () => {
    expect(await listPublishedPrompts({ category: "missing" })).toEqual({ prompts: [], source: "database" });
    expect(mocks.query.range).not.toHaveBeenCalled();
  });
  it("reports service errors without retrying or returning an empty catalog", async () => {
    mocks.query.range.mockResolvedValueOnce({ data: null, error: { message: "Network unavailable" } });
    await expect(listPublishedPrompts({})).rejects.toBeInstanceOf(CatalogUnavailableError);
    expect(mocks.query.range).toHaveBeenCalledOnce();
  });
  it("preserves legacy installations with missing optional preview columns", async () => {
    mocks.query.range.mockResolvedValueOnce({ data: null, error: { code: "42703", message: "column preview_video_url does not exist" } });
    expect(await listPublishedPrompts({})).toEqual({ prompts: [], source: "database" });
    expect(mocks.query.range).toHaveBeenCalledTimes(2);
  });

  const premiumRow = {
    id: "db-premium", slug: "premium-portrait", title: "Portrait", description: "Public description",
    prompt_text: "Restricted instructions", preview_image_url: null, access_tier: "premium",
    is_featured: false, categories: null, prompt_tags: [],
  };

  it("keeps premium title matches discoverable without revealing their prompt text", async () => {
    mocks.query.range.mockResolvedValueOnce({ data: [premiumRow], error: null });
    const result = await listPublishedPrompts({ query: "portrait", userId: "free-user" });
    expect(mocks.query.or).toHaveBeenCalledWith("title.ilike.%portrait%,description.ilike.%portrait%,and(access_tier.neq.premium,prompt_text.ilike.%portrait%)");
    expect(result?.prompts[0].title).toBe("Portrait");
    expect(result?.prompts[0].prompt).not.toContain("Restricted instructions");
    expect(mocks.premiumAccess).toHaveBeenCalledExactlyOnceWith("free-user");
  });

  it("allows entitled users to search and read premium prompt text", async () => {
    mocks.premiumAccess.mockResolvedValueOnce(true);
    mocks.query.range.mockResolvedValueOnce({ data: [premiumRow], error: null });
    const result = await listPublishedPrompts({ query: "instructions", userId: "premium-user" });
    expect(mocks.query.or).toHaveBeenCalledWith("title.ilike.%instructions%,description.ilike.%instructions%,prompt_text.ilike.%instructions%");
    expect(result?.prompts[0].prompt).toBe("Restricted instructions");
    expect(mocks.premiumAccess).toHaveBeenCalledExactlyOnceWith("premium-user");
  });

  it("retains search restrictions when retrying an older schema", async () => {
    mocks.query.range.mockResolvedValueOnce({ data: null, error: { code: "42703", message: "column preview_video_url does not exist" } });
    mocks.query.range.mockResolvedValueOnce({ data: [premiumRow], error: null });
    const result = await listPublishedPrompts({ query: "portrait" });
    expect(mocks.query.or).toHaveBeenCalledExactlyOnceWith("title.ilike.%portrait%,description.ilike.%portrait%,and(access_tier.neq.premium,prompt_text.ilike.%portrait%)");
    expect(result?.prompts[0].prompt).not.toContain("Restricted instructions");
    expect(mocks.premiumAccess).not.toHaveBeenCalled();
  });

});
