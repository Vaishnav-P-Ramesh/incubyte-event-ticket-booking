# AI chat history

The JSONL files contain the saved Codex user and assistant message records in chronological order. Each line keeps the original record structure and message text, with redactions for credentials, personal information, and local file paths.

- `codex.jsonl` contains the main Codex conversation.
- `codex-context.jsonl` contains the separate conversation about recovering the assessment context.
- The `astra-*.jsonl` files contain the Codex CLI advisor conversations, including the initial dummy check and the Vercel deployment plan.
