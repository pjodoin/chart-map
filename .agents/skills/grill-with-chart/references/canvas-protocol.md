# Canvas protocol

Use UTF-8 JSON and stable IDs within an interview. Keep the latest model and its predecessor round models in the task’s writable artifact directory. Keep validated submissions beside them so you can resume or recognize a repeated review. Use the rendered model that generated the submission to check its revision, then compare it with the latest round before advancing.

## Round model

See [the sample round](example.json) for a complete two-question model. Its topics and answers are examples.

| Field | Content |
| --- | --- |
| `interview` | Object with stable `id` and human-readable `title`. |
| `round` | Positive integer. |
| `briefing.summary` | Paragraphs covering what’s settled and why the round is ready. |
| `briefing.sources` | Optional references with `label` and optional HTTP(S) `href`. Use a path and line in the label for local sources. |
| `briefing.deferred` | Optional records with `id`, `title`, optional `note`, and optional `trigger`. The ID is the parked decision’s original ID. |
| `briefing.covered` | Optional records with `title`, `decision`, `why`, and optional `sources` linking the later answer. |
| `briefing.pending` | Optional unfinished comparisons with stable `id`, `title`, requested `replacement`, one `clarification`, and `chart` containing the earlier question model. |
| `questions` | The current batch. Each question has `id`, `title`, optional `chartTitle`, `context` paragraphs, optional `sources`, `before` steps, and exactly three `options`. |
| `initial` | Optional compatible saved state for a revision of the same round. Carry forward only responses and diagram proposals that still mean the same thing. |

A step is `[kind, text]`. Kinds are `prior`, `case`, `decision`, `action`, `wait`, and `result`. The lead-in includes a `prior` step and a `case`. An option has a stable `id`, short `name`, full `label`, and `steps`. Give the first option a `reason`. If branches share steps after the fork, add a `shared` object on the question and point those options’ `prefix` fields at the shared entry. Reserve `custom` and `defer` for the controls the canvas supplies.

## Render and present

```sh
python3 <skill>/scripts/render.py <round.json> <round.html>
```

Use the available Python 3 executable. In the Codex inline visualization host, render a fragment to a writable, durable location visible to the host. Present it with the visualization content reference on its own line and an absolute path.

```text
visualize{"path":"<absolute-path>/round.html","mode":"wide"}
```

For a host without inline visualization, render with `--standalone` and give the user the HTML file. The canvas saves to the host’s widget state when available and uses browser storage in standalone mode. **Ask agent to review** opens the chat follow-up on the canvas host. In standalone mode, **Download saved round** produces JSON for the reviewer to share with the agent. The case-update and design-review controls use the same handoff.

## Validate and apply submissions

Save the JSON from the explicit chat follow-up or uploaded download to a working file and check it before using it.

```sh
python3 <skill>/scripts/render.py <round.json> --check-submission <submission.json>
```

The checker validates the interview, round, revision, question and option IDs, and edited sections. It reports unanswered IDs and whether the action can advance the batch. Repeat submissions for an already reviewed round use the existing result. An older revision needs review in the current canvas. A save in the widget alone is a draft until the reviewer requests review.

- `review-round` reviews answers and diagram proposals. Advance only when `mayAdvance` is true. Resolve facts the agent can inspect. Use explicitly accepted answers to determine which questions become ready.
- `reopened` is a set of parked question IDs requested for the next round. Keep the original IDs and history. Recheck each against intervening decisions and prerequisites before re-asking it. When an explicit later answer covers it, include the explanation and a reference to that answer in `briefing.covered`.
- `diagramEdits` list proposed replacements to `lead-in`, `shared/<id>`, or `path/<id>`. Preserve the reviewer’s intent and distinguish an illustrative edit from an accepted change to intended behavior.

## Case updates

`caseRequests` holds replacement descriptions keyed by question ID. `clarifications` holds replies keyed by pending comparison ID. **Ask agent to update cases** sends an `update-cases` action that keeps the current decision batch in place. A batch review can also include these entries.

For a clear request, redraw every option using the new shared case. If a missing detail changes the result, preserve the original chart and add one `briefing.pending` entry with the request, original question chart, and focused clarification. Carry pending entries into the next briefing when the batch advances. Use the same pending ID until the comparison is clarified. Release a resolved entry once you show the retraced comparison.

When rendering an updated model within a round, use `initial` to restore compatible responses and unreviewed diagram proposals from the validated submission. Keep the response envelope’s interview and round fields and omit incompatible entries. Include an open response for every question that still needs an answer. Remove consumed case requests and clarifications from `initial` so they are not submitted again. When revising the wording or labels without changing meaning, match their current text in the carried-forward answers. The renderer stamps the new revision.

## Design review

Use the same renderer and submission check for the final design. Supply `interview` and a `review` object in place of the round fields.

- `review.flow.before` contains the flow’s starting steps. `review.flow.paths` contains one or more records with `id`, `title`, and `steps`. Use optional `review.flow.after` for a shared end. Chart what the answers shaped in the project, including relevant branches.
- `review.summary` is a list of `title` and `detail` records of settled decisions. Use optional `review.open` for items that remain open and optional `review.sources` for their sources.
- A `confirm-design` submission confirms that specific review revision. Record it and render the review with `review.confirmed` set to true. A `request-changes` submission carries the reviewer’s requested changes.
