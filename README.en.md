<p align="center"><img src="assets/logo.webp" alt="Hafız" width="420"></p>

# Hafız

[Türkçe](README.md) · [MIT license](LICENSE)

Hafız helps Claude Code, Codex, and Google Antigravity resume a long conversation after context compaction. Before compaction, it saves recent messages and extracts decisions, corrections and reported events. Afterward, it returns a bounded selection to the same conversation. User decisions and assistant commitments stay separate.

## Install

Download the source, open a terminal in the project directory and run `node --version`. You need Node.js 22 or later. No npm dependencies or extra API key are required. On Windows, Claude Code also needs Git for Windows. The Codex integration on Windows has only been tested with an isolated setup.

If you just installed Codex, open it once before running the installer. It checks for an existing Codex settings directory. If you see `Codex klasörü bulunamadı`, check that your terminal and Codex use the same `CODEX_HOME`.

Choose the row for your app. The preview prints the proposed changes without writing files.

| App | Preview | Install or update | Uninstall |
| --- | --- | --- | --- |
| Claude Code | `node install.mjs --kuru` | `node install.mjs` | `node uninstall.mjs` |
| Codex CLI or desktop | `node install-codex.mjs --kuru` | `node install-codex.mjs` | `node uninstall-codex.mjs` |
| Google Antigravity | `node install-antigravity.mjs --kuru` | `node install-antigravity.mjs` | `node uninstall-antigravity.mjs` |

The integrations are independent. If you use both, run both installers. The installers preserve existing Hafız settings. You can leave the context window unchanged. If your app requests hook approval, review the commands before enabling them.

## Choose a language

Turkish is the default. To use English, set `"dil": "en"` and `"ozetDili": "en"` in the installed `hafiz-ayar.json` file. Keep the other fields intact. For Codex, run its installer again to refresh the summary prompt.

| App | Settings | Local conversation records |
| --- | --- | --- |
| Claude Code | `~/.claude/hafiz/hafiz-ayar.json` | `~/.claude/hafiz-durum/` |
| Codex | `~/.codex/hafiz/hafiz-ayar.json` | `~/.codex/hafiz-durum/` |
| Google Antigravity | `~/.gemini/hafiz/hafiz-ayar.json` | `~/.gemini/hafiz-durum/` |

If you set `CODEX_HOME`, use that directory in place of `~/.codex`. Existing custom hook installations may use different paths. Check the preview.

## Try it

Start a disposable conversation. Write “Color preference: blue.” Then change it to “Color preference: green.” After compaction, ask which color is current. Check the conversation’s `son-mesajlar.md` file for the underlying records. You can also run `node --test hooks/compact-zincir.test.mjs` to exercise 20 consecutive handoffs with synthetic data or `npm test` to run the full Node.js suite.

## Long conversations

Both clients look for decisions, restrictions and deadlines in the middle of long messages before shortening them. Across consecutive compactions, the session's first user message is kept as a goal anchor (`ilkMesaj`) and shown when it falls out of the recent message window. On Google Antigravity, an optional zero-token UI reminder fires once per compaction cycle at `uyariEsigi` (default `300000`, set `0` to disable), and long requests already present verbatim in the checkpoint's `# User Requests` section are not duplicated. If a Codex snapshot may be stale, the hook rereads the transcript. For supported user records over 8 MiB and up to 32 MiB, the reader can omit inline attachments and recover text, including queued human messages in Claude. It may also recover an explicit final correction in a very large multiline message. Time, byte and output limits still apply. Ambiguous, malformed or incomplete records can be skipped.

## Privacy and limits

- Hafız runs locally. It makes no independent network requests. Restored text becomes part of the context your app may send to its model and can consume tokens.
- The archive contains plain text. Secret masking is best effort. Use invented examples in bug reports. Never attach transcripts, settings, log files or personal archives.
- A paste sent together with your own words becomes a placeholder while your words are kept. When a Claude Code tagged paste is the entire message, such as a long dictation, its text is kept with a note saying it was pasted.
- Short approvals and question card answers are stored with the question they answer. Decisions that no longer fit the restored list remain in `karar-arsivi.md` in the session folder, up to 1,500 per side.
- Message and decision selection is rule-based and bounded. The default cleanup settings are seven days and 50 MB. Uninstalling removes the integration while leaving the archive and backups in place.
- An earlier approval is historical context. It does not authorize a new action. Compare conflicting statements with the latest user correction.
- The host controls compaction. An encrypted summary cannot be read or archived as plain text. The tool does not increase model capacity or guarantee recall.
