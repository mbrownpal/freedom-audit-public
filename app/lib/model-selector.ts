import Anthropic from '@anthropic-ai/sdk';

/**
 * Smart model selector for Freedom Audit report generation.
 *
 * Preference order is the Active Claude API models we are willing to call.
 * claude-sonnet-5-5 is Anthropic's recommended replacement for the Sonnet 4.5
 * IDs that retire on November 30, 2026 (claude-sonnet-4-5-20250929 and
 * claude-sonnet-4-5). Retired and deprecated IDs are not candidates.
 */

export const MODEL_PREFERENCE: readonly string[] = [
  'claude-sonnet-5-5',
  'claude-sonnet-5',
  'claude-sonnet-4-6',
  'claude-opus-5-5',
];

const MODELS_API_VERSION = '2026-10-21';

let cachedModels: string[] | null = null;
let cachedSelection: string | null = null;
let cacheTimestamp = 0;
const CACHE_TTL = 60 * 60 * 1000;

export interface ListedModel {
  id: string;
  lifecycle?: string | null;
}

/**
 * Preferred models the catalog currently reports as Active, in preference order.
 * Deprecated, retired, and missing lifecycle values are not treated as available.
 */
export function selectPreferredActiveModels(listed: readonly ListedModel[]): string[] {
  const activeIds = new Set(
    listed
      .filter((model) => model.lifecycle === 'active' && model.id.length > 0)
      .map((model) => model.id),
  );
  return MODEL_PREFERENCE.filter((id) => activeIds.has(id));
}

/**
 * First candidate that actually passed validation.
 * Returns null when nothing was validated, including when the candidate list is non-empty.
 */
