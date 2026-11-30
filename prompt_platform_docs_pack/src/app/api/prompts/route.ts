import { NextRequest, NextResponse } from "next/server";
import { promptSamples } from "@/data/prompts";
import { listPublishedPrompts } from "@/lib/prompts/catalog";
import { isSupabaseConfigured } from "@/lib/env";
import { getSessionUser } from "@/lib/auth/session";

export async function GET(request: NextRequest) {
  const query = request.nextUrl.searchParams.get("q")?.trim() ?? "";
  const category = request.nextUrl.searchParams.get("category")?.trim() ?? "";
  const limit = Math.min(Math.max(Number(request.nextUrl.searchParams.get("limit")) || 24, 1), 100);
  const offset = Math.max(Number(request.nextUrl.searchParams.get("offset")) || 0, 0);

  if (isSupabaseConfigured()) {
    try {
      const { user } = await getSessionUser();
      const db = await listPublishedPrompts({
        query,
        category,
        userId: user?.id ?? null,
        limit,
        offset,
      });
      if (db) {
        return NextResponse.json({ prompts: db.prompts, source: db.source });
      }
      return NextResponse.json({ error: "The prompt library is temporarily unavailable." }, { status: 503 });
    } catch {
      return NextResponse.json({ error: "The prompt library is temporarily unavailable." }, { status: 503 });
    }
  }

  const prompts = promptSamples.filter((prompt) => {
    const content = [prompt.title, prompt.category, prompt.description, ...prompt.tags].join(" ").toLowerCase();
    return (!query || content.includes(query.toLowerCase()))
      && (!category || category.toLowerCase() === "all" || prompt.category.toLowerCase() === category.toLowerCase());
  });
  return NextResponse.json({ prompts: prompts.slice(offset, offset + limit), source: "local-sample-data" });
}
