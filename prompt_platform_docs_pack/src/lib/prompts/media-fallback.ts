export function resolvePreviewPoster(posterUrl: string | null | undefined, fallbackImage: string) {
  return posterUrl?.trim() || fallbackImage;
}