export function firstValidatedModel(
  candidates: readonly string[],
  validated: ReadonlySet<string>,
): string | null {
  for (const model of candidates) {
    if (validated.has(model)) return model;
  }
  return null;
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function isNotFound(error: unknown): boolean {
  if (typeof error !== 'object' || error === null) return false;
  if ('status' in error && error.status === 404) return true;
  if ('error' in error && typeof error.error === 'object' && error.error !== null && 'type' in error.error) {
    return error.error.type === 'not_found_error';
  }
  return false;
}

function catalogHasLifecycle(listed: readonly ListedModel[]): boolean {
  return listed.some((model) => typeof model.lifecycle === 'string' && model.lifecycle.length > 0);
}

async function fetchModelPages(apiKey: string, activeOnly: boolean): Promise<ListedModel[]> {
  const anthropic = new Anthropic({ apiKey });
  const query: { limit: number; lifecycle?: string } = { limit: 100 };
  if (activeOnly) query.lifecycle = 'active';

  const listed: ListedModel[] = [];
  for await (const model of anthropic.models.list(query as Anthropic.ModelListParams, {
    headers: { 'anthropic-version': MODELS_API_VERSION },
  })) {
    const record = model as Anthropic.ModelInfo & { lifecycle?: string | null };
    listed.push({ id: record.id, lifecycle: record.lifecycle ?? null });
  }
  return listed;
}

async function listCatalog(apiKey: string): Promise<ListedModel[]> {
  try {
    return await fetchModelPages(apiKey, true);
  } catch (error) {
    console.warn(
      `[Model Selector] Active filter on the Models API failed (${errorMessage(error)}). Retrying without the filter.`,
    );
    return await fetchModelPages(apiKey, false);
  }
}

async function callModel(apiKey: string, model: string): Promise<'ok' | 'missing' | 'error'> {
  try {
    const anthropic = new Anthropic({ apiKey });
    await anthropic.messages.create({
      model,
      max_tokens: 10,
      messages: [{ role: 'user', content: 'Hi' }],
    });
    return 'ok';
  } catch (error) {
    if (isNotFound(error)) {
      console.warn(`[Model Selector] Model not found: ${model}`);
      return 'missing';
    }
    console.warn(`[Model Selector] Validation error for ${model}: ${errorMessage(error)}`);
    return 'error';
  }
}

/**
 * A model is accepted only when a minimal Messages call succeeds.
 * Used when the Models API cannot prove lifecycle, so a non-404 error is not treated as availability.
 */
async function probeModel(apiKey: string, model: string): Promise<boolean> {
  return (await callModel(apiKey, model)) === 'ok';
}

/**
 * Validate a model the catalog already reported as Active.
 * A not-found response rejects it. Other errors (auth, rate limits) keep it,
 * because those failures are not evidence that a different model should be used.
 */
export async function validateModel(apiKey: string, model: string): Promise<boolean> {
  const result = await callModel(apiKey, model);
  return result !== 'missing';
}

type AvailableModels = {
  models: string[];
  /** True when this result should be cached, including a confirmed empty active set. */
  definitive: boolean;
};

/**
 * Models from the preference list that are Active for this API key.
 * Does not return the preference list itself when the live check fails.
 */
async function fetchAvailableModels(apiKey: string): Promise<AvailableModels> {
  try {
    const listed = await listCatalog(apiKey);
    if (!catalogHasLifecycle(listed)) {
      throw new Error('Models API response did not include lifecycle status');
    }
    const models = selectPreferredActiveModels(listed);
    console.log(`[Model Selector] Active preferred models: ${models.join(', ') || '(none)'}`);
    return { models, definitive: true };
  } catch (error) {
    console.error(
      `[Model Selector] Could not list active models (${errorMessage(error)}). Probing preferred models.`,
    );
    for (const model of MODEL_PREFERENCE) {
      if (await probeModel(apiKey, model)) {
        console.log(`[Model Selector] Probe accepted: ${model}`);
        return { models: [model], definitive: true };
      }
    }
    return { models: [], definitive: false };
  }
}

async function getAvailableModels(apiKey: string): Promise<string[]> {
  const now = Date.now();
  if (cachedModels && now - cacheTimestamp < CACHE_TTL) {
    return cachedModels;
  }

  const result = await fetchAvailableModels(apiKey);
  if (result.definitive) {
    cachedModels = result.models;
    cacheTimestamp = now;
    if (!result.models.includes(cachedSelection ?? '')) {
      cachedSelection = null;
    }
  }
  return result.models;
}

/**
 * Select the first preferred model the live catalog reports as Active.
 * Throws when none are Active rather than assuming the preference list can be called.
 */
export async function selectBestModel(apiKey: string): Promise<string> {
  const availableModels = await getAvailableModels(apiKey);
  const selected = availableModels.find((model) => MODEL_PREFERENCE.includes(model));
  if (!selected) {
    throw new Error('No active Claude model is available for report generation.');
  }
  console.log(`[Model Selector] Selected: ${selected}`);
  return selected;
}

/**
 * Select the best Active model, then confirm the Messages API accepts it.
 * A preference-list entry that was not listed as Active and did not pass a live probe is never returned.
 */
export async function selectAndValidateModel(apiKey: string): Promise<string> {
  const now = Date.now();
  if (cachedSelection && now - cacheTimestamp < CACHE_TTL) {
    console.log(`[Model Selector] Validated and selected: ${cachedSelection}`);
    return cachedSelection;
  }

  const availableModels = await getAvailableModels(apiKey);
  const validated = new Set<string>();
  for (const model of availableModels) {
    if (await validateModel(apiKey, model)) {
      validated.add(model);
      break;
    }
  }

  const selected = firstValidatedModel(availableModels, validated);
  if (!selected) {
    throw new Error('No active Claude model could be validated for report generation.');
  }

  cachedSelection = selected;
  if (!cachedModels) {
    cachedModels = [selected];
    cacheTimestamp = Date.now();
  }
  console.log(`[Model Selector] Validated and selected: ${selected}`);
  return selected;
}

/**
 * Clear the cache (useful for testing or manual refresh)
 */
export function clearModelCache(): void {
  cachedModels = null;
  cachedSelection = null;
  cacheTimestamp = 0;
}
