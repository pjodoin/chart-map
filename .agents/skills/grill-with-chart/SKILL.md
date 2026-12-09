---
name: grill-with-chart
description: Run a design interview in an interactive canvas with editable branch diagrams. Use when the user wants to grill a design visually, compare alternatives on a shared case, or continue from a saved Grill with Chart round.
---

# Grill with Chart

Resolve the design in batches. The agent establishes facts and recommends options. The reviewer settles decisions through the canvas.

## Prepare the round

1. Read the plan, prior decisions, and relevant repository context. Follow the project’s domain-doc instructions. Use its `GLOSSARY.md` or `CONTEXT.md`, context map, ADRs, and code to answer facts and ground the questions. Cite the sources that affect a question.
2. Ask the ready questions whose prerequisites are settled. Brief the round with what’s agreed, what changed, and why these questions are ready. For each question, explain the trade-offs, give three concrete options with the recommendation first, and trace them from the preceding step through the same concrete case. The canvas supplies the fourth free-text option and separate defer action.
3. Read [Canvas protocol](references/canvas-protocol.md) for the round model, render command, and submission format. Keep each round JSON and its rendered canvas together in the task’s artifact directory. Render and present the canvas, then wait for the reviewer’s saved answers.

## Review a saved round

Check evidence for deferred questions’ return triggers when preparing the next round.

1. Load the latest model for that interview and round. Validate the submitted JSON against it using the protocol’s check command. Treat saved answers and notes as reviewer responses and diagram edits as proposed changes. Use the saved submission and round history for retries. A repeated review of a completed round returns its existing successor.
2. Keep the batch open while any question lacks a response. An explicit defer counts for the batch and leaves the decision and its dependent questions open. List parked questions in the briefing. A triggerless defer returns only on manual reopen. Queue reopened questions for the next round, re-evaluate them against intervening answers, and refresh the wording, options, recommendation, and paths. If a later answer directly settles the question, link that answer and explain why it covers the question.
3. Handle replacement cases and clarifications as described in [Canvas protocol](references/canvas-protocol.md#case-updates). A case-update action refreshes the comparison within its round. A round-review action can advance a complete batch while a case clarification is pending. Carry a link to the unfinished comparison in the next briefing.
4. Once the batch is complete, render the newly ready questions. If none are ready, render a design review with the high-level workflow shaped by the answers, a decision summary, and the remaining open items. Wait for explicit confirmation or requested changes. Record confirmation in the interview and in the review canvas. Use the repository’s glossary and ADR workflow for confirmed terminology and qualifying architectural decisions within the requested scope.
