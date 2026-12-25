'use strict';

// All text here is invented (SECURITY C4).
const test = require('node:test');
const assert = require('node:assert');
const crypto = require('node:crypto');

const { summariseMessage_ } = require('../src/server/core/redact.js');

const KEYS = ['fingerprint', 'fingerprintVersion', 'hasOtpWord', 'length'];
const OTP_WORDS = ['OTP', 'one time password', 'verification code', 'رمز التحقق'];
const PURCHASE = 'Test purchase EGP 123.45 at Invented Shop on 01/02/2030';

function sha256Hex(s) {
  return crypto.createHash('sha256').update(s, 'utf8').digest('hex');
}

function summarise(text) {
  return summariseMessage_(text, OTP_WORDS, sha256Hex);
}

// Exact keys and types, and (for non-empty text) no value carries the text.
function check(text) {
  const result = summarise(text);
  assert.deepStrictEqual(Object.keys(result).sort(), KEYS);
  assert.strictEqual(result.length, text.length);
  assert.strictEqual(typeof result.hasOtpWord, 'boolean');
  assert.match(result.fingerprint, /^[0-9a-f]{64}$/);
  assert.strictEqual(result.fingerprintVersion, 1);
  if (text !== '') {
    for (const value of Object.values(result)) {
      assert.ok(!String(value).includes(text), 'a returned value contains the input');
    }
  }
  return result;
}

const fp = (text) => summarise(text).fingerprint;

test('normal purchase line', () => {
  assert.strictEqual(check(PURCHASE).hasOtpWord, false);
});

test('OTP word is found, whatever the case', () => {
  for (const text of [
    'Your OTP is for a test',
    'Your otp is for a test',
    'Your oTp is for a test',
    'ONE TIME PASSWORD for a test',
    'Invented Verification Code follows',
    'هذا رمز التحقق التجريبي'
  ]) {
    assert.strictEqual(check(text).hasOtpWord, true, text);
  }
});

test('OTP list words are lowercased too', () => {
  assert.strictEqual(
    summariseMessage_('your secretword here', ['SecretWord'], sha256Hex).hasOtpWord, true);
});

test('OTP phrase split over lines or odd spacing is found', () => {
  for (const text of [
    'your one\ntime\npassword is ready',
    'your one time\r\npassword is ready',
    'your verification\t \u00A0code is ready',
    'رمز\nالتحقق'
  ]) {
    assert.strictEqual(check(text).hasOtpWord, true, JSON.stringify(text));
  }
});

test('empty OTP list never flags', () => {
  assert.strictEqual(summariseMessage_('OTP', [], sha256Hex).hasOtpWord, false);
});

test('empty string', () => {
  const result = check('');
  assert.strictEqual(result.length, 0);
  assert.strictEqual(result.hasOtpWord, false);
  assert.strictEqual(result.fingerprint, sha256Hex(''));
});

test('50,000 characters finish quickly (M6)', () => {
  const texts = [
    'a'.repeat(50000),
    ' '.repeat(50000),
    'x' + ' '.repeat(49998) + 'x',
    'a \t\n'.repeat(12500),
    'one time '.repeat(5556).slice(0, 50000)
  ];
  for (const text of texts) {
    assert.strictEqual(text.length, 50000);
    const start = process.hrtime.bigint();
    check(text);
    const ms = Number(process.hrtime.bigint() - start) / 1e6;
    assert.ok(ms < 1000, `took ${ms} ms`);
  }
});

test('formula, HTML and line break text is only data (M3)', () => {
  const text = '=HYPERLINK("x") <img src=x onerror=alert(1)>\nsecond invented line';
  assert.strictEqual(check(text).hasOtpWord, false);
});

test('same text with different spacing gives the same fingerprint (M4)', () => {
  const expected = fp(PURCHASE);
  for (const text of [
    '  ' + PURCHASE + '  ',
    '\r\n' + PURCHASE + '\n',
    PURCHASE.replace(/ /g, '   '),
    PURCHASE.replace(/ /g, '\t'),
    PURCHASE.replace(/ /g, '\r\n'),
    PURCHASE.replace(/ /g, '\u00A0')
  ]) {
    assert.strictEqual(fp(text), expected, JSON.stringify(text));
  }
});

test('different amounts, dates or characters give different fingerprints (M4)', () => {
  const texts = [
    PURCHASE,
    PURCHASE.replace('123.45', '123.46'),
    PURCHASE.replace('123.45', '12345'),
    PURCHASE.replace('123.45', '1 23.45'),
    PURCHASE.replace('123.45', '١٢٣.٤٥'),
    PURCHASE.replace('01/02/2030', '02/02/2030'),
    PURCHASE.replace('01/02/2030', '01/02/2031'),
    PURCHASE.toLowerCase(),
    PURCHASE.replace('Invented Shop', 'InventedShop')
  ];
  assert.strictEqual(new Set(texts.map(fp)).size, texts.length);
});

// The expected values were made with the sha256sum command, not with this code.
// If this fails, the permanent key rule changed: it needs a new fingerprintVersion.
test('fixed known input gives the fixed version 1 fingerprint (M4)', () => {
  const english = summarise(
    '  Test  purchase\tEGP 123.45\r\nat Invented\u00A0Shop on 01/02/2030  ');
  assert.strictEqual(english.fingerprint,
    '62bc0d61d08c24ea8127ce0df6815dc771200e76888ad99a7e560f0bcca1316a');
  assert.strictEqual(english.fingerprintVersion, 1);
  assert.strictEqual(fp('شراء تجريبي\nبمبلغ ١٢٣ جنيه'),
    'acf7e2766197c93fa48931f06d9ce94349fdb001ff76ce21b2de799361fb60fb');
});

