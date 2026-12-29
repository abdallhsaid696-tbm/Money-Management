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
