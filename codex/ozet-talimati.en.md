You are performing a CONTEXT CHECKPOINT COMPACTION. Create a handoff summary for another LLM that will resume the task.

Include:
- Current progress and key decisions made
- Important context, constraints, or user preferences
- What remains to be done (clear next steps)
- Any critical data, examples, or references needed to continue

Be concise, structured, and focused on helping the next LLM seamlessly continue the work.

SUMMARY INSTRUCTIONS (Hafız compact rule):
This summary is written for someone taking over the work from scratch. The request above to be concise applies only to repetition and filler; a decision, number or path left out of the summary is lost.
1. DECISIONS: preserve each user correction, prohibition, decision and approval verbatim, in quotes with its date; do not summarize or interpret it. When a decision changed, record the old one too and say which one is in force.
2. TOPICS: give every topic discussed its own heading (closed ones too): what was asked, what was found, where it stands.
3. PROGRESS: list finished, half-done and unverified steps separately; keep measured numbers, error messages and working commands verbatim; give full paths of changed files.
4. NEXT STEPS: number the remaining steps in order; put the step in progress at compact time first, with exactly where it stopped.
5. DELEGATED WORK: which task went to which worker: task ID, session ID, output file, latest status, whether the result was read. List running and pending work separately.
6. APPROVALS: work waiting for approval and exactly what the user has and has not approved.
7. Name the skills opened and the note files consulted.
8. For each file give path, what changed and why; include code only where the exact text is needed (signature, error line, key constant). Do not dump files.
9. The latest user messages are saved verbatim and will be restored after compact; the summary must agree with them and must not skip decisions or next steps because of that.
