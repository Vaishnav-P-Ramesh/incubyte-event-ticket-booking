# AI chat history

The JSONL files contain the user and assistant chat records from the saved Codex sessions in chronological order. Local file paths and personal information are redacted. Each line keeps the original saved JSONL message record and its full text.

- `codex.jsonl` contains the main Codex conversation.
- The `astra-*.jsonl` files contain the Codex CLI advisor conversations, including the initial dummy check and the Vercel deployment plan.
