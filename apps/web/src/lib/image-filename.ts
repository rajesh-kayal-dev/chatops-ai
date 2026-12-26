/**
 * Build a safe download filename from an image prompt.
 * Example: "a dragon" -> "dragon.png"
 * Max slug length is 40 characters before ".png".
 */
export function imageDownloadFilename(prompt: string, maxSlugLength = 40): string {
  const cleaned = prompt
    .toLowerCase()
    .trim()
    .replace(/^(?:a|an|the)\s+/i, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

  const slug = cleaned.slice(0, maxSlugLength).replace(/-+$/g, "");
  return `${slug || "image"}.png`;
}
