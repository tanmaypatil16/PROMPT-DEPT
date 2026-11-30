import { notFound } from "next/navigation";
import { findPrompt } from "@/data/prompts";
import { getPublishedPromptBySlug } from "@/lib/prompts/catalog";
import { getSessionUser } from "@/lib/auth/session";
import { isSupabaseConfigured } from "@/lib/env";
import { PromptDetail } from "./prompt-detail";

export default async function PromptDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (isSupabaseConfigured()) {
    const { user } = await getSessionUser();
    const result = await getPublishedPromptBySlug(id, user?.id ?? null);
    if (!result) notFound();
    return <PromptDetail key={id} prompt={result.prompt} accessRestricted={result.accessRestricted} />;
  }
  const prompt = findPrompt(id);
  if (!prompt) notFound();
  return <PromptDetail key={id} prompt={prompt} accessRestricted={false} />;
}
