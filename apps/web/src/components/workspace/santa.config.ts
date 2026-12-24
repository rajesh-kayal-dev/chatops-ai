export const SANTA_CONFIG = {
  rightImageSrc: "/assets/santa.png",
  leftImageSrc: "/assets/santa-dance.png",
  sessionStorageKey: "chatops_santa_dismissed",

  /** Timings in milliseconds. Lower turnIntervalMs to 5000 for a 10s loop test. */
  timings: {
    initialDelayMs: 0,
    turnIntervalMs: 30_000, // 0s right -> 30s left -> 60s right
    streamWordMs: 120,
    bubbleDelayMs: 280,
    postStreamHoldMs: 5_000,
    smokeExitMs: 800,
    typingPauseMs: 5_000,
  },

  /** Right Santa (peeking) — Christmas wishes (through Dec 25). */
  rightChristmasMessages: [
    "Ho ho ho! Wishing you a cozy and joyful Christmas!",
    "May your holidays sparkle with warmth and good cheer.",
    "Sending you cookies, smiles, and a very Merry Christmas!",
    "Hope your stocking is full of great ideas today!",
    "Warm Christmas wishes from the North Pole to you.",
    "May your code stay merry and your bugs melt away!",
    "Wishing you peace, laughter, and magic this Christmas.",
  ],

  /** Right Santa (peeking) — New Year wishes (Dec 26 – Jan 7). */
  rightNewYearMessages: [
    "Happy New Year! May your next chapter shine bright.",
    "Cheers to fresh starts, bold ideas, and happy days!",
    "Wishing you peace, growth, and joy all year long.",
    "New year, new goals — you have got this!",
    "Ho ho ho! Here is to an amazing year ahead.",
    "May this new year bring you calm and big wins.",
    "Sending warm North Pole wishes for a wonderful year!",
  ],

  /** Left Santa (dancing) — distinct Christmas wishes (through Dec 25). */
  leftChristmasMessages: [
    "Time for a little holiday groove! Merry Christmas!",
    "Take a quick breather and enjoy the festive lights.",
    "Jingle bells, warm tea, and zero merge conflicts!",
    "Dancing in to wish you a wonderful Christmas!",
    "Even the elves are cheering for your progress today.",
    "May your week be light, bright, and full of cheer!",
    "Sleigh bells say you deserve a cozy holiday break.",
  ],

  /** Left Santa (dancing) — distinct New Year wishes (Dec 26 – Jan 7). */
  leftNewYearMessages: [
    "Stepping into the New Year with good vibes!",
    "Here is to big dreams and smooth shipping ahead.",
    "Dancing into a fresh year — make it a great one!",
    "New calendar, new energy, endless possibilities!",
    "Wishing you bright mornings and bold wins all year.",
    "Cheers from the dance floor at the North Pole!",
    "Keep glowing — this is going to be your best year!",
  ],
} as const;

export type SantaSide = "right" | "left";
export type SantaSeason = "christmas" | "newYear";

export function getSantaSeason(date: Date = new Date()): SantaSeason {
  const month = date.getMonth(); // 0 = Jan, 11 = Dec
  const day = date.getDate();

  if (month === 11 && day >= 26) return "newYear";
  if (month === 0 && day <= 7) return "newYear";
  return "christmas";
}

export function getSantaMessagesForSide(
  side: SantaSide,
  date: Date = new Date()
): readonly string[] {
  const season = getSantaSeason(date);
  if (side === "left") {
    return season === "newYear"
      ? SANTA_CONFIG.leftNewYearMessages
      : SANTA_CONFIG.leftChristmasMessages;
  }
  return season === "newYear"
    ? SANTA_CONFIG.rightNewYearMessages
    : SANTA_CONFIG.rightChristmasMessages;
}

export function pickRandomFromPool(
  pool: readonly string[],
  current?: string
): string {
  if (pool.length <= 1) return pool[0] ?? "Ho ho ho! Happy holidays!";
  let next = pool[Math.floor(Math.random() * pool.length)];
  let guard = 0;
  while (next === current && guard < 8) {
    next = pool[Math.floor(Math.random() * pool.length)];
    guard++;
  }
  return next;
}
