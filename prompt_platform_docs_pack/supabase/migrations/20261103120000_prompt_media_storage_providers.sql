ALTER TABLE public.prompts
  ADD COLUMN IF NOT EXISTS preview_video_storage_path TEXT,
  ADD COLUMN IF NOT EXISTS preview_poster_url TEXT,
  ADD COLUMN IF NOT EXISTS preview_poster_storage_path TEXT,
  ADD COLUMN IF NOT EXISTS preview_image_provider TEXT,
  ADD COLUMN IF NOT EXISTS preview_video_provider TEXT,
  ADD COLUMN IF NOT EXISTS preview_poster_provider TEXT;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'prompts_preview_image_provider_check' AND conrelid = 'public.prompts'::regclass) THEN
    ALTER TABLE public.prompts DROP CONSTRAINT prompts_preview_image_provider_check;
  END IF;
  ALTER TABLE public.prompts ADD CONSTRAINT prompts_preview_image_provider_check CHECK (preview_image_provider IS NULL OR preview_image_provider IN ('supabase', 'r2', 'external'));

  IF EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'prompts_preview_video_provider_check' AND conrelid = 'public.prompts'::regclass) THEN
    ALTER TABLE public.prompts DROP CONSTRAINT prompts_preview_video_provider_check;
  END IF;
  ALTER TABLE public.prompts ADD CONSTRAINT prompts_preview_video_provider_check CHECK (preview_video_provider IS NULL OR preview_video_provider IN ('supabase', 'r2', 'youtube', 'external'));

  IF EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'prompts_preview_poster_provider_check' AND conrelid = 'public.prompts'::regclass) THEN
    ALTER TABLE public.prompts DROP CONSTRAINT prompts_preview_poster_provider_check;
  END IF;
  ALTER TABLE public.prompts ADD CONSTRAINT prompts_preview_poster_provider_check CHECK (preview_poster_provider IS NULL OR preview_poster_provider IN ('supabase', 'r2', 'external'));
END $$;

UPDATE public.prompts
SET preview_image_provider = CASE
  WHEN preview_image_url IS NOT NULL AND preview_image_url LIKE '%hvlrdzqukwthnhvvwyvv.supabase.co/storage/%' THEN 'supabase'
  WHEN preview_image_url IS NOT NULL THEN 'external'
  ELSE NULL
END
WHERE preview_image_provider IS NULL;

UPDATE public.prompts
SET preview_video_provider = CASE
  WHEN preview_video_url IS NOT NULL AND preview_video_url LIKE '%hvlrdzqukwthnhvvwyvv.supabase.co/storage/%' THEN 'supabase'
  WHEN preview_video_url IS NOT NULL THEN 'external'
  ELSE NULL
END
WHERE preview_video_provider IS NULL;

