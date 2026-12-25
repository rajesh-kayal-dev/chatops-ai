const DEFAULT_IMAGE_STYLE = "photorealistic, natural lighting, realistic details, no text overlay";
const STYLE_WORDS = /\b(photorealistic|photographic|photo|realistic|realism|illustration|illustrated|cartoon|anime|manga|watercolor|watercolour|painting|painterly|sketch|render|3d|pixel art|digital art|oil painting|cinematic|abstract|vector|comic|surreal|impressionist|style)\b/i;

export function imageProviderPrompt(prompt: string): string {
  return STYLE_WORDS.test(prompt) ? prompt : `${prompt}, ${DEFAULT_IMAGE_STYLE}`;
}
