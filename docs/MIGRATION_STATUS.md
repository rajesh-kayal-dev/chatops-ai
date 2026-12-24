# ChatOps → ChatOps migration

Audit date: 2026-12-19. Reference: the local, ignored `ChatOps-AI-main/` tree.
Target baseline: `8055904` on `main`. No prerequisite PRs were returned by
`gh pr list --state all`; the worktree was clean and `origin/main` matched main.
The reference is read-only. Its presence locally does not make it part of this PR.

## Evidence and status meanings

This is a source audit, followed by targeted runtime checks recorded below.
**Implemented** means the named behavior exists in source; it does not imply a
successful provider call. **Partial**, **missing**, and **broken** distinguish
reduced behavior, absent code, and a concrete defect. **Blocked verification**
means a live check still needs configuration, consent, or a reachable service.
No feature is considered end-to-end complete on compilation alone.

The earlier claim that `/` is a login page is not true of this checkout:
`apps/web/src/app/page.tsx` already renders a guest workspace. Login and register
are separate routes. It is the interactions and feature coverage that lag.

## Architecture and source map

The supplied Orderly domain guidance does not describe this repository: there
are no restaurant, order, payment, or delivery services here. Preserve the
existing ChatOps boundaries (`apps/web`, `apps/api`, `packages/ai-core`,
`packages/shared-types`) rather than introducing unrelated domain services.

| Area | Python reference | TypeScript target / finding |
| --- | --- | --- |
| Entry points | `frontend/app.py`, session/page/theme utilities; `backend/app/main.py`, `api/router.py` | Next App Router and Express `src/app.ts`, `server.ts`; target source is small, not a full port |
| UI | `frontend/views/workspace.py`, `chatops_chat_ui/index.html`, login/register and admin views | `apps/web/src/app/{page,login/page,register/page,layout}.tsx`, `globals.css`; no admin page |
| API contracts | `backend/app/api/routes/{auth,conversation,chat,rag,voice,integrations,admin}.py`, `schemas/*.py` | Corresponding `apps/api/src/modules/*/*.routes.ts`; response shapes differ; shared types are not consumed by apps |
| Persistence | `db/models/*.py`, `db/repositories/{user_repository,chat_repository}.py`, services and Alembic revisions | `database/pool.ts`, two SQL files; SQL and business logic remain in routes; no migration runner/tracking |
| AI | `services/ai_service.py`, `core/prompts.py`, `knowledge/founder.json`, `agents/{graph,nodes,state,tools}.py` | Chat route embeds Gemini/Tavily/TMDB calls; `agents/agent.service.ts` is empty; `ai-core` duplicates an unused single-prompt provider |
| Workspace integrations | `services/google_oauth_service.py`, `google_workspace_tools_service.py` | OAuth routes only; no Gmail, Calendar, or Drive tool service |
| Voice / RAG | `api/routes/{voice,rag}.py`, `services/rag_service.py`, JS recorder and document uploader | Route adapters exist, no working frontend voice or uploader |
| Tool exposure | `backend/mcp_server.py` exposes movie, web and travel tools | No MCP server or equivalent typed tool registry |
| Delivery / configuration | requirements, Streamlit config, `core/config.py`, legacy scripts/tests | pnpm/Turbo, Docker PostgreSQL; `.github/` and `docs/` initially empty; no meaningful automated tests at baseline |

API is already native ESM with strict TypeScript and NodeNext imports. Next.js
appropriately uses bundler module resolution. Shared packages emit ES module
syntax but have no `type: module`; address their exports when adopting them,
not by changing Next.js to NodeNext. README lists empty/unimplemented packages
(`agent-runtime`, configuration/lint packages) as if they were implemented.

## Feature comparison

Paths in the reference column are relative to `ChatOps-AI-main/`. Target API paths
are relative to `apps/api/src/`; UI paths to `apps/web/src/`.

