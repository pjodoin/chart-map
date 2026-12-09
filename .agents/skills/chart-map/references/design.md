# Desired-design model

Store the target workflow as versioned JSON. A workflow represents the behavior that results from decisions. A decision records its relationship to Wayfinder. Give each map, decision, workflow, and node a stable ID. Link decision sources to issue URLs, resolution comments, or local issue paths.

| Field | Meaning |
| --- | --- |
| `map` | Object with `id`, `title`, and `destination`. Optional `source` links to the tracker map. |
| `decisions` | Object keyed by decision ID. Each value has `title` and `state` (`open`, `resolved`, or `closed`). Optional `source`, `summary`, and `blockers` (decision IDs). Use `resolved` only for a verified answer. |
| `workflows` | Object keyed by workflow ID. Each value has `title`, optional `summary`, an `entry` node ID, `facts` keyed by case input, and `nodes` keyed by node ID. Fact values are human-readable labels. |

Every node has a `title`, `kind` and optional `decision`, `detail` or related `workflow` ID. All nodes must be reachable from the entry through an agreed transition or a pending alternative.

| Node kind | Required fields | Trace action |
| --- | --- | --- |
| `step` | `next` | Continue to that node. |
| `condition` | `fact`, `yes`, `no` | Follow the branch corresponding to the case input. Pause for missing input. |
| `pending` | `decision` referring to an open issue, `options` keyed by alternative ID | Stop until the reviewer explicitly chooses an alternative. Each option has `title` and `next`. The options object may be empty. |
| `outcome` | `title` | Finish the trace. |

The same case inputs apply when comparing alternatives. A later pending step pauses the trace independently. The model permits workflow cycles for depiction. The single-case trace reports a cycle on revisiting a node with the same inputs. Represent prerequisites as pending steps wherever the behavior depends on their resolution.

Read [the example](example.json) for a precedence decision with two alternatives. It uses the same urgent, quiet-hours input to show two different terminal outcomes.
