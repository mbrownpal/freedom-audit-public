import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  MODEL_PREFERENCE,
  firstValidatedModel,
  selectPreferredActiveModels,
} from './model-selector.ts';

const RETIRED_OR_DEPRECATED = [
  'claude-sonnet-4-5-20250929',
  'claude-sonnet-4-5',
  'claude-sonnet-4-5-20250514',
  'claude-sonnet-4-20250514',
  'claude-sonnet-4',
  'claude-3-7-sonnet-20250219',
  'claude-3-5-sonnet-20241022',
  'claude-3-5-sonnet-20240620',
  'claude-opus-4-20250514',
  'claude-3-opus-20240229',
  'claude-opus-4-5-20251101',
];

describe('MODEL_PREFERENCE', () => {
  it('starts with the Sonnet 4.5 replacement and only Active fallbacks', () => {
    assert.deepEqual(MODEL_PREFERENCE, [
      'claude-sonnet-5-5',
      'claude-sonnet-5',
      'claude-sonnet-4-6',
      'claude-opus-5-5',
    ]);
  });

  it('does not include retiring or retired Claude IDs', () => {
    for (const id of RETIRED_OR_DEPRECATED) {
      assert.equal(MODEL_PREFERENCE.includes(id), false, id);
    }
  });
});

describe('selectPreferredActiveModels', () => {
  it('selects claude-sonnet-5-5 when the catalog reports it Active', () => {
    const selected = selectPreferredActiveModels([
      { id: 'claude-opus-5-5', lifecycle: 'active' },
      { id: 'claude-sonnet-5-5', lifecycle: 'active' },
      { id: 'claude-haiku-5-5', lifecycle: 'active' },
      { id: 'claude-sonnet-4-5-20250929', lifecycle: 'deprecated' },
      { id: 'claude-sonnet-4-5', lifecycle: 'deprecated' },
    ]);

    assert.deepEqual(selected, ['claude-sonnet-5-5', 'claude-opus-5-5']);
    assert.equal(selected[0], 'claude-sonnet-5-5');
  });

  it('falls through Active Sonnet models before Opus', () => {
    const selected = selectPreferredActiveModels([
      { id: 'claude-sonnet-4-6', lifecycle: 'active' },
      { id: 'claude-sonnet-5', lifecycle: 'active' },
      { id: 'claude-opus-5-5', lifecycle: 'active' },
      { id: 'claude-sonnet-5-5', lifecycle: 'deprecated' },
    ]);

    assert.deepEqual(selected, ['claude-sonnet-5', 'claude-sonnet-4-6', 'claude-opus-5-5']);
  });

  it('does not treat the preference list as available when the catalog has no Active match', () => {
    const selected = selectPreferredActiveModels([
      { id: 'claude-sonnet-5-5', lifecycle: 'deprecated' },
      { id: 'claude-sonnet-5', lifecycle: 'retired' },
      { id: 'claude-sonnet-4-6' },
      { id: 'claude-opus-5-5', lifecycle: null },
      { id: 'claude-sonnet-4-5-20250929', lifecycle: 'deprecated' },
    ]);

    assert.deepEqual(selected, []);
  });

  it('ignores Active models that are outside the preference list', () => {
    const selected = selectPreferredActiveModels([
      { id: 'claude-haiku-5-5', lifecycle: 'active' },
      { id: 'claude-fable-5-2', lifecycle: 'active' },
    ]);

    assert.deepEqual(selected, []);
  });
});

describe('firstValidatedModel', () => {
  it('returns the first candidate that was validated', () => {
    const selected = firstValidatedModel(
      ['claude-sonnet-5-5', 'claude-sonnet-5', 'claude-sonnet-4-6'],
      new Set(['claude-sonnet-4-6', 'claude-sonnet-5']),
    );

    assert.equal(selected, 'claude-sonnet-5');
  });

  it('does not assume the first preference is callable when nothing was validated', () => {
    const selected = firstValidatedModel(MODEL_PREFERENCE, new Set());

    assert.equal(selected, null);
  });
});