| Feature | Original behavior / evidence | Target behavior / evidence | Status and remaining work |
| --- | --- | --- | --- |
| Public workspace | `frontend/app.py` opens workspace for guests; custom dark UI, wave canvas, drawers, composer | `app/page.tsx`, `globals.css` reproduce a simplified dark shell | Partial; root exists, visual and interaction parity still needed |
| Authentication | Auth service validates credentials; dependencies reload active users, with a 60-second cache | `modules/auth` register/login/me; JWT in browser localStorage | Partial; milestone below addresses stale roles/blocked accounts; rate limiting, cookie/session strategy and registration race remain |
| Profile/avatar | Profile PATCH, Cloudinary image upload and account settings modal | Columns exist, no update/upload route or settings UI | Missing; Cloudinary credentials also needed |
| Multiple accounts | Cookie/session saved accounts and account switching in `frontend/utils/session.py` | Single localStorage token | Missing; never share conversation state between accounts |
| Conversation CRUD | Owner-scoped list/detail/create/rename/delete; UI actions | `modules/conversations` has CRUD; baseline UI selects an ID without loading messages | API implemented in source; baseline UI broken; pagination and validation limits needed |
| New chat / saved history | Session messages restored from owner-checked backend, ordered by message ID | Baseline new chat clears state; history not refreshed after send | Partial; milestone below repairs loading, refresh and request isolation |
| Pins | `workspace.py` maintains `nx_pinned_ids` in session, sidebar toggle | Heading only | Missing; original has no server persistence, do not invent a legacy DB table |
| Projects | Session list, create/delete, assign chats and open grouped history | Heading only | Missing; decide persistence separately; session parity can precede durable projects |
| Model/mode controls | HTML lists DeepThink, Quick Answer, Balanced; Research explicitly coming soon; Normal/Web Tools toggle | Normal/DeepThink select is disconnected from payload | Broken; Python `ChatRequest` itself has no mode field, so visible mode labels do not prove distinct reasoning workflows |
| Composer | Multiline input, file chip, send/stop, request timeout, mobile menu | Baseline single-line input; no pending guard or network recovery | Partial; milestone adds guarded multiline sending; cancellation/streaming and attachments remain |
| Rendering/actions | Markdown, safe rendered content, code controls, copy, speech, regenerate | Plain text only | Missing; sanitized Markdown and action parity needed |
| Chat AI/context | DB recent history (20 at API, last 8 at agent), system identity/language rules, clock, retry/fallback | `modules/chat/chat.routes.ts` sends only current question plus tool/document text | Partial; history, system instruction, bounded context and provider error/empty-output handling missing |
| Agent runtime | Input → model/keyword router → at most one selected tool → grounded Gemini node in LangGraph | Empty agent service; two keyword heuristics inside route | Missing; no evidence of an original general multi-step agent despite DeepThink label; preserve observed behavior first |
| Streaming | Async Gemini chunks, cancellation, SSE events, saved result, ticket paths for iframe | `/chat/stream` waits for complete `generateContent`, emits one delta and DONE | Broken parity; implement real provider streaming, persistence policy, disconnect cleanup and explicit error events |
| Regeneration | Latest assistant only; owner and optimistic-content checks; sync, stream and ticket endpoints | No routes or UI | Missing; preserve concurrency/ownership safeguards |
| Streaming tickets | Single-use, purpose-bound, expiring tickets for cross-frame transport | Direct bearer POST routes | Missing compatibility, not necessarily a required architecture: direct authenticated fetch can avoid iframe tickets; document decision |
| Text/JSON ingestion | `rag_service.py` supports TXT/CSV/MD/JSON/LOG | MIME-gated text/JSON, UTF-8, whitespace-normalized upload | Partial; JSON is raw text, not parsed structure; no per-file clear/list UI |
| PDF/OCR | pypdf page extraction, Gemini OCR for scans; page references | PDF explicitly returns 501 | Missing; extract safely with limits, provider OCR only when needed |
| Chunk storage | 500-word chunks, 80 overlap, file hash, replace/deduplicate in transaction | 500 words, 420 stride; concurrent inserts, no transaction/hash use | Partial; repeated uploads duplicate and failures can leave partial ingestion |
| Embeddings/retrieval | Gemini embeddings stored as JSON TEXT; cosine plus keywords; summary coverage and citations | `embedding TEXT` column unused; ILIKE up to 5 terms, latest 6 chunks | Missing semantic retrieval. Neither source implements pgvector indexing: a pgvector Docker image is not a vector search implementation |
| RAG isolation | Upload verifies conversation owner; retrieval scopes user and conversation | Upload checks owner; retrieval only conversation after chat ownership check; clear scopes user | Partial; make tenant filtering explicit throughout; rollback and two-account tests needed |
| Tavily | `agents/tools.py` returns structured results and handles failure; router chooses tool | Keyword-triggered fetch supplies context if configured | Partial; failures silently omit data, not a typed tool result; credentials/live verification needed |
| TMDB | Search, discovery/categories, Malayalam/language filters, details, cast, trailers | Only keyword-driven movie title search | Partial; category/detail tools missing; credentials/live verification needed |
| BookMyShow | TMDB verification then official listing link; no real booking | None | Missing; preserve honest external-link semantics |
| Duffel | Sandbox offer search with airport/date arguments; explicitly no purchase | Token declared but unused | Missing implementation and blocked live verification; token alone cannot complete it |
| Hotels/restaurants/trains/buses | Tavily-assisted results and official booking links in `agents/tools.py` | None | Missing; no original ticket/payment engine to migrate |
| Google connect | Callback is public with verified state, encrypted token store, email lookup and refresh | Router-wide auth includes callback; Google redirect cannot supply bearer header | Broken even with credentials; separate callback auth, purpose/one-use browser-bound state, encrypted storage, refresh and consent tests needed |
| OAuth token storage | Fernet encrypts tokens; configured encryption key required | Tokens stored verbatim in columns named `_enc`; env encryption key ignored | Broken security property; use established authenticated encryption and a versioned format; do not mutate existing credentials without a migration plan |
| Google status/disconnect | Per-user status/scopes/email, token refresh, disconnect | Status checks any row, email never populated, disconnect deletes local row | Partial; needs revoked/expired-token handling and truthful capability reporting |
| Gmail | Search/thread content, drafts and send functions, per-user Google credentials | None | Missing; consent/credentials required later; write actions need explicit user intent |
| Calendar | List/create events including attendees and time ranges | None | Missing; consent/credentials and time-zone tests needed |
| Drive | Search/read Google Docs or text files | None | Missing; consent/credentials and file-type/error handling needed |
| Voice STT | MediaRecorder/VAD turn loop, language hints, Malayalam/Manglish, silence cleanup, model fallback | Audio adapter returns `{text}` instead of legacy `{transcript}`; no browser capture | Partial; wire coherent contract and test actual recordings |
| Voice TTS | Text cleanup, voice selection, PCM→WAV, Gemini fallback/cooldown, macOS/gTTS fallback | Inline audio bytes labeled WAV unconditionally | Broken for raw PCM; encode correct container, configurable model and input bounds; no platform-specific Python fallback required |
| Voice experience | Overlay, animated sphere, mute/end, sequential speech queue, resource cleanup | Buttons show notices only | Missing; adapter existence is not a usable voice session |
| Plugins | Gmail/Calendar/Drive cards, connect/disconnect/refresh/search | Button shows notice | Missing; surface real configuration and capability state |
| Admin | Dashboard metrics, paginated users, block/unblock/delete, protected admin accounts | API metrics/list/status/delete; no pagination or protected-account checks; no frontend | Partial; response differences and safe administration tests needed |
| Database migration | Alembic users/chat/profile revisions; OAuth metadata and RAG runtime DDL also exist | Two additive SQL files, no execution history/runner; no legacy data importer | Partial; inventory actual legacy schema, then versioned migration/import with backup and dry-run; never assume two SQL files prove data parity |
| Operational quality | Some manual Gemini/voice scripts, no comprehensive test suite | Baseline no test scripts, no CI, lint task has no package implementations | Missing; introduce behavioral tests and automated checks incrementally |

