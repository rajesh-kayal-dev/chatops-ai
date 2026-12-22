import assert from "node:assert/strict";
import { test } from "node:test";
import { extractDocument } from "../src/modules/knowledge/rag.service.js";

function pdf(text: string) {
  const stream = `BT /F1 12 Tf 50 700 Td (${text}) Tj ET`;
  const objects = ["<< /Type /Catalog /Pages 2 0 R >>", "<< /Type /Pages /Kids [3 0 R] /Count 1 >>", "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R >>", `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`, "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>"];
  let document = "%PDF-1.4\n";
  const offsets = [0];
  for (const [index, object] of objects.entries()) { offsets.push(Buffer.byteLength(document)); document += `${index + 1} 0 obj\n${object}\nendobj\n`; }
  const xref = Buffer.byteLength(document);
  document += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.slice(1).map((value) => `${String(value).padStart(10, "0")} 00000 n \n`).join("")}trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return new TextEncoder().encode(document);
}
test("a real PDF is parsed by the Node implementation with page references", async () => {
  const result = await extractDocument("reference.pdf", pdf("ChatOps PDF reference ORBIT"));
  assert.equal(result.total_pages, 1); assert.equal(result.ocr_used, false);
  assert.match(result.text, /\[Page 1\]/); assert.match(result.text, /ChatOps PDF reference ORBIT/);
});
test("JSON validation and UTF-8 errors are reported without storing invalid text", async () => {
  await assert.rejects(() => extractDocument("bad.json", new TextEncoder().encode("{bad json}")), /JSON document is invalid/);
  await assert.rejects(() => extractDocument("bad.txt", Uint8Array.of(255, 254)), /UTF-8/);
  await assert.rejects(() => extractDocument("bad.exe", new Uint8Array()), /Upload a PDF/);
});
