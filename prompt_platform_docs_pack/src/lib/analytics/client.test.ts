import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { trackEvent } from "./client";

describe("best-effort client analytics", () => {
  const sessionId = "89ee4225-4b01-44ba-a4c4-f81b92538530";
  const fetchEvent = vi.fn<typeof fetch>();
  const storage = { getItem: vi.fn<Storage["getItem"]>(), setItem: vi.fn<Storage["setItem"]>() };

  beforeEach(() => {
    vi.resetAllMocks();
    fetchEvent.mockResolvedValue(new Response(null, { status: 204 }));
    storage.getItem.mockReturnValue(sessionId);
    vi.stubGlobal("window", {});
    vi.stubGlobal("sessionStorage", storage);
    vi.stubGlobal("fetch", fetchEvent);
    vi.stubGlobal("crypto", { randomUUID: () => sessionId });
  });

  afterEach(() => { vi.unstubAllGlobals(); });

  it("sends event context with the existing browser session", () => {
    trackEvent("prompt_copy", { promptSlug: "portrait", properties: { initiated: true } });
    expect(fetchEvent).toHaveBeenCalledWith("/api/analytics/events", expect.objectContaining({
      method: "POST", keepalive: true,
      body: JSON.stringify({ eventType: "prompt_copy", sessionId, promptSlug: "portrait", properties: { initiated: true } }),
    }));
    expect(storage.setItem).not.toHaveBeenCalled();
  });

  it("creates and stores a session for a first visit", () => {
    storage.getItem.mockReturnValue(null);
    trackEvent("prompt_view");
    expect(storage.setItem).toHaveBeenCalledWith("pd_analytics_session", sessionId);
    expect(fetchEvent).toHaveBeenCalledOnce();
  });

  it("does not interrupt callers when reading storage is blocked", () => {
    storage.getItem.mockImplementation(() => { throw new DOMException("Storage blocked", "SecurityError"); });
    expect(() => trackEvent("prompt_view")).not.toThrow();
    expect(fetchEvent).not.toHaveBeenCalled();
  });

  it("does not interrupt callers when storing a session fails", () => {
    storage.getItem.mockReturnValue(null);
    storage.setItem.mockImplementation(() => { throw new DOMException("Storage full", "QuotaExceededError"); });
    expect(() => trackEvent("prompt_copy")).not.toThrow();
    expect(fetchEvent).not.toHaveBeenCalled();
  });

  it("does not interrupt callers when UUID generation is unavailable", () => {
    storage.getItem.mockReturnValue(null);
    vi.stubGlobal("crypto", {});
    expect(() => trackEvent("prompt_view")).not.toThrow();
    expect(fetchEvent).not.toHaveBeenCalled();
  });

  it("ignores synchronous fetch failures", () => {
    fetchEvent.mockImplementation(() => { throw new Error("Fetch unavailable"); });
    expect(() => trackEvent("prompt_copy")).not.toThrow();
  });

  it("handles rejected fetches without an unhandled rejection", async () => {
    fetchEvent.mockRejectedValue(new Error("Network unavailable"));
    expect(() => trackEvent("prompt_copy")).not.toThrow();
    await Promise.resolve();
    expect(fetchEvent).toHaveBeenCalledOnce();
  });
});