## Highest-priority defects

1. A blocked/deleted user or demoted admin keeps existing JWT privileges in the
   baseline. Validate active account and current role on every protected request.
2. OAuth callback is unreachable through normal Google redirect and tokens are
   plaintext despite `_enc` naming. Do not enable Google UI until this is repaired.
3. Development JWT secret fallback can reach deployment; error middleware exposes
   internal error messages. Add validated production config and safe errors.
4. Chat saves a user message before generation and cannot return a newly created
   conversation ID on failure. Retrying can create duplicate/hidden attempts.
   Establish transactional turn persistence and a retry/idempotency policy.
5. Chat lacks persisted history; stream is buffered; voice can return invalid WAV;
   semantic RAG and most tools are absent. These are code gaps, not credential gaps.

## Prioritized roadmap and acceptance gates

The initial milestone was a dedicated branch/PR. The later A-to-Z request
explicitly asks to continue beyond that audit. Work continues on
`feat/chatops-full-parity`, stacked on `4aaf64d` from still-open PR #1; main is
unchanged and nothing is merged. Keep phases reviewable, keep the app runnable,
and never merge or delete feature branches. Do not claim final parity while
external verification or implementation gaps remain.

| Order | Milestone and dependencies | Acceptance / verification |
| --- | --- | --- |
| 1 | Audit plus safe workspace session/history foundation; baseline only | Active-account/role enforcement, owner-scoped history UI, request failure/reordering protection, public `/`, separate auth routes, accessible mobile navigation; behavioral tests and builds |
| 2 | Production security / configuration; depends on 1 | Validated env, no known default signing key in production, safe error mapping, auth rate limits, strict IDs/lengths, protected admin accounts; rejection and two-account tests |
| 3 | Complete workspace interactions; depends on 1–2 | Original sections, pin/project session behavior scoped to user, rename/delete confirmations, account/profile settings, responsive layout, sanitized Markdown and code/copy actions; browser interaction checks |
| 4 | Shared provider and conversation/agent workflow; depends on 2 | Thin routes, owned repository, history budgets/system prompt, bounded validated tools, true SSE, atomic success persistence, retry/cancellation policy, regeneration conflict checks; local deterministic provider tests and real Gemini smoke |
| 5 | RAG parity; depends on 4 | TXT/JSON/PDF and scanned PDFs, dedupe/replacement transaction, citations, scoped retrieval/summary coverage, embeddings; decide dimension/model and additive pgvector migration after measuring, never drop data; parser/retrieval/tenant tests |
| 6 | Google OAuth foundation; depends on 2 | Public validated callback, one-use state bound to session, encrypted versioned storage/rotation plan, refresh, email/scopes/status, disconnect; simulated provider plus consenting live account |
| 7 | Search/movie/travel and Google tools; depends on 4,6 | Typed contracts, argument bounds, timeouts, structured failures and attribution; restore all reference tools/MCP if required; sandbox/external links accurately labeled; no unsolicited sends/bookings |
| 8 | Voice parity; depends on 4 | Browser permission/capture, STT→chat→TTS loop, language behavior, WAV correctness, playback queue, mute/end/cleanup and accessible overlay; recorded-audio and actual playback checks |
| 9 | Admin, migration and release checks; depends on preceding work | Protected accounts, paginated administration UI, safe data import rehearsal, CI, startup/migration docs, full browser/API/two-account tests, credential failure matrix, deployment smoke |

