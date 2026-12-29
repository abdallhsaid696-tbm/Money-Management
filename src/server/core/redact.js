/**
 * Summary of a bank message that is safe to keep or print: never the text itself.
 *
 * RULE FOR EVERY FILE IN src/server/core/
 *   - Pure functions only: the result depends only on the arguments.
 *   - No Google calls, no Node require, no clock, no logging.
 *   - The file ends with the same export guard, so Apps Script (which has no
 *     `module`) and Node can both load it unchanged:
 *       if (typeof module !== 'undefined') { module.exports = { name_ }; }
 *
 * FINGERPRINT, VERSION 1
 * This is the permanent "same message only once" key (SECURITY M4). Do not
 * change these steps. A new rule needs a new fingerprintVersion.
 *   1. Replace every run of these characters with one space (U+0020):
 *      tab (U+0009), line feed (U+000A), carriage return (U+000D),
 *      space (U+0020), no-break space (U+00A0).
 *   2. Remove the space at the start and at the end, if there is one.
 *   3. fingerprint = sha256Hex(result of step 2).
 * Nothing else changes: letter case, digits (Western and Arabic digits stay
 * different), punctuation and every other character are kept. Spaces are never
 * removed from between characters, so different amounts or dates stay different.
 *
 * OTP WORDS
 * The text and each word are cleaned the same way, for this match only (never
 * for the fingerprint):
 *   1. normalize('NFKC'), so fullwidth letters become plain ones.
 *   2. Invisible format characters (Unicode Cf), U+034F, tatweel (U+0640) and
 *      Arabic marks (U+064B-U+065F) are removed; a second copy has a space
 *      in their place, and a word found in either copy counts.
 *   3. Replace every run of whitespace (\s and U+0085) with one space.
 *   4. Trim, then lowercase.
 * Then includes() is used; no regex is built from the words. A word that is
 * empty after cleaning never matches.
 *
 * @param {string} text The message text. The caller guarantees it is a string
 *     and applies the length limit.
 * @param {string[]} otpWords Words or phrases that mark a one-time code message.
 *     The caller guarantees it is an array of strings.
 * @param {function(string): string} sha256Hex Returns SHA-256 of the string as
 *     64 lowercase hex characters.
 * @return {{length: number, hasOtpWord: boolean, fingerprint: string,
 *     fingerprintVersion: number}} length is that of the original text, counted
 *     in UTF-16 units (some characters, such as emoji, count as 2).
 * @throws {Error} If sha256Hex returns anything else. The error message holds no
 *     message text.
 */
function summariseMessage_(text, otpWords, sha256Hex) {
  var normalised = text
    .replace(/[\t\n\r \u00A0]+/g, ' ')
    .replace(/^ | $/g, '');
  var fingerprint = sha256Hex(normalised);
  if (typeof fingerprint !== 'string' || !/^[0-9a-f]{64}$/.test(fingerprint)) {
    throw new Error('Could not make the message fingerprint.');
  }
  var haystacks = [cleanForOtpMatch_(text), cleanForOtpMatch_(text, ' ')];

  return {
    length: text.length,
    hasOtpWord: otpWords.some(function (word) {
      var needle = cleanForOtpMatch_(word);
      return needle !== '' && haystacks.some(function (h) { return h.includes(needle); });
    }),
    fingerprint: fingerprint,
    fingerprintVersion: 1
  };
}

/**
 * Cleaning used only to look for OTP words. See OTP WORDS above.
 * gap replaces invisible characters: '' joins a word split by one, ' ' keeps
 * apart words separated only by one, so both readings are tried.
 */
function cleanForOtpMatch_(value, gap) {
  return value
    .normalize('NFKC')
    .replace(/[\p{Cf}\u034F\u0640\u064B-\u065F]/gu, gap || '')
    .replace(/[\s\u0085]+/g, ' ')
    .trim()
    .toLowerCase();
}

if (typeof module !== 'undefined') { module.exports = { summariseMessage_ }; }
