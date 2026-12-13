/**
 * In the Flutter app, a failed request inside a handler without try/catch only logs the
 * exception and leaves the UI as it was. `logErrors` reproduces that: the promise's
 * error is written to the console instead of surfacing as an unhandled rejection.
 */
export function logErrors(promiseOrFn) {
  const p =
    typeof promiseOrFn === 'function'
      ? Promise.resolve().then(promiseOrFn)
      : promiseOrFn;
  return Promise.resolve(p).catch(e => {
    console.warn(e && e.message ? e.message : String(e));
  });
}

/** double.tryParse(text) */
export function tryParseDouble(text) {
  const t = String(text ?? '').trim();
  if (t.length === 0) {
    return null;
  }
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}

/** int.tryParse(text) */
export function tryParseInt(text) {
  const t = String(text ?? '').trim();
  if (!/^[-+]?\d+$/.test(t)) {
    return null;
  }
  return parseInt(t, 10);
}

/** text.split(',').map(trim).where(notEmpty) */
export function splitCsv(text) {
  return String(text ?? '')
    .split(',')
    .map(e => e.trim())
    .filter(e => e.length > 0);
}