## External verification dependencies

Configuration presence is not proof a credential is valid. Do not print `.env`
values or copy credentials into reports/tests/commits. A presence-only check found
nonempty database/signing, Gemini, Tavily, TMDB, Duffel, Google client, OAuth
encryption and Cloudinary settings locally. The Gemini smoke check below passed;
other provider credentials, redirect registration, consent and quota remain
unverified. Missing code must still be implemented even with these settings.

| Dependency | Required for | Still missing besides credentials |
| --- | --- | --- |
| Reachable PostgreSQL and schema | Auth, history, RAG and OAuth data | Tracked migration runner, non-destructive data import plan, test DB isolation |
| `APP_SECRET_KEY` | Signed sessions | Production validation, session policy |
| `GEMINI_API_KEY`, available configured models/quota | Chat, embedding, OCR, STT/TTS | Provider workflow, real streaming, voice codec/container and retrieval implementation |
| `TAVILY_API_KEY` | Web and travel discovery | Typed tools and remaining travel implementations |
| `TMDB_API_TOKEN` | Movie information | Discovery/detail/cast/video/booking-link workflows |
| `DUFFEL_ACCESS_TOKEN` | Sandbox offers | Entire adapter and validated flight arguments |
| Google client ID/secret, registered redirect, scopes, user consent, encryption key | Gmail/Calendar/Drive | Callback, encryption/refresh and all workspace tools |
| Cloudinary cloud/key/secret | Avatar uploads | Route/service and profile UI; current env loader does not consume Cloudinary keys |

