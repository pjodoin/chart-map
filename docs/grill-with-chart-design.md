# Grill with Chart design

Confirmed on December 9, 2026 after seven interview rounds and 14 decisions.

Grill with Chart presents a design interview as a series of saved canvas rounds. The agent prepares the questions that are ready, the reviewer compares their consequences on the canvas, and the agent reviews the saved batch before preparing the next round. The [Chart Map skill](../.agents/skills/chart-map/SKILL.md) supplies the precedent for tracing a shared case through alternate workflows and returning diagram edits as feedback.

## Interview flow

```mermaid
flowchart TD
    Ground["Read repository context and earlier decisions"] --> Brief["Brief the round and show the ready questions"]
    Brief --> Explore["Work through one question and its diagram at a time"]
    Explore --> Compare["Compare paths on a shared case and propose diagram edits"]
    Explore --> Answer["Choose an option or answer in your own words"]
    Explore --> Defer["Explicitly defer a question"]
    Compare --> Save["Save the round and ask the agent to review"]
    Answer --> Save
    Defer --> Save
    Save --> Complete{"Does each question have a response?"}
    Complete -->|Some questions are unanswered| Explore
    Complete -->|Every question is answered or deferred| Ready{"Are more questions ready?"}
    Ready -->|Yes| Brief
    Ready -->|No| Confirm["Review the design and any open items for confirmation"]
    Defer -.-> Park["Keep the decision open in the Deferred questions list"]
    Park -.-> Reopen["Recheck when the trigger is met or the reviewer reopens it"]
    Reopen -.-> Ready
    Compare -.-> Clarify["If an important case detail is missing, keep the chart and ask for it"]
    Clarify -.->|Still pending when the round advances| Brief
```

## Round and question canvas

- Open on a briefing that summarizes relevant settled decisions and explains why this set of questions is ready. Give each question enough context to understand its trade-offs before choosing.
- Show one question and its workflow at a time. Use **Previous** and **Next** to move through the round while preserving answers and diagram edits.
- Show three concrete options. Put the recommendation first and mark it clearly. Make **Answer in your own words** the fourth visible option, with a separate **Defer** action.
- Put the editable branch diagram beneath the question. Include the preceding step, the shared case, and the steps and outcomes each option changes. Let the reviewer show several paths together with checkboxes. Use a neutral slate palette with muted blue accents.
- Let the reviewer rewrite, add, move, and remove steps in the shared lead-in, shared branch segments, or an option’s path. Update the diagram during editing and treat saved edits as proposals for review.

## Shared cases

The agent proposes an initial case and immediately traces every option against it. The reviewer can describe a replacement case in their own words. Use the same case and inputs across the options being compared.

If a missing detail changes the replacement case’s outcome, keep the current comparison visible and ask one focused clarification in the canvas. Retrace the options once the case is clear. A pending clarification can stay open as a completed batch advances. Link to the unfinished comparison from the next briefing so the reviewer can return to its question and chart.

## Saved answers and deferred decisions

- **Save round** records answers and proposed diagram edits in the canvas. **Ask agent to review** sends the saved round to the agent on the reviewer’s request.
- Advance a batch after each question has an answer or explicit defer. An unanswered question keeps the current batch open. An explicit defer leaves the underlying decision open, and questions that depend on it wait.
- Keep a collapsed **Deferred questions** list in the briefing. Return a deferred question to consideration when its trigger is met or the reviewer reopens it. A question parked without a trigger waits for the reviewer to reopen it. Include any still-deferred items in the final review.
- Queue a manually reopened question for the next round and re-evaluate it against intervening answers. Refresh the question, options, recommendation, and comparison paths. If a later answer directly settles the same question, mark it as covered, link that answer, and explain why it applies.
- When the ready questions are settled, present the high-level flowchart, decision summary, and open items. Let the reviewer confirm the design or request changes.

## Repository context

Follow the project’s domain-documentation instructions, commonly in `docs/agents/domain.md`. Read the relevant `GLOSSARY.md` or `CONTEXT.md`, following the repository’s context map when present. Consult relevant ADRs and code to resolve facts before asking the reviewer. Use the project’s terminology and link sources beside the questions they inform. Record confirmed terms and qualifying architectural decisions through the project’s existing glossary and ADR workflow. [Matt Pocock’s domain documentation guidance](https://github.com/mattpocock/skills/blob/main/skills/engineering/setup-matt-pocock-skills/domain.md)
