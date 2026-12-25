import assert from "node:assert/strict";
import test from "node:test";
import { imageProviderPrompt } from "../src/modules/images/images.prompt.js";

test("adds the default style only when the prompt has no style", () => {
  assert.equal(imageProviderPrompt("tiger and santa close"), "tiger and santa close, photorealistic, natural lighting, realistic details, no text overlay");
  assert.equal(imageProviderPrompt("watercolor tiger"), "watercolor tiger");
  assert.equal(imageProviderPrompt("ANIME cat"), "ANIME cat");
});
