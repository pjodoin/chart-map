# Chart Map

Review the system a Wayfinder map is designing. Open an overview of its workflows, inspect the resulting logic, and trace a case through alternative decisions before submitting feedback.

## Try the example

From this repository, run:

```sh
python3 .agents/skills/chart-map/scripts/render.py .agents/skills/chart-map/references/example.json chart.html
```

Open `chart.html` in a browser. Choose **Notification delivery**, set both **Urgent** and **During quiet hours** to **Yes**, then select **Trace case**. The route pauses at the open precedence decision. Compare the two alternatives against the same input. Try editing an existing transition to stage feedback.

## Use the skill

Invoke `chart-map` with the URL or path of your Wayfinder map and its repository context. The skill builds the versioned desired design and renders the interactive canvas. Export submitted feedback from the canvas and return it to the skill to attach to an existing issue or raise a new decision question. Refresh the desired design after a Wayfinder resolution.

The [skill](.agents/skills/chart-map/SKILL.md) describes the workflow. The [model reference](.agents/skills/chart-map/references/design.md) defines the desired-design file. The canvas runs as standalone HTML. Its browser controls create feedback files for the skill to process. The interactive trace is temporary.

## Grill with Chart

Use `$grill-with-chart` to work through a design in saved canvas rounds. Compare options on a shared case, edit their branch diagrams, and submit the saved round for the agent to review. The [skill](.agents/skills/grill-with-chart/SKILL.md) describes the workflow. The [design](docs/grill-with-chart-design.md) records the confirmed behavior.

Render a standalone sample with Python 3:

```sh
python3 .agents/skills/grill-with-chart/scripts/render.py .agents/skills/grill-with-chart/references/example.json grill-round.html --standalone
```
