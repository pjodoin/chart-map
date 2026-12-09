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
