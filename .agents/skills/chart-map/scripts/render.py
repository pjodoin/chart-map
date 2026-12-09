#!/usr/bin/env python3
"""Validate a desired design and render a standalone Chart Map canvas."""

import argparse
import hashlib
import json
from pathlib import Path
import re


ASSETS = Path(__file__).resolve().parents[1] / "assets"


def object_field(value, name):
    if not isinstance(value, dict):
        raise ValueError(f"{name} must be an object")
    return value


def text_field(value, name):
    if not isinstance(value, str) or not value.strip():
        raise ValueError(f"{name} must be nonempty text")
    return value


def keyed(value, name):
    for key, value in object_field(value, name).items():
        if not re.fullmatch(r"[A-Za-z0-9_.:/#-]+", key):
            raise ValueError(f"{name} has an invalid ID {key!r}")
        yield key, value


def record_fields(value, name, required, optional=()):
    fields = object_field(value, name)
    for key in required:
        text_field(fields.get(key), f"{name}.{key}")
    for key in optional:
        if key in fields:
            text_field(fields[key], f"{name}.{key}")
    return fields


def validate_node(workflow_id, node_id, node, workflow, decisions, workflows):
    name = f"{workflow_id}.{node_id}"
    node = record_fields(node, name, ("title", "kind"), ("detail", "decision", "workflow"))
    decision = node.get("decision")
    if decision is not None and decision not in decisions:
        raise ValueError(f"{name} refers to unknown decision {decision!r}")
    related = node.get("workflow")
    if related is not None and (related == workflow_id or related not in workflows):
        raise ValueError(f"{name} refers to unknown or identical related workflow {related!r}")
    kind = node["kind"]

    if kind == "condition":
        fact = text_field(node.get("fact"), f"{name}.fact")
        if fact not in workflow["facts"]:
            raise ValueError(f"{name} refers to unknown case input {fact!r}")
        targets = [text_field(node.get(key), f"{name}.{key}") for key in ("yes", "no")]
    elif kind == "step":
        targets = [text_field(node.get("next"), f"{name}.next")]
    elif kind == "pending":
        if decision is None or decisions[decision]["state"] != "open":
            raise ValueError(f"{name} must link to an open decision")
        targets = [
            record_fields(option, f"{name}.{option_id}", ("title", "next"))["next"]
            for option_id, option in keyed(node.get("options"), f"{name}.options")
        ]
    elif kind == "outcome":
        targets = []
    else:
        raise ValueError(f"{name} has unknown kind {kind!r}")

    for target in targets:
        if target not in workflow["nodes"]:
            raise ValueError(f"{name} leads to unknown node {target!r}")
    return targets


def validate(data):
    data = object_field(data, "design")
    record_fields(data.get("map"), "map", ("id", "title", "destination"), ("source",))
    decisions = object_field(data.get("decisions"), "decisions")
    for decision_id, decision in keyed(decisions, "decisions"):
        name = f"decisions.{decision_id}"
        decision = record_fields(decision, name, ("title", "state"), ("source", "summary"))
        if decision["state"] not in ("open", "resolved", "closed"):
            raise ValueError(f"{name} has an unknown state")
        blockers = decision.get("blockers", [])
        if not isinstance(blockers, list) or any(
            not isinstance(blocker, str) or blocker == decision_id or blocker not in decisions
            for blocker in blockers
        ):
            raise ValueError(f"{name} has an invalid blocker")

    workflows = object_field(data.get("workflows"), "workflows")
    for workflow_id, workflow in keyed(workflows, "workflows"):
        name = f"workflows.{workflow_id}"
        workflow = record_fields(workflow, name, ("title", "entry"), ("summary",))
        for fact_id, label in keyed(workflow.get("facts"), f"{name}.facts"):
            text_field(label, f"{name}.facts.{fact_id}")
        nodes = object_field(workflow.get("nodes"), f"{name}.nodes")
        if workflow["entry"] not in nodes:
            raise ValueError(f"{name} has an unknown entry node")
        edges = {
            node_id: validate_node(workflow_id, node_id, node, workflow, decisions, workflows)
            for node_id, node in keyed(nodes, f"{name}.nodes")
        }
        pending = [workflow["entry"]]
        reached = set()
        while pending:
            node_id = pending.pop()
            if node_id not in reached:
                reached.add(node_id)
                pending.extend(edges[node_id])
        if unreached := nodes.keys() - reached:
            raise ValueError(f"{name} has unreachable steps: {', '.join(sorted(unreached))}")


def unique_keys(pairs):
    result = {}
    for key, value in pairs:
        if key in result:
            raise ValueError(f"Duplicate key {key!r}")
        result[key] = value
    return result


def render(design, output):
    validate(design)
    canonical = json.dumps(design, sort_keys=True, separators=(",", ":")).encode("utf-8")
    snapshot = {"revision": hashlib.sha256(canonical).hexdigest(), "design": design}
    payload = json.dumps(snapshot).replace("<", "\\u003c")
    template = (ASSETS / "canvas.html").read_text(encoding="utf-8")
    source = (ASSETS / "trace.js").read_text(encoding="utf-8")
    html = template.replace("__TRACE_ENGINE__", source, 1).replace("__DESIGN_SNAPSHOT__", payload, 1)
    output.write_text(html, encoding="utf-8")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("design", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    if args.design.resolve() == args.output.resolve():
        parser.error("Choose a different path for the HTML output")
    try:
        data = json.loads(args.design.read_text(encoding="utf-8"), object_pairs_hook=unique_keys)
        render(data, args.output)
    except (OSError, ValueError) as error:
        parser.exit(1, f"{error}\n")


if __name__ == "__main__":
    main()
