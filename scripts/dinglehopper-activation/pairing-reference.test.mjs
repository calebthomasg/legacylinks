import test from 'node:test';
import assert from 'node:assert/strict';
import { createPairingReference } from './pairing-reference.mjs';

function setup(options = {}) {
  let time = 0;
  let consent = false;
  const policy = ({ actorId, profileId }) =>
    actorId === 'adult-a' && (profileId === 'adult-a' || (profileId === 'child-a' && consent))
    || actorId === 'adult-b' && profileId === 'adult-b';
  const service = createPairingReference({ mayAssign: policy, mayRevoke: policy, now: () => time, ...options });
  return { service, device: service.provisionTestDevice('demo-device-a'), other: service.provisionTestDevice('demo-device-b'), advance: ms => time += ms, setConsent: value => consent = value };
}

function expectCode(code, fn) { assert.throws(fn, err => err.code === code); }
function start(s) { return s.service.start(s.device); }
function claim(s, p, overrides = {}) { return s.service.claim({ actorId: 'adult-a', profileId: 'adult-a', token: p.token, ...overrides }); }
function confirm(s, p) { return s.service.confirm({ ...s.device, sessionId: p.sessionId }); }

test('adult registration: claim does not register until device confirms', () => {
  const s = setup(), p = start(s);
  assert.match(p.pin, /^\d{6}$/);
  assert.equal(p.token.length, 43);
  assert.equal(s.service.registration(s.device), null);
  assert.equal(claim(s, p).state, 'claimed');
  assert.equal(s.service.registration(s.device), null);
  assert.equal(confirm(s, p).profileId, 'adult-a');
  assert.equal(s.service.registration(s.device).profileId, 'adult-a');
});

test('manual six-digit code works without QR token', () => {
  const s = setup(), p = start(s);
  s.service.claim({ actorId: 'adult-a', profileId: 'adult-a', pin: p.pin });
  assert.equal(confirm(s, p).profileId, 'adult-a');
});

test('managed child requires explicit guardian consent and correct family authorization', () => {
  const s = setup(), p = start(s);
  expectCode('CLAIM_REJECTED', () => claim(s, p, { profileId: 'child-a' }));
  s.setConsent(true);
  expectCode('CLAIM_REJECTED', () => claim(s, p, { actorId: 'adult-b', profileId: 'child-a' }));
  claim(s, p, { profileId: 'child-a' });
  assert.equal(confirm(s, p).profileId, 'child-a');
});

test('withdrawn consent prevents confirmation after claim', () => {
  const s = setup(), p = start(s);
  s.setConsent(true);
  claim(s, p, { profileId: 'child-a' });
  s.setConsent(false);
  expectCode('CLAIM_REJECTED', () => confirm(s, p));
  assert.equal(s.service.registration(s.device), null);
});

test('another profile cannot be silently selected', () => {
  const s = setup(), p = start(s);
  expectCode('CLAIM_REJECTED', () => claim(s, p, { profileId: 'adult-b' }));
});

test('missing actor and missing device proof are rejected', () => {
  const s = setup(), p = start(s);
  expectCode('AUTH_REQUIRED', () => claim(s, p, { actorId: null }));
  expectCode('DEVICE_AUTH_REQUIRED', () => s.service.start({ deviceId: s.device.deviceId, credential: 'wrong' }));
});

test('claim and confirmation cannot be replayed', () => {
  const s = setup(), p = start(s);
  claim(s, p);
  expectCode('CLAIM_REJECTED', () => s.service.claim({ actorId: 'adult-b', profileId: 'adult-b', pin: p.pin }));
  confirm(s, p);
  expectCode('ALREADY_REGISTERED', () => confirm(s, p));
  expectCode('ALREADY_REGISTERED', () => start(s));
});

test('only original device can confirm or inspect its session', () => {
  const s = setup(), p = start(s);
  claim(s, p);
  expectCode('SESSION_NOT_FOUND', () => s.service.confirm({ ...s.other, sessionId: p.sessionId }));
  expectCode('SESSION_NOT_FOUND', () => s.service.status({ ...s.other, sessionId: p.sessionId }));
  assert.equal(confirm(s, p).profileId, 'adult-a');
});

test('expired unclaimed code cannot be used', () => {
  const s = setup({ ttlMs: 100 }), p = start(s);
  s.advance(100);
  assert.equal(s.service.status({ ...s.device, sessionId: p.sessionId }).state, 'expired');
  expectCode('CLAIM_REJECTED', () => claim(s, p));
});

test('expiry between claim and confirmation is enforced', () => {
  const s = setup({ ttlMs: 100 }), p = start(s);
  claim(s, p);
  s.advance(100);
  expectCode('NOT_CONFIRMABLE', () => confirm(s, p));
});

test('new code and cancellation retire older activation attempts', () => {
  const s = setup(), p = start(s), next = start(s);
  assert.equal(s.service.status({ ...s.device, sessionId: p.sessionId }).state, 'cancelled');
  expectCode('CLAIM_REJECTED', () => claim(s, p));
  s.service.cancel({ ...s.device, sessionId: next.sessionId });
  expectCode('CLAIM_REJECTED', () => claim(s, next));
});

test('retry/status after connection interruption does not expose PIN or profile', () => {
  const s = setup(), p = start(s);
  claim(s, p);
  assert.deepEqual(s.service.status({ ...s.device, sessionId: p.sessionId }), { sessionId: p.sessionId, expiresAt: p.expiresAt, state: 'claimed' });
  confirm(s, p);
  assert.equal(s.service.registration(s.device).profileId, 'adult-a');
});

test('incorrect attempts are limited and recover after the window', () => {
  const s = setup({ maxAttempts: 2, attemptWindowMs: 50 }), p = start(s);
  for (let i = 0; i < 2; i++) expectCode('CLAIM_REJECTED', () => claim(s, p, { token: 'invalid' }));
  expectCode('RATE_LIMITED', () => claim(s, p));
  s.advance(50);
  claim(s, p);
  assert.equal(confirm(s, p).profileId, 'adult-a');
});

test('revocation must be authorized and explicit before reassignment', () => {
  const s = setup(), p = start(s);
  claim(s, p);
  confirm(s, p);
  expectCode('REVOKE_REJECTED', () => s.service.revoke({ actorId: 'adult-b', deviceId: s.device.deviceId }));
  assert.equal(s.service.revoke({ actorId: 'adult-a', deviceId: s.device.deviceId }).state, 'unregistered');
  const next = start(s);
  claim(s, next, { actorId: 'adult-b', profileId: 'adult-b' });
  assert.equal(confirm(s, next).profileId, 'adult-b');
});

test('multiple devices cannot have the same active manual code', () => {
  const s = setup(), p = start(s), q = s.service.start(s.other);
  assert.notEqual(q.pin, p.pin);
});
