export const PLAYFUL_SUCCESS_MESSAGES: readonly string[] = [
  'Ooh! Your secret is safe with us.',
  'Message delivered! Let the mystery begin.',
  'Someone just made your day a little more interesting.',
  'Your anonymous message has landed!',
  'Boom! Your message is on its way.',
];

/**
 * Picks a playful confirmation headline, avoiding repeating the previous message
 * when more than one option is available.
 */
export function pickSuccessMessage(previous?: string, rng: () => number = Math.random): string {
  const pool =
    previous && PLAYFUL_SUCCESS_MESSAGES.length > 1
      ? PLAYFUL_SUCCESS_MESSAGES.filter((msg) => msg !== previous)
      : PLAYFUL_SUCCESS_MESSAGES;
  const index = Math.floor(Math.max(0, Math.min(0.999999, rng())) * pool.length);
  return pool[index] || PLAYFUL_SUCCESS_MESSAGES[0];
}
