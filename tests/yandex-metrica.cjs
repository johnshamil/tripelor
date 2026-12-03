const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');

const js = ts.transpileModule(fs.readFileSync('lib/yandex-metrica.ts', 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;

function storage() {
  const values = new Map();
  return {
    values, failWrite: false, failRead: false,
    getItem(key) { if (this.failRead) throw Error('Storage unavailable'); return values.get(key) ?? null; },
    setItem(key, value) { if (this.failWrite) throw Error('Storage unavailable'); values.set(key, value); },
  };
}

function harness({ href = 'https://www.tripelor.com/ru', referrer = '', local = storage(), session = storage() } = {}) {
  const calls = [], scripts = [], timers = new Map();
  let timerId = 0;
  const window = {
    location: { href }, localStorage: local, sessionStorage: session,
    dispatchEvent() {},
    setTimeout(callback, delay) { const id = ++timerId; timers.set(id, { callback, delay }); return id; },
    clearTimeout(id) { timers.delete(id); },
  };
  const document = {
    referrer,
    head: { appendChild(script) { scripts.push(script); } },
    createElement(type) {
      assert.equal(type, 'script');
      return { onload: null, onerror: null, remove() { this.removed = true; } };
    },
  };
  const module = { exports: {} };
  new Function('module', 'exports', 'window', 'document', 'Event', js)(module, module.exports, window, document, class Event {});
  const api = module.exports;
  let acknowledge = true;
  const ym = (...args) => {
    calls.push(args);
    if (args[1] === 'reachGoal' && acknowledge) args[4]();
  };
  return {
    api, window, document, calls, scripts, timers, local, session,
    load() { window.ym = ym; scripts.at(-1).onload?.(); },
    grant() { api.setYandexChoice('granted'); this.load(); },
    goals() { return calls.filter(call => call[1] === 'reachGoal'); },
    setAcknowledge(value) { acknowledge = value; },
  };
}

async function main() {
  const h = harness();
  const { api } = h;
  for (const path of ['/account', '/account/trip-requests', '/admin/analytics', '/auth/social-callback', '/login', '/signup', '/reset-password', '/pay/private', '/quote/private', '/quotation/private', '/partner-quote/private', '/story/private', '/booking/confirmation?name=PRIVATE', '/unreviewed-route']) {
    assert.equal(api.sanitizedMetricaUrl(`https://www.tripelor.com${path}`), null, path);
  }
  for (const input of ['https://evil.test/ru', 'http://www.tripelor.com/ru', 'https://www.tripelor.com:8443/ru', 'https://guest:secret@www.tripelor.com/ru']) {
    assert.equal(api.sanitizedMetricaUrl(input), null, input);
  }
  assert.equal(api.sanitizedMetricaUrl('https://tripelor.com/ru?utm_source=yandex&utm_medium=cpc&utm_campaign=tripelor_russia_ru&utm_term=PRIVATE&name=PRIVATE&ref=PRIVATE&yclid=123456#PRIVATE'), 'https://www.tripelor.com/ru?utm_source=yandex&utm_medium=cpc&utm_campaign=tripelor_russia_ru&yclid=123456');
  assert.equal(api.sanitizedMetricaUrl('https://www.tripelor.com/ru?utm_source=PRIVATE&utm_campaign=PRIVATE&yclid=PRIVATE'), 'https://www.tripelor.com/ru');
  assert.equal(api.sanitizedMetricaUrl('https://www.tripelor.com/my-trip?quote=PRIVATE&rooms=PRIVATE'), 'https://www.tripelor.com/my-trip');
  assert.equal(api.sanitizedMetricaUrl('https://www.tripelor.com/stays/PRIVATE?email=PRIVATE'), 'https://www.tripelor.com/stays');
  assert.equal(api.sanitizedMetricaReferrer('https://yandex.ru/search/?text=PRIVATE#PRIVATE'), 'https://yandex.ru/');
  assert.equal(api.sanitizedMetricaReferrer('https://www.tripelor.com/booking/confirmation?name=PRIVATE'), 'https://www.tripelor.com/');
  assert.equal(api.sanitizedMetricaReferrer('https://private.example.test/PRIVATE'), 'https://www.tripelor.com/');

  const initial = harness({
    href: 'https://www.tripelor.com/contact?name=PRIVATE_QUERY&utm_source=yandex&utm_term=PRIVATE_SEARCH&yclid=123456#PRIVATE_HASH',
    referrer: 'https://www.tripelor.com/booking/confirmation?name=PRIVATE_REFERRER#PRIVATE_REFERRER_HASH',
  });
  initial.grant();
  const initialPayload = initial.calls.find(call => call[1] === 'init')[2];
  assert.equal(initialPayload.url, 'https://www.tripelor.com/contact?utm_source=yandex&yclid=123456', 'deferred initialization must override the ambient URL');
  assert.equal(initialPayload.referrer, 'https://www.tripelor.com/', 'initialization must use a nonempty sanitized referrer');
  assert.ok(!JSON.stringify(initial.calls).includes('PRIVATE'), 'neither initialization nor manual hit may include sensitive markers');
  initial.window.location.href = 'https://www.tripelor.com/pay/PRIVATE';
  initial.api.syncYandexMetrica();
  initial.window.location.href = 'https://www.tripelor.com/my-trip?quote=PRIVATE_QUOTE#PRIVATE_HASH';
  initial.api.syncYandexMetrica();
  const reinitialPayload = initial.calls.filter(call => call[1] === 'init').at(-1)[2];
  assert.equal(reinitialPayload.url, 'https://www.tripelor.com/my-trip', 'reinitialization must also override the ambient URL');
  assert.equal(reinitialPayload.referrer, 'https://www.tripelor.com/');
  assert.ok(!JSON.stringify(initial.calls).includes('PRIVATE'));

  h.api.syncYandexMetrica();
  assert.equal(h.scripts.length, 0, 'unknown consent must not load the vendor');
  h.api.setYandexChoice('declined');
  assert.equal(h.scripts.length, 0, 'declining must not load the vendor');
  h.api.setYandexChoice('granted');
  assert.equal(h.scripts.length, 1);
  assert.equal(h.scripts[0].referrerPolicy, 'no-referrer');
  assert.deepEqual(h.window.ym.a, undefined, 'do not queue init/hits while loading');
  const validCart = { kind: 'cart', ok: true, result: { bookingReference: 'TEST-CART', total: 100, guestName: 'PRIVATE', email: 'PRIVATE' } };
  await h.api.reportAcceptedEnquiry(validCart);
  h.load();
  assert.equal(h.goals().length, 0, 'do not replay enquiries accepted before readiness');
  const init = h.calls.find(call => call[1] === 'init')[2];
  assert.equal(init.defer, true);
  for (const setting of ['webvisor', 'clickmap', 'ecommerce', 'trackLinks', 'trackHash', 'accurateTrackBounce', 'sendTitle', 'childIframe']) assert.equal(init[setting], false);
  assert.equal(h.calls.find(call => call[1] === 'hit')[3].title, 'Tripelor');
  h.api.syncYandexMetrica();
  assert.equal(h.calls.filter(call => call[1] === 'hit').length, 1, 'repeat renders must not duplicate a hit');

  for (const input of [
    { ...validCart, ok: false },
    { ...validCart, result: { error: 'Failed' } },
    { ...validCart, result: { bookingReference: '', total: 100 } },
    { ...validCart, result: { bookingReference: 'TEST', total: '100' } },
    { kind: 'booking', ok: true, result: { bookingReference: 'TEST' } },
    { kind: 'booking', ok: false, result: { success: true, bookingReference: 'TEST' } },
    { kind: 'contact', ok: true, result: { success: true }, enquiryType: 'Existing booking', submissionKey: 'test' },
    { kind: 'contact', ok: true, result: { success: true }, enquiryType: 'Travel agent / partnership', submissionKey: 'test' },
    { kind: 'contact', ok: true, result: { success: false }, enquiryType: 'Guesthouse stay', submissionKey: 'test' },
  ]) await h.api.reportAcceptedEnquiry(input);
  assert.equal(h.goals().length, 0, 'failures and non-lead contact messages must not count');
  await h.api.reportAcceptedEnquiry(validCart);
  await h.api.reportAcceptedEnquiry(validCart);
  assert.equal(h.goals().length, 1, 'idempotent cart retry must count once');
  await h.api.reportAcceptedEnquiry({ kind: 'booking', ok: true, result: { success: true, bookingReference: 'TEST-BOOKING', fullName: 'PRIVATE', finalTotal: 987 } });
  await h.api.reportAcceptedEnquiry({ kind: 'contact', ok: true, result: { success: true }, enquiryType: 'Guesthouse stay', submissionKey: 'test-new-lead' });
  assert.equal(h.goals().length, 3);
  for (const call of h.goals()) {
    assert.equal(call[0], 114849211);
    assert.equal(call[2], 'booking_enquiry_success');
    assert.deepEqual(call[3], {}, 'no form data or identifiers in goal parameters');
  }
  assert.ok(!JSON.stringify(h.calls).includes('PRIVATE'));
  assert.ok(!JSON.stringify(h.calls).includes('TEST-CART'));

  const reload = harness({ local: h.local, session: h.session });
  reload.api.syncYandexMetrica(); reload.load();
  await reload.api.reportAcceptedEnquiry(validCart);
  assert.equal(reload.goals().length, 0, 'session de-duplication survives a page reload');

  h.setAcknowledge(false);
  const pending = h.api.reportAcceptedEnquiry({ ...validCart, result: { bookingReference: 'TEST-TIMEOUT', total: 100 } });
  assert.equal(h.timers.size, 1);
  const timer = [...h.timers.values()][0];
  assert.equal(timer.delay, 600);
  timer.callback();
  await pending;
  assert.equal(h.timers.size, 0, 'a blocked callback must not strand booking navigation');
  h.goals().at(-1)[4](); // A late vendor callback must be harmless.

  h.window.location.href = 'https://www.tripelor.com/pay/PRIVATE?name=PRIVATE';
  h.api.syncYandexMetrica();
  assert.equal(h.calls.at(-1)[1], 'destruct');
  const goalCount = h.goals().length;
  await h.api.reportAcceptedEnquiry({ ...validCart, result: { bookingReference: 'TEST-PRIVATE', total: 100 } });
  assert.equal(h.goals().length, goalCount);
  h.window.location.href = 'https://www.tripelor.com/contact';
  h.api.syncYandexMetrica();
  assert.equal(h.calls.at(-1)[1], 'hit');
  h.local.failWrite = true;
  h.api.setYandexChoice('declined');
  assert.equal(h.api.readYandexChoice(), 'declined', 'storage failure must not override withdrawal with a stored grant');
  assert.equal(h.calls.at(-1)[1], 'destruct');
  await h.api.reportAcceptedEnquiry({ ...validCart, result: { bookingReference: 'TEST-WITHDRAWN', total: 100 } });
  assert.equal(h.goals().length, goalCount);

  for (const stop of ['withdraw', 'private']) {
    const delayed = harness();
    delayed.api.setYandexChoice('granted');
    const oldLoad = delayed.scripts[0].onload;
    if (stop === 'withdraw') delayed.api.setYandexChoice('declined');
    else { delayed.window.location.href = 'https://www.tripelor.com/account'; delayed.api.syncYandexMetrica(); }
    oldLoad();
    assert.equal(delayed.calls.length, 0, `stale script callback after ${stop} must not initialize`);
    assert.equal(delayed.scripts[0].removed, true);
  }

  const blocked = harness();
  blocked.api.setYandexChoice('granted');
  blocked.scripts[0].onerror();
  await blocked.api.reportAcceptedEnquiry(validCart);
  assert.equal(blocked.goals().length, 0, 'script failure must be a no-op for enquiries');

  console.log('PASS: consent gating/withdrawal, failed storage, stale script loads, route exclusion, URL/referrer redaction, fixed campaign attribution, success-only events, session de-duplication, and bounded callback failure. All vendor calls mocked; no external requests.');
}

main().catch(error => { console.error(error); process.exitCode = 1; });
