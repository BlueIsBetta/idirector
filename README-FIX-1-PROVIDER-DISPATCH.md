FIX-1-PROVIDER-DISPATCH dependency note

Attached files changed:
- idirector/providers.py (rewritten: one provider interface/registry, real DeepSeek/NVIDIA/Gemini openai-compatible HTTP clients, content preservation, structured errors, timeout/retry/backoff, circuit breaker, config-only chain switching, ledger without secrets)
- idirector/dispatch.py (team dispatch for all named builder seats with contracts/artifacts/reviews, proseApproved=0, provider-agnostic router parameter)
- idirector/config.py (default_config adds providers.deepseek, providers.default_chain, providers.seat_chains, providers.defaults, providers.force_failure, providers.assistant_operator, providers.nvidia.seat_models)

Unattached dependency that may need a matching update during integration:
- idirector/schemas.py -> validate_config must accept the new provider keys listed above (deepseek section, default_chain, seat_chains, defaults, force_failure, assistant_operator, nvidia.seat_models, and provider timing/retry keys chat_path/timeout_seconds/max_retries/backoff_base). It is not attached here because its current contents were not provided; no other module interface was removed or renamed.

Provider switching is config-only:
- providers.default_chain: ordered list, e.g. ["nvidia_primary","nvidia_secondary","gemini","deepseek","own_key"]
- providers.seat_chains: {"Elias": ["deepseek"], ...}
- providers.force_failure: ["nvidia_primary","nvidia_secondary"] is a staging harness that forces real fallback; remove to restore normal routing. It never simulates success.

Missing config (endpoint/model/env_var) returns BLOCKED naming the exact field; no DeepSeek/NVIDIA/Gemini endpoint, model, or key is invented. Tests in tests/test_provider_http.py and tests/test_team_dispatch.py use labeled fixtures, not live proof. Live proof requires a configured staging run with real keys supplied through secure config/env.