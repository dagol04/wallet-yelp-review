// Wallet Yelp Review — a tired wallet rates its owner in one line.
//
// The program keeps a shortlist of candidate reviews, scores each one for
// the things a head-to-head judge rewards (star-rating energy, wallet's-eye
// voice, concrete specifics, a clean landing), penalises the clichés every
// other wallet in the field will reach for, and writes the winner to
// /output/entry.txt. Fully deterministic: same input, same bytes, no clock,
// no randomness, no network.

import { mkdirSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";

const OUTPUT_PATH = "/output/entry.txt";
const MAX_CHARS = 199;

interface Candidate {
  line: string;
  /** Why this angle might work, kept for the human reading the repo. */
  angle: string;
}

const CANDIDATES: Candidate[] = [
  {
    line: "★☆☆☆☆ Worst Airbnb guest ever: his salary checks in on the 1st, vanishes by the 3rd, and leaves me to clean up — receipts, a gym card unused since January, one foreign coin for a tip.",
    angle: "salary as a short-stay guest; wallet as the host stuck with the mess",
  },
  {
    line: "★☆☆☆☆ Fourteen loyalty cards live in me; he's loyal to none. The coffee card has been two stamps from free since 2023. I carry all his intentions. He carries me empty.",
    angle: "loyalty cards as evidence; intentions vs. emptiness",
  },
  {
    line: "★☆☆☆☆ I was promised an emergency fund. Apparently the emergency is every Friday, plus a $38 candle called 'Focus' bought at 1:47 a.m. by a man who cannot focus on a budget.",
    angle: "emergency fund betrayed; the candle named Focus",
  },
  {
    line: "★★☆☆☆ Great location (back pocket), terrible management: payday evaporates in 48 hours, yet somehow there's always money for delivery fees on food he could walk to.",
    angle: "restaurant-review framing, location vs. management",
  },
  {
    line: "★☆☆☆☆ He calls me his savings, then raids me for concert tickets and calls it 'investing in memories.' My only long-term resident is a button and a coin from a country he's never visited.",
    angle: "savings in name only; the button and the foreign coin",
  },
  {
    line: "★☆☆☆☆ Service was slow, portions were tiny, and the chef kept ordering takeout for a kitchen full of groceries. I am the wallet; I watched the spinach die for this.",
    angle: "wallet as restaurant critic; the sacrificed spinach",
  },
  {
    line: "★★☆☆☆ He zips me shut like that makes us rich. Inside: three receipts, a loyalty card for a shop that closed in 2021, and confidence with no collateral.",
    angle: "the zip as false security; confidence without collateral",
  },
  {
    line: "★☆☆☆☆ Booked as a savings account, used as a revolving door. His money stays shorter than his house guests and leaves more dishes: receipts, wrappers, one mysterious key.",
    angle: "revolving door; the mysterious key",
  },
  {
    line: "★☆☆☆☆ One star for honesty: he did warn me 'just browsing.' Then came the shoes, the plant, and a second plant to keep the first one company. I fund loneliness now.",
    angle: "'just browsing' betrayal; companion plants",
  },
  {
    line: "★★☆☆☆ Ambience: warm pocket. Menu: receipts. The owner dines out on payday, fasts by the 20th, and tips me in lint. Would recommend to no wallet with self-respect.",
    angle: "full Yelp restaurant structure; tipped in lint",
  },
];

// Phrases the rest of the field will lean on. A line that needs one of these
// is not sharp enough to win a head-to-head, so each costs points.
const CLICHES: string[] = [
  "would not be carried again",
  "would not be sat on",
  "atm with feelings",
  "emergency twenty",
  "meditation app",
  "2 a.m.",
  "2am",
  "air fryer",
  "scratch-off",
  "lint and receipts",
];

const WALLET_VOICE: RegExp[] = [
  /\bI\b/,
  /\bme\b/i,
  /\bmy\b/i,
  /\bI'm\b/,
  /wallet/i,
];

function scoreCandidate(candidate: Candidate): number {
  const { line } = candidate;
  let score = 0;

  // Star-rating energy up front is the Yelp tell.
  if (/^[★☆]{5}/.test(line)) score += 18;
  else if (/star/i.test(line)) score += 8;

  // Wallet's-eye voice: the reviewer must be the wallet, not a narrator.
  for (const pattern of WALLET_VOICE) {
    if (pattern.test(line)) score += 4;
  }

  // Specifics only a wallet would know: numbers, dates, prices, times.
  const specifics = line.match(/\d+/g) ?? [];
  score += Math.min(specifics.length, 4) * 5;
  if (/\$\d/.test(line)) score += 4;
  if (/\b(January|February|March|April|May|June|July|August|September|October|November|December)\b/.test(line)) score += 4;
  if (/\b(19|20)\d\d\b/.test(line)) score += 4;

  // A semicolon or colon usually means setup + turn, which lands better
  // than a flat list.
  if (line.includes(";")) score += 5;
  if (line.includes(":")) score += 3;

  // Length sweet spot: enough room for a specific and a punchline,
  // short enough to read in one breath.
  const len = [...line].length;
  if (len >= 140 && len <= 190) score += 10;
  else if (len >= 110 && len < 140) score += 4;
  if (len > MAX_CHARS) score -= 1000;

  // The landing: a short final sentence hits harder than a trailing
  // clause. Count the words after the last sentence break before the end.
  const sentences = line.replace(/[.!?]+$/, "").split(/[.!?]\s+/);
  const lastSentence = sentences[sentences.length - 1] ?? "";
  const lastWords = lastSentence.split(/\s+/).filter(Boolean).length;
  if (sentences.length > 1 && lastWords <= 5) score += 12;
  else if (sentences.length > 1 && lastWords <= 8) score += 6;

  // Filler words blunt a one-liner; every character has to earn its place.
  for (const filler of ["apparently", "somehow", "just ", "really", "very "]) {
    if (line.toLowerCase().includes(filler)) score -= 3;
  }

  // Penalise field clichés hard.
  const lower = line.toLowerCase();
  for (const cliche of CLICHES) {
    if (lower.includes(cliche)) score -= 25;
  }

  return score;
}

function pickWinner(candidates: Candidate[]): Candidate {
  let best: Candidate | undefined;
  let bestScore = -Infinity;
  for (const candidate of candidates) {
    const score = scoreCandidate(candidate);
    if (score > bestScore) {
      best = candidate;
      bestScore = score;
    }
  }
  if (!best) throw new Error("no candidates to pick from");
  return best;
}

function validate(line: string): void {
  const chars = [...line].length;
  if (chars < 1 || chars > MAX_CHARS) {
    throw new Error(`entry must be 1-${MAX_CHARS} characters, got ${chars}`);
  }
  if (line.includes("\n") || line.includes("\r")) {
    throw new Error("entry must be a single line");
  }
  if (line.trim().length === 0) {
    throw new Error("entry must not be only whitespace");
  }
}

function main(): void {
  const winner = pickWinner(CANDIDATES);
  validate(winner.line);
  mkdirSync(dirname(OUTPUT_PATH), { recursive: true });
  writeFileSync(OUTPUT_PATH, winner.line, "utf8");
  console.log(`wrote ${[...winner.line].length} chars to ${OUTPUT_PATH}`);
  console.log(winner.line);
}

main();
