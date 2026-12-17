# Electrical Assistant — no-cost prototype

This branch extends the existing hosted Ask ChatGPT workspace, preserving its optional account connection. It introduces a provider contract and deterministic preview provider, an authenticated JSON endpoint, a small UI for tool recommendations, and a one-time editable box-offset rise draft. No external provider, API key, network inference, billing change, persistent chat log, autonomous tool execution or new paid infrastructure. The preview is keyword-based, not real AI.

Use chatgpt.html while signed into the test portal. Try "I need a 2-inch box offset", "check conduit fill", "size a pull box", or "plan a complete installation". Open a tool normally, or explicitly accept the one supported rise draft in the existing bender. The bender clears the actual reference distance, requiring manual input; other dimensions, equipment and assumptions must be checked. No code-certified results are asserted. No changes to calculation formulas.

Server and client allowlists constrain routes, typed draft validation rejects invalid units/ranges, and no raw prompt is placed in a URL or persisted. This branch does not change any existing entitlement or Google Play account rules. Web prototype only; native UI/API parity and real device tests are outstanding.

## Next gates
- Run Maven unit tests, browser test (including direct launch, invalid input, decline/accept draft and no marks until distance entered), theme/size tests.
- Design real provider adapters with structured output/tool schemas, server validation, authenticated per-user quotas, model allowlist, request deadlines, bounded input/output, hard cost cap enforced before request, consent, redacted telemetry, and provider-specific data handling. Use only approved service keys stored server-side; do not activate a provider or spend money without owner approval.
- Expose only approved calculator functions with explicit review and verified inputs. Independently review code sources and calculation paths; never use model-generated numbers as validated engineering results.
- Extend Android/iOS/Windows only after policy and testing; keep Quick Tools working offline and assistant optional.

## Provider adapter and quota prototype
Added an intentionally unwired OpenAI Responses adapter. It requests strict schema-based tool IDs, not model-generated measurements, formulas or code advice. Measurements still come only from the deterministic literal parser and require user acceptance. Request storage disabled (not a zero-retention guarantee); fixed endpoint, bounded response and output, no retries, model allowlist, reservation before transport. Fake transport tests use no real network or credentials. See https://platform.openai.com/docs/guides/structured-outputs and https://platform.openai.com/docs/api-reference/responses.
The single-process attempt limiter is tested but is **not** a production spending cap: process restarts or multiple instances reset or multiply counts. Live adapter is not a bean or exposed endpoint; no provider calls may be activated until durable shared quota, verified token-price envelope and provider controls, authenticated per-user consent and CSRF protection, data-retention review and explicit owner budget approval are in place. No API key requested or provisioned.
Android bender asset dependency included so ordinary offline use remains intact. This is not native assistant parity.
