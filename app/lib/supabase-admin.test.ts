import test from 'node:test';
import assert from 'node:assert/strict';
import { createAccessToken, tokensMatch } from './supabase-admin.ts';

test('createAccessToken returns an unguessable token', () => {
  const token = createAccessToken();
  assert.equal(typeof token, 'string');
  assert.ok(token.length >= 64);
  assert.notEqual(token, createAccessToken());
});

test('tokensMatch accepts only the exact token', () => {
  const token = createAccessToken();
  assert.equal(tokensMatch(token, token), true);
  assert.equal(tokensMatch(token, token + 'x'), false);
  assert.equal(tokensMatch(token, null), false);
  assert.equal(tokensMatch(undefined, token), false);
});
