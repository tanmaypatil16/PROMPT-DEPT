ALTER TABLE public.prompts
  ADD COLUMN IF NOT EXISTS preview_video_url TEXT,
  ADD COLUMN IF NOT EXISTS preview_type TEXT,
  ADD COLUMN IF NOT EXISTS preview_image_storage_path TEXT;

UPDATE public.prompts
SET preview_type = CASE
  WHEN preview_video_url IS NOT NULL THEN 'video'
  WHEN preview_image_url IS NOT NULL THEN 'image'
  WHEN preview_url IS NOT NULL THEN 'external'
  ELSE NULL
END
WHERE preview_type IS NULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'prompts_preview_type_check'
      AND conrelid = 'public.prompts'::regclass
  ) THEN
    ALTER TABLE public.prompts
      ADD CONSTRAINT prompts_preview_type_check
      CHECK (preview_type IN ('image', 'video', 'external'));
  END IF;
END $$;