## Milestone 1 progress and verification

Audit/roadmap prepared before implementation. Milestone 1 is implemented and
verified locally. No database migrations or legacy file changes are part of
this milestone. Remaining features retain the baseline status above until their
own acceptance gates are met.

| Changed files | Completed behavior |
| --- | --- |
| `apps/api/src/middleware/auth.ts` | Validate token identity and HS256, reload current active account/role; deleted/blocked users rejected and old admin claims ignored |
| `apps/api/src/modules/conversations/conversations.routes.ts` | Stable message ordering by ID, including messages sharing a timestamp |
| `apps/web/src/app/page.tsx` | Fetch saved history, cancel stale selections, reset new chats, refresh recents after send, prevent duplicate sends/navigation during submission, clear private state on sign-out/401, preserve failed drafts, multiline Enter/Shift+Enter handling; mobile navigation with Escape/backdrop |
| `apps/web/src/lib/api.ts`, login/register pages | Consistent HTTP/network/timeout errors, authenticated fetch and guarded auth submissions |
| `apps/web/src/app/globals.css` | Scrollable history, stable composer/notice layout, mobile drawer and visible focus states |
| `apps/api/test/auth.test.ts`, `apps/web/test/workspace.spec.ts`, `playwright.config.ts`, package manifests/lockfile | Node test runner and Chromium regression coverage; Playwright is a development-only dependency |
| `README.md`, this document | Accurate migration scope, roadmap and runnable verification instructions |

Verification performed on 2026-12-19:

- `pnpm --filter @chatops/api test`: **5 passed**, covering malformed/expired
  identities, inactive/deleted users, current admin roles, database failures and
  denying another user's conversation before reading messages.
- `pnpm test`: **5 API + 9 browser tests passed**. Browser checks cover public
  landing/auth navigation, saved history/new chat, stale requests, duplicate sends
  and follow-up IDs, network recovery, saved replies with failed sidebar refresh,
  expired sessions, mobile navigation and login failure recovery.
- `pnpm --filter @chatops/api build`: passed. `pnpm typecheck` and `pnpm build`:
  **all four packages passed**, including the optimized Next.js build.
- API test source also passed standalone strict TypeScript checking with NodeNext.
- Desktop (1280×720) and mobile (390×844) Chromium screenshots were visually
  inspected. This validates this milestone's shell/navigation, not full visual
  parity with the original canvas, dialogs or voice overlay.
- Read-only PostgreSQL metadata smoke: connection successful; `users`,
  `conversations`, `messages`, `rag_chunks`, `oauth_tokens` present. The `vector`
  extension is **not enabled**. This does not establish migration history or data
  parity. No existing records were inserted, updated or deleted.
- Live Gemini smoke through the existing `ai-core` provider: a fixed, nonprivate
  one-word prompt returned the expected nonempty response. This validates that
  configured model/key for a direct call, not context, tools, streaming or a
  full browser→API→database→provider turn.
- `git diff --check`: passed. Legacy reference and `.env` were not edited;
  generated output, screenshots, traces and one-off smoke scripts remain ignored.

Test boundaries: automated tests use explicit HTTP/database fixtures, never mock
product responses in production code. Live OAuth, Gmail, Calendar, Drive,
Tavily, TMDB, Duffel, Cloudinary, document retrieval and audio capture/playback
have not been verified. Production-secret validation, OAuth safety, transactional
chat persistence, full UI parity and all later roadmap items remain open.

## A-to-Z continuation: GitHub and live evidence

Reference repository: `https://github.com/rajesh-kayal-dev/chatops`, pinned at
`18744add8a96390909e76b8ba8a5e23cc7cdbb91`. Read through existing authenticated
GitHub access; cloned into ignored `tmp/` for read-only comparison. After newline
normalization, Python/HTML/config source matches the local reference except
`core/prompts.py`, `knowledge/founder.json`, and the registration view. The
GitHub identity prompt attributes original ChatOps to Akshai Krishna; the local
copy attributes it differently. The target remains branded ChatOps.

