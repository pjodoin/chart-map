---
name: chart-map
description: Chart the intended behavior of a system from a Wayfinder map. Use to explore proposed workflows, submit diagram feedback to Wayfinder, or refresh the desired design after a decision is resolved.
---

# Chart Map

Keep Wayfinder issues authoritative for decisions. Keep the versioned desired design authoritative for the workflow projection. Read the map’s destination and the repository’s **Wayfinding operations** before working with issues.

## Chart a map

1. Find the map and its child issues using the tracker configuration. Read the map’s scope and fetch resolutions for the decisions that govern each workflow. Consult existing repo docs and code where the target design refers to current behavior. Establish which behavior has been agreed and which issue still controls each open branch.
2. Build or refresh the project’s desired-design file with [the workflow model](references/design.md). Use the established design path or propose `docs/desired-design.json` for a new file. Give workflows and steps stable IDs and link consequential rules to their source decisions. Represent unsettled behavior with a pending step. Add alternatives only where evidence or the user identifies meaningful choices.
3. Render with `python3 <skill>/scripts/render.py <desired-design.json> <chart.html>`. Deliver the chart using the host’s file mechanism. Finish when the overview opens on workflows and a reviewer can find the linked decisions and identify each pending point in the affected flow.

## Apply submitted feedback

Read [feedback and tracker operations](references/feedback.md) for an explicitly submitted diagram edit or exported feedback. Resolve each edit against fresh map data. Finish when each submitted change has a verified issue or comment link, or a concrete reason it needs clarification.

## Refresh after a resolution

Read the closed issue’s resolution and find the affected steps by their issue IDs. Update the versioned desired design to reflect the agreed behavior. Preserve independent open decisions and their links. Retire steps reachable only through alternatives the resolution ruled out. Use the original workflow IDs so specs and tickets can still refer to them.

Render the updated chart and trace a case that exercises the changed branch, including an overlap case when precedence changed. Finish when the desired-design change is visible, the resolved issue is linked, and any remaining open prerequisite still pauses the trace.

When handing off to a spec or implementation tickets, link affected workflows and issue resolutions. Derive acceptance criteria from observable branch outcomes and overlapping conditions. Flag pending decisions that affect the ticket’s behavior.
