# Chat message delivery

Customer/vendor inboxes and Event Circle send paths review every message before writing recipient-visible content, incrementing unread counts, mirroring messages or emitting notifications. The first-party knowledge catalogue has more than 180 tightly scoped ordinary-message shapes and clear contact/direct-payment indicators. It allows only exact or bounded routine event messages, rejects unmistakable contact/payment attempts with a fixed sender warning, and sends everything ambiguous to a separate private Gemini safety reviewer. This does not change Aura chat or automatically reply to either person. Missing credentials, timeouts, malformed or contradictory AI output, and provider errors prevent delivery of messages that need AI review.

The local catalogue checks the new message and recent text first. Risk markers or possible cross-message fragments force AI review even when the candidate looks routine. The private classifier then receives the candidate and up to 12 recent messages from its authorized conversation context. It receives no profile, account, payment or booking records. Its structured decision covers contact sharing, off-platform communication and payment destinations/instructions, including UPI, email, phone numbers, transliterations and spelled-out identifiers. Normal event planning, budgets and STARVNT checkout instructions remain allowed. Uncertain decisions are held back with a sender warning. Model classification is probabilistic; passing a language sample is not proof that every language or obfuscation will be detected.

The sender sees a local outgoing bubble immediately and can continue typing. This bubble carries no delivered/sent confirmation until the API accepts the message. Rejected messages receive a sender-only **Not delivered** badge with editing controls. The recipient cannot read those local bubbles. A general messaging-policy banner is displayed; the UI does not announce an AI verification step. Per-conversation client request ordering keeps rapid sends in sequence while preserving the immediate UI.

Local pending/rejected bubbles are transient frontend state, not a durable server outbox. Navigating between inbox conversations preserves this state within the open inbox. Reloading the app/page can discard unsubmitted local queue items and local rejection warnings. Approved messages remain in the existing persistent message store.

## Configuration and scope

- Uses the existing server-side `GEMINI_API_KEY` and `GEMINI_MODEL`; optional `CHAT_SAFETY_MODEL` selects a separate classifier model.
- An AI review has a 12-second deadline and a 32-request per-process concurrency cap. Local decisions do not consume that capacity. Failures return a fixed, non-sensitive 503 warning. Provider errors and candidate contents are not logged by the review service.
- Attachment captions and URLs are part of the text review. Binary images, QR pixels, videos and document contents are not scanned by this service.
- Native mobile source includes the same immediate-send/warning flow; installed apps need a new build. Shared backend enforcement applies independently of client version after backend deployment.

## Validation

`server/test/chat-safety.test.js` verifies the knowledge catalogue, safe local decisions, clear local blocks, AI escalation, structured verdict validation, uncertainty, provider errors, deadlines, capacity and bounded context. Messaging integration tests verify both sender directions, authentication, ownership, blocked-message non-persistence, recipient isolation before approval, and no delivery/unread changes during outages. `web/test/chat-delivery.test.js` checks send order and recovery after rejection.

The 27 November 2026 live synthetic Gemini evaluation passed 12 cases across English, Hindi, Bengali and Tamil, including obfuscated phone/email/UPI details, off-platform requests, prompt injection and ordinary planning. Browser inspection verified immediate local display, a usable composer during review, sender-only warning badges, editing recovery and successful normal delivery. Provider mocks are used only in isolated tests, never as a production bypass.
