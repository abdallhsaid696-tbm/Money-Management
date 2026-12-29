/*
 * Is a fetched price safe to use? (SECURITY P5). Pure, see redact.js.
 * value is pounds for one unit; last is the stored price in e4, or empty.
 */
var RATE_MIN_ = 1;
var RATE_MAX_ = 10000;
var RATE_JUMP_ = 0.15;

function acceptRate_(value, last) {
  if (typeof value !== 'number' || !isFinite(value)) return { problem: 'missing' };
  if (value < RATE_MIN_ || value > RATE_MAX_) return { problem: 'range' };
  var e4 = Math.round(value * 10000);
  if (last > 0 && Math.abs(e4 - last) > last * RATE_JUMP_) return { problem: 'jump' };
  return { e4: e4 };
}

/*
 * The gold reply of api.gramaty.app, as text. Uses "sell", what a shop pays the
 * Owner, in pounds for one gram. All three karats are taken, or none.
 * lastRow is the newest stored price row, or undefined.
 */
var GOLD_KARATS_ = [['g24_pt', '24'], ['g21_pt', '21'], ['g18_pt', '18']];
var GOLD_MIN_ = 100;
var GOLD_MAX_ = 1000000;
var GOLD_STALE_DAYS_ = 7;

function acceptGold_(text, lastRow, today) {
  var reply = null;
  try {
    if (typeof text === 'string' && text.length < 100000) reply = JSON.parse(text);
  } catch (e) {
    reply = null;
  }
  if (!reply || reply.currency !== 'EGP' || reply.unit !== 'gram' || !reply.prices) return { problem: 'missing' };
  var age = (Date.parse(today + 'T00:00:00Z') - Date.parse(String(reply.checked_at).slice(0, 10) + 'T00:00:00Z')) / 86400000;
  if (!(age <= GOLD_STALE_DAYS_)) return { problem: 'stale' };
  var prices = {};
  for (var i = 0; i < GOLD_KARATS_.length; i++) {
    var key = GOLD_KARATS_[i][0];
    var entry = reply.prices[GOLD_KARATS_[i][1]];
    var value = entry && entry.sell;
    if (typeof value !== 'number' || !isFinite(value)) return { problem: 'missing' };
    if (value < GOLD_MIN_ || value > GOLD_MAX_) return { problem: 'range' };
    prices[key] = Math.round(value * 100);
    var last = lastRow && lastRow[key];
    if (last > 0 && Math.abs(prices[key] - last) > last * RATE_JUMP_) return { problem: 'jump' };
  }
  if (!(prices.g24_pt > prices.g21_pt && prices.g21_pt > prices.g18_pt)) return { problem: 'range' };
  return { prices: prices };
}