Live reference `https://chatops-live.up.railway.app/` was inspected in native Chrome:
guest workspace, desktop drawer, profile popover, plugins, voice overlay, login
and registration. Observed animated purple/blue ribbon, 272px drawer that shifts
the desktop workspace, separate Normal/Web Tools and reasoning controls, plugin
search/cards/refresh, and voice sphere with mute/start/speak/end. Registration and
login use the same animated background with separate headings and form cards.
The browser bridge was unavailable; the minimized window was restored by the user
and inspection continued through the computer-use skill.

Authenticated saved chats, settings, admin actions, actual Google consent and
microphone input were not available in the guest live session. These are access
boundaries, not evidence that the features are absent; their source is the
implementation reference. No original accounts, messages or external writes were
created or modified during inspection.

Exact reference names, input types, endpoints, authentication, responses, errors,
MCP aliases and AI handoff are documented in [TOOL_CATALOG.md](TOOL_CATALOG.md).

### Backend implementation phase (local checks in progress)

| Area | Current status | Changed implementation / evidence |
| --- | --- | --- |
| Provider/context/streaming | Partially implemented pending live workflow check | `packages/ai-core/src/gemini.ts`, `agents/agent.service.ts`: native ESM provider, system/language/time instructions, bounded DB history, true incremental SSE, native function-response rounds, argument validation, duplicate-call memo and execution limits |
| Chat persistence/regeneration | Completed and verified with database/provider fixtures | `conversations.repository.ts`, `chat.routes.ts`: no half-turns on upstream failure, atomic pair persistence after generation, ownership and optimistic conversation checks, latest-response regeneration |
| Tool registry | Partially implemented pending live provider checks | `agents/tools.ts`, `google.tools.ts`: complete reference search/movie/travel/Google tools; write proposals require explicit review; normalized responses and sanitized failures |
| OAuth | Completed and verified with a simulated provider; live consent blocked by user access | `google.service.ts`, integration routes: public callback, browser-bound purpose/expiry/single-use state, versioned AES-GCM storage via Node crypto, refresh, status and reconnect handling. Legacy plaintext/Fernet rows preserved and require reconnect |
| RAG | Partially implemented pending parser/live embedding checks | `rag.service.ts`, routes: PDF/text/JSON, page markers, OCR, chunking, hashes/deduplication, transactional replacement, scoped retrieval, embeddings, summary coverage, document list/remove |
| pgvector | Blocked by external installation | `pg_available_extensions` has no vector entry. `003_vector.optional.sql` is additive and opt-in; existing TEXT embeddings remain supported. No extension or vector index is falsely reported as installed |
| Voice | Partially implemented pending recorded audio/playback | `voice.service.ts`, routes: MIME validation, language hints, configured models/voice, cleanup and actual PCM→WAV encoding |
| Auth/profile/admin | Partially implemented pending expanded API/UI checks | Auth rate limit, bounded input, profile update and Cloudinary upload; paginated administration and protected admin accounts; production default signing secrets rejected; safe error responses |
| Browser UI | Partially implemented pending browser checks/live comparison | New workspace components: ribbon, desktop/mobile drawer, streaming, Markdown/code copy, model/web controls, pins/projects, plugins, settings, multiple session accounts, uploads, voice/VAD/playback queue and administration route |
| Migrations/MCP | Partially implemented pending startup tests | Tracked additive migration runner with opt-in vector SQL; TypeScript stdio MCP aliases matching original public tools |

Verification so far: 11 backend unit tests and 8 isolated-schema integration tests
passed. Integration checks exercised real HTTP routes and PostgreSQL persistence
with explicit provider fixtures: owner isolation, provider failure rollback,
history propagation, native tool handoff, streaming-before-save, document
deduplication/tenant isolation, OAuth state/callback/encryption, and blocked users.
Each integration run creates a random test-owned schema and removes only that
schema; existing public application records are not queried or altered.

Package/type checks passed before the most recent UI and MCP additions; final
checks and remaining live/provider verification are still outstanding.
