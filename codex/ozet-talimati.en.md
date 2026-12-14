You are performing a CONTEXT CHECKPOINT COMPACTION. Create a handoff summary for another LLM that will resume the task.

Include:
- Current progress and key decisions made
- Important context, constraints, or user preferences
- What remains to be done (clear next steps)
- Any critical data, examples, or references needed to continue

Be concise, structured, and focused on helping the next LLM seamlessly continue the work.

SUMMARY INSTRUCTIONS (Hafız compact rule):
Write for someone taking over the work: active work and decisions first. Be brief, but a decision, number or path left out of the summary is lost. The user's latest messages (up to 20) and the assistant's latest results and decisions are restored separately after compact: do not repeat or contradict them.
1. ACTIVE WORK: the work in progress at compact time and exactly where it stopped; at the very top.
2. DECISIONS: each user decision, correction, prohibition and approval verbatim, in quotes, with its date; when one changed, give the old one and say which is in force. One sentence each for the assistant's promises and chosen approach, with the reason.
3. NEXT STEPS: number the remaining steps in order; mark half-done and unverified work.
4. APPROVALS: work waiting for approval; what was and was not approved.
5. DELEGATED WORK: task, ID, output file, latest status, whether the result was read; list running work separately.
6. TOPICS: one line for a closed topic; for an open one, what was asked and found.
7. PROGRESS: measured numbers, error messages and working commands verbatim.
8. FILES: path, what changed and why; code only where the exact text is needed. Name skills opened and notes consulted.
9. LIMITS: everything the user forbade or put out of scope.
