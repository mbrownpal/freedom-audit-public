# Agile Model Selector

Future-proof model selection system for the Freedom Audit report generation.

## Overview

The model selector automatically picks the best available Anthropic model based on:
- **Preference order** - Claude Sonnet 5.5 first, then earlier Active Sonnet models, then Opus 5.5
- **Live catalog** - `GET /v1/models` must report the model as `active`
- **Validation** - a minimal Messages call must accept the model before report generation uses it
- **Caching** - avoids repeated lookups (1 hour TTL)

Retired and deprecated IDs, including `claude-sonnet-4-5-20250929` and `claude-sonnet-4-5`, are not candidates. The selector does not treat the preference list as available when the live check fails.

## How It Works

When a user completes the assessment:

1. The generate API calls `selectAndValidateModel(apiKey)`
2. The selector checks its cache (valid for 1 hour)
3. If cache is stale, it lists models from the Claude Models API and keeps preferred IDs whose `lifecycle` is `active`
4. If that list cannot be read, it probes preferred models with a minimal Messages call and keeps only a model that succeeds
5. It validates the first remaining candidate, then generates the report with that model

## Model Preference Order

1. **claude-sonnet-5-5** (replacement for retired Sonnet 4.5)
2. claude-sonnet-5
3. claude-sonnet-4-6
4. claude-opus-5-5 (Active fallback when no preferred Sonnet is available)

## When Anthropic Updates

**You don't need to change the code immediately.** The selector will keep using the latest available model from the list.

### To add a new model:

1. Edit `app/lib/model-selector.ts`
2. Add the new model ID to the top of `MODEL_PREFERENCE`
3. Deploy (Vercel auto-deploys on push to main)

Example:
```typescript
const MODEL_PREFERENCE = [
  // Add a new Active model here
  'claude-sonnet-5-5',
  'claude-sonnet-5',
  'claude-sonnet-4-6',
  'claude-opus-5-5',
];
```

### To check which model is currently being used:

```bash
curl https://freedomaudit.com/api/admin/model-info
```

Response:
```json
{
  "current_model": "claude-sonnet-5-5",
  "timestamp": "2026-08-29T21:00:00.000Z",
  "cache_info": "Model cache is valid for 1 hour"
}
```

### To force a cache refresh:

```bash
curl -X POST 'https://freedomaudit.com/api/admin/model-info?action=clear-cache'
```

This is useful if:
- Anthropic just released a new model
- You updated the preference list
- You want to test the selector logic

## Error Handling

The selector has multiple fallback layers:

1. **First choice**: `claude-sonnet-5-5` when the Models API reports it Active and a validation call succeeds
2. **Fallbacks**: `claude-sonnet-5`, then `claude-sonnet-4-6`, then `claude-opus-5-5`, only when those are Active and validated
3. **Failure**: generation returns an error instead of calling a model that was not confirmed Active

If a model fails during actual report generation, the API will return a 500 error with the specific message. The user sees "Generation failed" but we get logs showing the exact issue.

## Future Enhancements

`fetchAvailableModels()` already queries `GET /v1/models` and keeps models whose `lifecycle` is `active`. The preference list is only the order among those Active models.

## Files

- **`app/lib/model-selector.ts`** - Core selector logic
- **`app/api/generate/route.ts`** - Report generation (uses selector)
- **`app/api/admin/model-info/route.ts`** - Admin endpoint for inspection

## Maintenance Schedule

**Monthly**: Check Anthropic's model documentation for new releases
**On Error**: If users report generation failures, check model availability

## Testing

To test locally:

```bash
cd freedom-audit-public
npm run dev

# In another terminal:
curl http://localhost:3000/api/admin/model-info
```

The selector will log to console:
```
[Model Selector] Validated and selected: claude-sonnet-5-5
[Generate API] Using model: claude-sonnet-5-5
```
