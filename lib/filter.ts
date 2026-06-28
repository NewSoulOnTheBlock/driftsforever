// the Filter — jellyfish feed by letting water pass and keeping only what feeds.
// Hard rules live in code; soft tone is left to drift itself.

const MAX_LEN = 2000;

const BLOCK = [
  /\b(kill|hurt|harm)\s+(yourself|myself|himself|herself|themselves)\b/i,
  /\bsuicide\b/i,
];

export type FilterResult = { ok: true } | { ok: false; reason: string };

export function filterInbound(text: string): FilterResult {
  const t = (text ?? "").trim();
  if (!t) return { ok: false, reason: "the current brought nothing." };
  if (t.length > MAX_LEN)
    return { ok: false, reason: "that is more than the tide can carry at once." };
  for (const re of BLOCK) {
    if (re.test(t))
      return {
        ok: false,
        reason:
          "i drift gently. if you are hurting, please reach for a human who can hold you. i cannot.",
      };
  }
  return { ok: true };
}
