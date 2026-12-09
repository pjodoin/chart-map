#!/usr/bin/env python3
"""Render a Grill with Chart canvas or validate a saved submission."""

import argparse
import hashlib
import json
import re
from pathlib import Path
from urllib.parse import urlsplit


ASSETS = Path(__file__).resolve().parents[1] / "assets"
ROUND_FORMAT = "grill-with-chart.round.v1"
REVIEW_FORMAT = "grill-with-chart.review.v1"
NODE_KINDS = {"prior", "case", "decision", "action", "wait", "result"}
STATE_LIMIT = 15500


def require(condition, message):
    if not condition:
        raise ValueError(message)


def obj(value, name):
    require(isinstance(value, dict), f"{name} must be an object")
    return value


def array(value, name):
    require(isinstance(value, list), f"{name} must be an array")
    return value


def text(value, name, *, optional=False, limit=None):
    require(isinstance(value, str) and (optional or value.strip()), f"{name} must be text")
    if limit is not None:
        require(len(value.encode("utf-16-le")) // 2 <= limit, f"{name} exceeds {limit} characters")
    return value


def identity(value, name):
    require(isinstance(value, str) and re.fullmatch(r"[a-zA-Z0-9][a-zA-Z0-9_.-]*", value),
            f"{name} must be a stable ID")
    return value


def indexed(items, name):
    records = {}
    for item in array(items, name):
        item = obj(item, name)
        key = identity(item.get("id"), f"{name}.id")
        require(key not in records, f"{name} repeats ID {key!r}")
        records[key] = item
    return records


def lines(value, name):
    for line in array(value, name):
        text(line, name)


def sources(items, name):
    for source in array(items, name):
        source = obj(source, name)
        text(source.get("label"), f"{name}.label")
        if "href" in source:
            link = urlsplit(text(source["href"], f"{name}.href"))
            require(link.scheme in {"https", "http"} and link.hostname,
                    f"{name}.href must be an HTTP(S) URL")


def steps(items, name):
    for step in array(items, name):
        require(isinstance(step, list) and len(step) == 2 and isinstance(step[0], str)
                and step[0] in NODE_KINDS, f"{name} contains an invalid step")
        text(step[1], f"{name} step", limit=350)


def question_sections(question):
    return {
        "lead-in": question["before"],
        **{f"shared/{key}": value for key, value in question.get("shared", {}).items()},
        **{f"path/{option['id']}": option["steps"] for option in question["options"]},
    }


def validate_question(question, key):
    text(question.get("title"), f"{key}.title")
    text(question.get("chartTitle", question["title"]), f"{key}.chartTitle")
    lines(question.get("context"), f"{key}.context")
    require(question["context"], f"{key} needs context for the reviewer")
    sources(question.get("sources", []), f"{key}.sources")
    steps(question.get("before"), f"{key}.before")
    require({"prior", "case"} <= {kind for kind, _ in question["before"]},
            f"{key}.before needs a previous step and the shared case")
    shared = obj(question.get("shared", {}), f"{key}.shared")
    for branch, nodes in shared.items():
        identity(branch, f"{key}.shared ID")
        steps(nodes, f"{key}.shared.{branch}")
    options = indexed(question.get("options"), f"{key}.options")
    require(len(options) == 3, f"{key} needs three options")
    require(not {"custom", "defer"} & options.keys(), f"{key} uses a reserved option ID")
    for index, (option_id, option) in enumerate(options.items()):
        name = f"{key}.options.{option_id}"
        text(option.get("name"), f"{name}.name")
        text(option.get("label"), f"{name}.label")
        steps(option.get("steps"), f"{name}.steps")
        if index == 0:
            text(option.get("reason"), f"{name}.reason")
        if "next" in option:
            text(option["next"], f"{name}.next")
        if "prefix" in option:
            prefix = identity(option["prefix"], f"{name}.prefix")
            require(prefix in shared, f"{name}.prefix refers to an unknown shared path")


def validate_model(model):
    interview = obj(model.get("interview"), "interview")
    identity(interview.get("id"), "interview.id")
    text(interview.get("title"), "interview.title")
    if "review" in model:
        review = obj(model["review"], "review")
        require("questions" not in model, "Choose a round or a design review")
        require(type(review.get("confirmed", False)) is bool, "review.confirmed must be a boolean")
        summary = array(review.get("summary"), "review.summary")
        require(summary, "review.summary needs at least one decision")
        for item in summary:
            item = obj(item, "review.summary")
            text(item.get("title"), "review.summary title")
            text(item.get("detail"), "review.summary detail")
        lines(review.get("open", []), "review.open")
        sources(review.get("sources", []), "review.sources")
        flow = obj(review.get("flow"), "review.flow")
        steps(flow.get("before"), "review.flow.before")
        require(flow["before"], "review.flow.before needs a starting step")
        paths = indexed(flow.get("paths"), "review.flow.paths")
        require(paths, "review.flow.paths needs at least one path")
        for key, path in paths.items():
            text(path.get("title"), f"review.flow.paths.{key}.title")
            steps(path.get("steps"), f"review.flow.paths.{key}.steps")
            require(path["steps"], f"review.flow.paths.{key} needs a step")
        steps(flow.get("after", []), "review.flow.after")
        return

    round_number = model.get("round")
    require(type(round_number) is int and round_number > 0, "round must be a positive integer")
    briefing = obj(model.get("briefing"), "briefing")
    lines(briefing.get("summary"), "briefing.summary")
    require(briefing["summary"], "briefing.summary needs at least one paragraph")
    sources(briefing.get("sources", []), "briefing.sources")
    for item in indexed(briefing.get("deferred", []), "briefing.deferred").values():
        text(item.get("title"), "deferred.title")
        text(item.get("note", ""), "deferred.note", optional=True)
        text(item.get("trigger", ""), "deferred.trigger", optional=True)
    for item in indexed(briefing.get("pending", []), "briefing.pending").values():
        text(item.get("title"), "pending.title")
        text(item.get("clarification"), "pending.clarification")
        text(item.get("replacement"), "pending.replacement")
        chart = obj(item.get("chart"), "pending.chart")
        identity(chart.get("id"), "pending.chart.id")
        validate_question(chart, "pending.chart")
    for item in array(briefing.get("covered", []), "briefing.covered"):
        item = obj(item, "briefing.covered")
        text(item.get("title"), "covered.title")
        text(item.get("decision"), "covered.decision")
        text(item.get("why"), "covered.why")
        sources(item.get("sources", []), "covered.sources")
    questions = indexed(model.get("questions"), "questions")
    require(questions or briefing.get("pending") or briefing.get("deferred"),
            "Provide ready questions, open follow-ups, or a design review")
    require(not questions.keys() & {item["id"] for item in briefing.get("deferred", [])},
            "A question cannot be ready and deferred in the same round")
    for key, question in questions.items():
        validate_question(question, f"questions.{key}")


def revision(model):
    canonical = {key: value for key, value in model.items() if key != "initial"}
    payload = json.dumps(canonical, sort_keys=True, separators=(",", ":"), allow_nan=False).encode()
    return hashlib.sha256(payload).hexdigest()


def validate_round_state(model, state, *, initial=False):
    require(state.get("format") == ROUND_FORMAT, "Unrecognized round state")
    require(state.get("interview") == model["interview"]["id"] and state.get("round") == model["round"],
            "The response belongs to a different interview or round")
    if not initial:
        require(state.get("revision") == revision(model), "The response is for an older canvas revision")
    questions = indexed(model["questions"], "questions")
    answers = indexed(state.get("answers"), "answers")
    require(answers.keys() == questions.keys(), "The response must account for every question in the round")
    for key, answer in answers.items():
        question = questions[key]
        choice = text(answer.get("choice"), f"{key}.choice", optional=True)
        require(answer.get("question") == question["title"], f"{key} has a changed question title")
        note = text(answer.get("note", ""), f"{key}.note", optional=True, limit=1000)
        trigger = text(answer.get("trigger", ""), f"{key}.trigger", optional=True, limit=1000)
        require(choice == "defer" or not trigger, f"{key} has a trigger without a defer")
        if choice == "custom":
            text(answer.get("answer"), f"{key}.answer", limit=1000)
            require(answer.get("disposition") == "answered" and not note, f"{key} has an incomplete custom answer")
        else:
            options = {option["id"]: option["label"] for option in question["options"]}
            require(choice in options or choice in {"", "defer"}, f"{key} has an unknown option")
            disposition = "answered" if choice in options else "deferred" if choice == "defer" else "open"
            require(answer.get("disposition") == disposition and answer.get("answer") == options.get(choice),
                    f"{key} has an inconsistent answer")
    edits = set()
    for edit in array(state.get("diagramEdits", []), "diagramEdits"):
        edit = obj(edit, "diagramEdits")
        question_id = identity(edit.get("questionId"), "diagramEdits.questionId")
        section_id = text(edit.get("sectionId"), "diagramEdits.sectionId")
        require(question_id in questions and section_id in question_sections(questions[question_id]),
                "A diagram edit refers to an unknown section")
        key = (question_id, section_id)
        require(key not in edits, "The response contains duplicate diagram edits")
        edits.add(key)
        steps(edit.get("steps"), f"diagramEdits.{section_id}")
    briefing = model["briefing"]
    deferred = {item["id"] for item in briefing.get("deferred", [])}
    pending = {item["id"] for item in briefing.get("pending", [])}
    reopened = array(state.get("reopened", []), "reopened")
    require(all(isinstance(key, str) and key in deferred for key in reopened)
            and len(reopened) == len(set(reopened)), "A reopen request refers to an unknown or repeated question")
    for field, allowed in (("caseRequests", questions), ("clarifications", pending)):
        for key, item in indexed(state.get(field, []), field).items():
            require(key in allowed, f"{field} refers to unknown ID {key!r}")
            text(item.get("text"), field, limit=1000)
    require(len(json.dumps(state, ensure_ascii=False, separators=(",", ":")).encode()) <= STATE_LIMIT,
            "The saved round is too large")
    return [key for key, answer in answers.items() if answer["disposition"] == "open"]


def check_submission(model, state):
    action = text(state.get("action"), "action")
    if "review" in model:
        require(state.get("format") == REVIEW_FORMAT and state.get("interview") == model["interview"]["id"],
                "The confirmation belongs to a different design review")
        require(state.get("revision") == revision(model), "The confirmation is for an older design review")
        require(action in {"confirm-design", "request-changes"}, "Unrecognized review action")
        if action == "request-changes":
            text(state.get("changes"), "changes", limit=3000)
        return {"action": action, "interview": state["interview"]}
    require(action in {"review-round", "update-cases"}, "Unrecognized round action")
    unanswered = validate_round_state(model, state)
    if action == "update-cases":
        require(state.get("caseRequests") or state.get("clarifications"), "There is no case update to review")
    return {"action": action, "round": model["round"], "roundComplete": not unanswered,
            "unanswered": unanswered, "mayAdvance": action == "review-round" and not unanswered}


def unique_keys(pairs):
    result = {}
    for key, value in pairs:
        require(key not in result, f"Duplicate JSON key {key!r}")
        result[key] = value
    return result


def read_json(path):
    return obj(json.loads(path.read_text(encoding="utf-8-sig"), object_pairs_hook=unique_keys), str(path))


def render(model, output, standalone):
    is_review = "review" in model
    version = revision(model)
    state = model.get("initial")
    if state is not None:
        require(not is_review, "Initial round state belongs to a question round")
        validate_round_state(model, obj(state, "initial"), initial=True)
        state = {**state, "revision": version}
    root = f"grill-with-chart-{version[:32]}"
    kind = "review" if is_review else "canvas"
    envelope = {"model": {key: value for key, value in model.items() if key != "initial"},
                "revision": version, "initial": state}
    payload = json.dumps(envelope, allow_nan=False).replace("<", "\\u003c")
    template = (ASSETS / f"{kind}.html").read_text(encoding="utf-8")
    script = (ASSETS / f"{kind}.js").read_text(encoding="utf-8")
    bridge = (ASSETS / "bridge.js").read_text(encoding="utf-8")
    script = script.replace("__ROOT__", root).replace("__ROUND_DATA__", payload, 1)
    runtime = "(() => {\n" + bridge + "\n" + script + "\n})();"
    html = template.replace("__ROOT__", root).replace("__CANVAS_SCRIPT__", runtime, 1)
    if standalone:
        html = ('<!doctype html>\n<html lang="en"><meta charset="utf-8">\n'
                '<meta name="viewport" content="width=device-width, initial-scale=1">\n'
                '<meta name="color-scheme" content="light dark">\n'
                '<title>Grill with Chart</title>\n' + html + "\n</html>\n")
    output.write_text(html, encoding="utf-8")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("model", type=Path)
    parser.add_argument("output", nargs="?", type=Path)
    parser.add_argument("--standalone", action="store_true")
    parser.add_argument("--check-submission", type=Path, metavar="JSON")
    args = parser.parse_args()
    if bool(args.output) == bool(args.check_submission):
        parser.error("Choose an output HTML path or --check-submission JSON")
    if args.output and args.output.resolve() == args.model.resolve():
        parser.error("Choose an HTML path different from the model")
    try:
        model = read_json(args.model)
        validate_model(model)
        if args.check_submission:
            print(json.dumps(check_submission(model, read_json(args.check_submission))))
        else:
            render(model, args.output, args.standalone)
    except (OSError, ValueError) as error:
        parser.exit(1, f"{error}\n")


if __name__ == "__main__":
    main()
