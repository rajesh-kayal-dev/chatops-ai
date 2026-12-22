export function speechText(text: string): string {
  return text.replace(/```[\s\S]*?```/g, " Code snippet omitted. ").replace(/`([^`]+)`/g, "$1").replace(/\[([^\]]+)\]\([^)]*\)/g, "$1").replace(/[*_#>~]+/g, " ").replace(/\s+/g, " ").trim();
}

export function pcmToWav(pcm: Uint8Array, sampleRate = 24000): Buffer {
  if (!Number.isInteger(sampleRate) || sampleRate < 8000 || sampleRate > 96000 || pcm.length % 2) throw new Error("Invalid PCM audio.");
  const header = Buffer.alloc(44);
  header.write("RIFF", 0); header.writeUInt32LE(pcm.length + 36, 4); header.write("WAVEfmt ", 8);
  header.writeUInt32LE(16, 16); header.writeUInt16LE(1, 20); header.writeUInt16LE(1, 22);
  header.writeUInt32LE(sampleRate, 24); header.writeUInt32LE(sampleRate * 2, 28);
  header.writeUInt16LE(2, 32); header.writeUInt16LE(16, 34); header.write("data", 36);
  header.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([header, pcm]);
}
