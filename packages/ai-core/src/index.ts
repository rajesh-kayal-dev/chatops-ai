import { generate, type GeminiConfig } from "./gemini.js";
export * from "./gemini.js";

export async function generateGeminiText(config: GeminiConfig, prompt: string): Promise<string> {
  const content = await generate(config, { contents: [{ role: "user", parts: [{ text: prompt }] }] });
  return content.parts.filter((part) => !part.thought).map((part) => part.text ?? "").join("");
}
