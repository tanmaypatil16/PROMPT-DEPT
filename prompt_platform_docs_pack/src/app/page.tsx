import { HomeExperience } from "@/components/home-experience";
import { promptSamples } from "@/data/prompts";
import { isSupabaseConfigured } from "@/lib/env";
import { listPublishedPrompts } from "@/lib/prompts/catalog";

export const revalidate = 60;

export default async function Home() {
  let initialPrompts = promptSamples.slice(0, 12);
  let initialError: string | undefined;
  if (isSupabaseConfigured()) {
    initialPrompts = [];
    try {
      const result = await listPublishedPrompts({ limit: 12, offset: 0 });
      if (result) initialPrompts = result.prompts;
      else initialError = "The library is temporarily unavailable. Please try again.";
    } catch {
      initialError = "We could not reach the prompt library. Please try again in a moment.";
    }
  }
  return <HomeExperience initialPrompts={initialPrompts} initialError={initialError} />;
}