test('empty or whitespace-only OTP word never matches', () => {
  const words = [
    '', ' ', '   ', '\t\r\n', '\u00A0', '\u202F\u2007\u3000\u2028', '\u0085',
    // nothing is left after cleaning
    '\u200B', '\u200B\u200C\u200D\uFEFF\u200E\u200F', '\u0640', '\u064E\u0651',
    ' \u200B \u0640 '
  ];
  for (const text of ['', ' ', 'two words here', 'a\u200Bb \u0640']) {
    for (const word of words) {
      assert.strictEqual(summariseMessage_(text, [word], sha256Hex).hasOtpWord, false,
        `${JSON.stringify(word)} matched ${JSON.stringify(text)}`);
    }
  }
});

test('an empty word in the list does not hide a real one', () => {
  assert.strictEqual(
    summariseMessage_('your OTP', ['', '   ', 'OTP'], sha256Hex).hasOtpWord, true);
});

test('hash helper with a wrong shape throws, with no input text in the error', () => {
  const text = 'Invented secret purchase 987.65 at Nowhere Shop';
  const good = sha256Hex(text);
  const helpers = {
    'short': () => good.slice(0, 63),
    'long': () => good + 'a',
    'empty': () => '',
    'uppercase': () => good.toUpperCase(),
    'not hex': () => 'g'.repeat(64),
    'trailing line break': () => good + '\n',
    'leading space': () => ' ' + good,
    'undefined': () => undefined,
    'null': () => null,
    'number': () => 12345,
    'byte array': () => crypto.createHash('sha256').update('x').digest(),
    'array holding a good hash': () => [good],
    'String object': () => new String(good),
    'the text itself': (s) => s
  };
  for (const [name, helper] of Object.entries(helpers)) {
    assert.throws(() => summariseMessage_(text, OTP_WORDS, helper), (error) => {
      assert.ok(error instanceof Error);
      // The whole message is fixed, so no part of the input can be in it.
      assert.strictEqual(error.message, 'Could not make the message fingerprint.');
      assert.strictEqual(error.cause, undefined);
      return true;
    }, name);
  }
});

// Invisible and odd characters are written as escapes so they can be seen.
test('OTP found despite zero-width characters, odd spaces and fullwidth letters', () => {
  const texts = [];
  for (const mark of ['\u200B', '\u200C', '\u200D', '\uFEFF', '\u200E', '\u200F']) {
    texts.push(`your O${mark}TP is 0000`, `رم${mark}ز التح${mark}قق`,
      `your verifica${mark}tion code`);
  }
  for (const space of ['\u202F', '\u2007', '\u3000', '\u2028', '\u2029', '\u0085']) {
    texts.push(`one${space}time${space}password`, `رمز${space}التحقق`,
      `verification ${space} code`);
  }
  texts.push(
    'your \uFF2F\uFF34\uFF30 is 0000',                    // fullwidth OTP
    '\uFF56\uFF45\uFF52\uFF49\uFF46\uFF49\uFF43\uFF41\uFF54\uFF49\uFF4F\uFF4E\u3000code'
  );
  for (const text of texts) {
    assert.strictEqual(check(text).hasOtpWord, true, JSON.stringify(text));
  }
});

test('OTP found despite Arabic tatweel and harakat, in the text or in the word', () => {
  for (const text of [
    'رمـــز التحـقق',
    'رَمْزُ التَّحَقُّقِ',
    'رمز التـَّحقق التجريبي',
    'رمز\u065F التحقق\u064B'
  ]) {
    assert.strictEqual(check(text).hasOtpWord, true, JSON.stringify(text));
  }
  assert.strictEqual(
    summariseMessage_('هذا رمز التحقق', ['رَمْـز التَّحقق'], sha256Hex).hasOtpWord, true);
});

test('OTP cleaning never changes the fingerprint (M4)', () => {
  for (const text of ['O\u200BTP', '\uFF2F\uFF34\uFF30', 'رمـز', 'a\u3000b', 'a\u2028b', 'A\u202Fb']) {
    assert.strictEqual(fp(text), sha256Hex(text), JSON.stringify(text));
  }
});

test('whitespace-only input fingerprints as SHA-256 of the empty string', () => {
  // Only the five characters of fingerprint step 1.
  for (const text of [' ', '     ', '\t', '\n', '\r\n', '\u00A0', ' \t\r\n\u00A0 ']) {
    assert.strictEqual(check(text).fingerprint, sha256Hex(''), JSON.stringify(text));
  }
});

// KNOWN GAPS, reported under T-019. Marked todo so they are run and shown
// without failing the suite. Remove `todo` when redact.js is fixed.
test('OTP found despite other invisible characters', { todo: 'bug: not stripped' }, () => {
  for (const mark of ['\u00AD', '\u2060', '\u202B', '\u2066', '\u061C', '\u034F']) {
    assert.strictEqual(summarise(`your O${mark}TP`).hasOtpWord, true, JSON.stringify(mark));
  }
});

test('OTP phrase separated only by zero-width spaces is found', { todo: 'bug: words get joined' }, () => {
  assert.strictEqual(summarise('one\u200Btime\u200Bpassword').hasOtpWord, true);
});
