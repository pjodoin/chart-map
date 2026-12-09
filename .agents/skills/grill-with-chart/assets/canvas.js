(() => {
  const {model, revision, initial} = __ROUND_DATA__;
  const {questions, briefing, round} = model;
  const root = document.getElementById("__ROOT__");
  const get = name => root.querySelector("[data-" + name + "]");
  const form = get("form");
  const submit = form.querySelector('button[type="submit"]');
  const pagerBars = [...form.querySelectorAll("[data-question-pager]")];
  const pagerButtons = [...form.querySelectorAll("[data-question-step]")];
  const review = get("review");
  const caseReview = get("case-review");
  const format = "grill-with-chart.round.v1";
  const interview = model.interview.id;
  const bridge = grillBridge(format + "/" + interview + "/" + round + "/" + revision);
  const noteLimit = 1000;
  const stepLimit = 350;
  const nodeKinds = {prior: "Previous step", case: "Shared case", decision: "Decision", action: "Action", wait: "Wait", result: "Outcome"};
  const draft = Object.fromEntries(questions.map(({id}) => [id, {choice: "", note: "", trigger: ""}]));
  const reopened = new Set();
  const caseRequests = new Map();
  const clarifications = new Map();
  let saved = null;
  let saving = false;
  let reviewing = false;
  let diagramEdits = [];
  let currentQuestion = 0;
  const panels = new Map();
  const visiblePaths = new Map(questions.map(question => [
    question.id, new Set(question.options.map(option => option.id))
  ]));
  const sectionsFor = question => [
    {id: "lead-in", label: "Shared lead-in", steps: question.before},
    ...Object.entries(question.shared ?? {}).map(([id, steps]) => ({
      id: "shared/" + id,
      label: "Shared by " + question.options.filter(option => option.prefix === id).map(option => option.name).join(" and "),
      steps
    })),
    ...question.options.map(option => ({id: "path/" + option.id, label: option.name, steps: option.steps}))
  ];
  const diagramSections = new Map(questions.map(question => [question, sectionsFor(question)]));

  function make(tag, text, className) {
    const element = document.createElement(tag);
    if (text) element.textContent = text;
    if (className) element.className = className;
    return element;
  }

  function appendSources(parent, sources = []) {
    if (!sources.length) return;
    const list = make("ul", "", "grill-sources");
    for (const source of sources) {
      const item = make("li");
      if (source.href) {
        const link = make("a", source.label);
        link.href = source.href;
        link.target = "_blank";
        link.rel = "noopener noreferrer";
        item.append(link);
      } else item.textContent = source.label;
      list.append(item);
    }
    parent.append(list);
  }

  function draftChanged() {
    get("save-status").textContent = "";
    get("review-status").textContent = "";
    refreshProgress();
  }

  function textField(labelText, value, onInput) {
    const label = make("label", labelText);
    const input = make("textarea");
    input.rows = 2;
    input.maxLength = noteLimit;
    input.value = value;
    input.addEventListener("input", () => {
      onInput(input.value);
      draftChanged();
    });
    label.append(input);
    return label;
  }

  function connector() {
    const line = make("div", "", "grill-trunk");
    line.setAttribute("aria-hidden", "true");
    return line;
  }

  function nodeList(steps) {
    const list = make("ol", "", "grill-node-list");
    for (const [kind, text] of steps) {
      const node = make("li", "", "grill-node");
      node.dataset.kind = kind;
      if (kind !== "action") node.append(make("span", nodeKinds[kind], "grill-node-type"));
      node.append(make("span", text || "Untitled step"));
      list.append(node);
    }
    return list;
  }

  function stepsFor(question, sectionId) {
    const sections = diagramSections.get(question);
    const edit = sections && diagramEdits.find(item => item.questionId === question.id && item.sectionId === sectionId);
    return edit?.steps ?? (sections ?? sectionsFor(question)).find(section => section.id === sectionId)?.steps ?? [];
  }

  function renderPath(question, option, steps) {
    const route = make("section", "", "grill-route");
    const heading = make("h4", option.name, "grill-route-title");
    if (diagramSections.has(question) && option.id === draft[question.id].choice) {
      route.dataset.preview = "";
      const savedChoice = saved?.answers.find(answer => answer.id === question.id)?.choice;
      heading.append(make("span", savedChoice === option.id ? "Saved" : "Selected to preview", "grill-recommend"));
    }
    route.append(heading, connector());
    if (steps.length) route.append(nodeList(steps));
    else route.append(make("p", "No additional steps", "grill-node"));
    if (option.next) route.append(make("p", "Possible follow-up · " + option.next, "grill-later"));
    return route;
  }

  function fork(arms) {
    const row = make("div", "", "grill-fork");
    const total = arms.reduce((sum, arm) => sum + arm.width, 0);
    const gap = 8 * (arms.length - 1);
    const midpoint = width => {
      const fraction = width / total / 2;
      return "calc(" + (fraction * 100) + "% - " + (fraction * gap) + "px)";
    };
    row.style.setProperty("--fork-start", midpoint(arms[0].width));
    row.style.setProperty("--fork-end", midpoint(arms.at(-1).width));
    for (const {view, width} of arms) {
      const arm = make("div", "", "grill-arm");
      arm.style.flexGrow = width;
      arm.append(connector(), view);
      row.append(arm);
    }
    return row;
  }

  function branchPaths(question, options) {
    const groups = new Map();
    for (const option of options) {
      const prefix = option.prefix && stepsFor(question, "shared/" + option.prefix);
      const key = prefix?.length ? option.prefix : option.id;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(option);
    }
    return fork([...groups.values()].map(group => {
      const first = group[0];
      const shared = first.prefix ? stepsFor(question, "shared/" + first.prefix) : [];
      if (group.length === 1) {
        return {width: 1, view: renderPath(question, first, [...shared, ...stepsFor(question, "path/" + first.id)])};
      }
      const view = make("div");
      const sharedLabel = "Shared by " + group.map(option => option.name).join(" and ");
      const prefix = nodeList(shared);
      prefix.firstElementChild.prepend(make("span", sharedLabel, "grill-shared-label"));
      view.append(prefix, connector(), fork(group.map(option => ({
        width: 1, view: renderPath(question, option, stepsFor(question, "path/" + option.id))
      }))));
      return {width: group.length, view};
    }));
  }

  function showPaths(figure, question, options) {
    const before = stepsFor(question, "lead-in");
    const leadIn = before.length ? [make("div", "", "grill-lead-in"), connector()] : [];
    if (before.length) leadIn[0].append(nodeList(before));
    figure.replaceChildren(...leadIn, branchPaths(question, options));
  }

  function renderDiagram(question) {
    const panel = panels.get(question.id);
    const visible = visiblePaths.get(question.id);
    for (const [id, input] of panel.checkboxes) {
      input.checked = visible.has(id);
      input.disabled = input.checked && visible.size === 1;
    }
    const options = question.options.filter(option => visible.has(option.id));
    showPaths(panel.figure, question, options);
    const edits = diagramEdits.filter(edit => edit.questionId === question.id);
    const earlier = (saved?.diagramEdits ?? []).filter(edit => edit.questionId === question.id);
    panel.notice.textContent = JSON.stringify(edits) !== JSON.stringify(earlier)
      ? "Unsaved flowchart edits" : edits.length ? "Flowchart edits saved" : "";
  }

  function editSteps(question, section, steps) {
    const remaining = diagramEdits.filter(edit => edit.questionId !== question.id || edit.sectionId !== section.id);
    if (JSON.stringify(steps) !== JSON.stringify(section.steps)) {
      remaining.push({questionId: question.id, sectionId: section.id, section: section.label, steps});
    }
    diagramEdits = remaining.sort((left, right) =>
      left.questionId.localeCompare(right.questionId) || left.sectionId.localeCompare(right.sectionId));
    const panel = panels.get(question.id);
    if (panel.target.value === section.id) panel.restore.disabled = JSON.stringify(steps) === JSON.stringify(section.steps);
    renderDiagram(question);
    draftChanged();
  }

  function editorButton(label, run) {
    const button = make("button", label, "grill-secondary cursor-interaction");
    button.type = "button";
    button.addEventListener("click", run);
    return button;
  }

  function renderEditor(question, focusIndex) {
    const panel = panels.get(question.id);
    const section = diagramSections.get(question).find(item => item.id === panel.target.value);
    const steps = stepsFor(question, section.id);
    const editors = [];
    panel.editorSteps.replaceChildren(...steps.map(([kind, text], index) => {
      const row = make("div", "", "grill-editor-step");
      const label = make("textarea");
      label.value = text;
      label.rows = 2;
      label.maxLength = stepLimit;
      label.setAttribute("aria-label", "Step " + (index + 1) + " text");
      const type = make("select");
      type.setAttribute("aria-label", "Step " + (index + 1) + " type");
      for (const [id, name] of Object.entries(nodeKinds)) {
        const option = make("option", name);
        option.value = id;
        type.append(option);
      }
      type.value = kind;
      const update = () => editSteps(question, section, stepsFor(question, section.id).map(
        (step, at) => at === index ? [type.value, label.value] : step
      ));
      label.addEventListener("input", update);
      type.addEventListener("change", update);
      function move(to) {
        const next = [...stepsFor(question, section.id)];
        const [step] = next.splice(index, 1);
        next.splice(to, 0, step);
        editSteps(question, section, next);
        renderEditor(question, to);
      }
      const earlier = editorButton("Move earlier", () => move(index - 1));
      earlier.disabled = index === 0;
      const later = editorButton("Move later", () => move(index + 1));
      later.disabled = index === steps.length - 1;
      const remove = editorButton("Remove step", () => {
        editSteps(question, section, stepsFor(question, section.id).filter((_, at) => at !== index));
        renderEditor(question, Math.min(index, steps.length - 2));
      });
      for (const button of [earlier, later, remove]) button.setAttribute("aria-label", button.textContent + " " + (index + 1));
      const actions = make("div", "", "grill-editor-buttons");
      actions.append(earlier, later, remove);
      row.append(label, type, actions);
      editors.push(label);
      return row;
    }));
    panel.restore.disabled = JSON.stringify(steps) === JSON.stringify(section.steps);
    if (focusIndex !== undefined) (editors[focusIndex] ?? panel.add).focus();
    if (!steps.length) panel.editorSteps.append(make("p", "Add a step to build this part of the diagram.", "grill-muted"));
  }

  function questionDiagram(question) {
    const chart = make("section", "", "grill-flow");
    const heading = make("h4", "Workflow", "grill-workflow-title");
    heading.id = "__ROOT__-flow-" + question.id;
    chart.setAttribute("aria-labelledby", heading.id);
    const toolbar = make("div", "", "grill-diagram-tools");
    const pathControls = make("div", "", "grill-path-controls");
    pathControls.setAttribute("role", "group");
    pathControls.setAttribute("aria-label", "Paths to show for " + (question.chartTitle ?? question.title));
    const visible = visiblePaths.get(question.id);
    const checkboxes = new Map();
    for (const option of question.options) {
      const label = make("label", "", "cursor-interaction");
      const input = make("input");
      input.type = "checkbox";
      input.addEventListener("change", () => {
        if (input.checked) visible.add(option.id);
        else visible.delete(option.id);
        renderDiagram(question);
      });
      checkboxes.set(option.id, input);
      label.append(input, make("span", option.name));
      pathControls.append(label);
    }

    const editor = make("div", "", "grill-editor");
    editor.id = "__ROOT__-editor-" + question.id;
    editor.hidden = true;
    const edit = editorButton("Edit flowchart", () => {
      editor.hidden = !editor.hidden;
      edit.textContent = editor.hidden ? "Edit flowchart" : "Done editing";
      edit.setAttribute("aria-expanded", String(!editor.hidden));
      if (!editor.hidden) {
        renderEditor(question);
        target.focus();
      }
    });
    edit.setAttribute("aria-controls", editor.id);
    edit.setAttribute("aria-expanded", "false");
    const targetLabel = make("label", "Part of flowchart to edit", "grill-editor-target");
    const target = make("select");
    for (const section of diagramSections.get(question)) {
      const option = make("option", section.label);
      option.value = section.id;
      target.append(option);
    }
    target.value = "lead-in";
    target.addEventListener("change", () => {
      const selected = question.options.find(option => target.value === "path/" + option.id);
      if (selected) visible.add(selected.id);
      renderDiagram(question);
      renderEditor(question);
    });
    targetLabel.append(target);
    const editorSteps = make("div", "", "grill-editor-steps");
    const actions = make("div", "", "grill-actions");
    const sectionSelected = () => diagramSections.get(question).find(item => item.id === target.value);
    const add = editorButton("Add step", () => {
      const section = sectionSelected();
      const steps = stepsFor(question, section.id);
      editSteps(question, section, [...steps, ["action", ""]]);
      renderEditor(question, steps.length);
    });
    const restore = editorButton("Restore original steps", () => {
      const section = sectionSelected();
      editSteps(question, section, section.steps);
      renderEditor(question, 0);
    });
    actions.append(add, restore);
    editor.append(targetLabel, editorSteps, actions);

    const figure = make("figure");
    figure.setAttribute("aria-label", "Workflow branches for " + (question.chartTitle ?? question.title));
    const notice = make("p", "", "grill-chart-note");
    notice.setAttribute("role", "status");
    toolbar.append(pathControls, edit);
    const newCase = make("details", "", "grill-case-editor");
    newCase.open = !!caseRequests.get(question.id);
    newCase.append(make("summary", "Replace the comparison case", "cursor-interaction"),
      textField("Describe the new case", caseRequests.get(question.id) ?? "", value => caseRequests.set(question.id, value)),
      make("p", "Save the round, then ask the agent to update cases. The current chart stays visible.", "grill-muted"));
    chart.append(heading, toolbar, notice, figure, newCase, editor);
    panels.set(question.id, {figure, notice, checkboxes, target, editorSteps, add, restore});
    renderDiagram(question);
    return chart;
  }

  function mountBriefing() {
    const content = get("briefing");
    content.replaceChildren(...briefing.summary.map(paragraph => make("p", paragraph)));
    appendSources(content, briefing.sources);

    if (briefing.deferred?.length) {
      const deferred = make("details", "", "grill-sources");
      deferred.append(make("summary", "Deferred questions (" + briefing.deferred.length + ")", "cursor-interaction"));
      for (const question of briefing.deferred) {
        const item = make("p");
        const control = editorButton("Reopen", () => {
          if (reopened.has(question.id)) reopened.delete(question.id);
          else reopened.add(question.id);
          update();
          draftChanged();
        });
        function update() {
          const queued = reopened.has(question.id);
          control.textContent = queued ? "Cancel reopen request" : "Reopen";
          control.setAttribute("aria-pressed", String(queued));
          control.setAttribute("aria-label", control.textContent + " " + question.title);
          status.textContent = queued ? "Queued to review for the next round" : "";
        }
        const status = make("span", "", "grill-muted");
        status.setAttribute("role", "status");
        update();
        item.append(make("strong", question.title));
        if (question.note) item.append(make("span", " · " + question.note));
        if (question.trigger) item.append(make("span", " · Return when " + question.trigger));
        item.append(make("br"), control, make("span", " "), status);
        deferred.append(item);
      }
      content.append(deferred);
    }

    if (briefing.covered?.length) {
      const covered = make("details", "", "grill-sources");
      covered.append(make("summary", "Questions covered by later decisions", "cursor-interaction"));
      for (const item of briefing.covered) {
        covered.append(make("p", item.title), make("p", item.decision + " " + item.why));
        appendSources(covered, item.sources);
      }
      content.append(covered);
    }

    if (briefing.pending?.length) {
      const links = make("ul", "", "grill-sources");
      content.append(make("p", "Pending comparisons"), links);
      for (const item of briefing.pending) {
        const comparison = make("details", "", "grill-pending");
        comparison.id = "__ROOT__-pending-" + item.id;
        const link = make("a", item.title);
        link.href = "#" + comparison.id;
        link.addEventListener("click", event => {
          event.preventDefault();
          comparison.open = true;
          comparison.scrollIntoView({block: "nearest"});
          comparison.querySelector("summary").focus({preventScroll: true});
        });
        const entry = make("li");
        entry.append(link);
        links.append(entry);
        const figure = make("figure");
        figure.setAttribute("aria-label", "Previous comparison for " + item.title);
        showPaths(figure, item.chart, item.chart.options);
        comparison.open = !!clarifications.get(item.id);
        comparison.append(make("summary", item.title, "cursor-interaction"),
          make("p", "Requested case · " + item.replacement),
          make("p", item.clarification), figure,
          textField("Clarify the case", clarifications.get(item.id) ?? "", value => clarifications.set(item.id, value)));
        content.append(comparison);
      }
    }
  }

  function refreshProgress() {
    const current = snapshot();
    const { answers } = current;
    const ready = answers.filter(({disposition}) => disposition === "answered" || disposition === "deferred").length;
    const incomplete = answers.some(({disposition}) => disposition === "incomplete");
    const unnamed = diagramEdits.some(edit => edit.steps.some(([, text]) => !text.trim()));
    const serialized = JSON.stringify(current);
    const changed = serialized !== JSON.stringify(saved);
    const tooLarge = new TextEncoder().encode(serialized).length > 15500;
    const hasActivity = current.reopened || current.caseRequests || current.clarifications;
    submit.disabled = saving || reviewing || !(ready || diagramEdits.length || hasActivity || saved) ||
      incomplete || unnamed || tooLarge || !changed;
    review.disabled = saving || reviewing || !saved || changed;
    caseReview.disabled = review.disabled;
    get("status").textContent = unnamed ? "Name the new steps before saving." :
      tooLarge ? "Shorten chart labels or notes to save this round." :
      changed && (saved || diagramEdits.length || hasActivity) ? "Unsaved changes" :
      ready + " of " + questions.length + (saved ? " responses saved" : " responses ready");
  }

  function questionField(question) {
    const field = make("fieldset");
    const context = make("div", "", "grill-question-context");
    context.id = "__ROOT__-context-" + question.id;
    for (const paragraph of question.context) context.append(make("p", paragraph));
    appendSources(context, question.sources);
    field.setAttribute("aria-describedby", context.id);
    field.append(make("legend", question.title), context);
    const details = make("details", "", "grill-other");
    details.append(make("summary", "Add a note or defer", "cursor-interaction"));
    const entry = draft[question.id];
    details.open = entry.choice === "defer" || (!!entry.note && entry.choice !== "custom");
    const note = make("textarea");
    note.rows = 2;
    note.maxLength = noteLimit;
    note.value = entry.note;
    note.id = "__ROOT__-note-" + question.id;
    const noteLabel = make("label");
    noteLabel.htmlFor = note.id;
    const noteField = make("div", "", "grill-custom-note");
    noteField.append(noteLabel, note);
    const trigger = textField("Return trigger (optional)", entry.trigger, value => { entry.trigger = value; });
    details.append(trigger);
    function placeNote() {
      const custom = entry.choice === "custom";
      trigger.hidden = entry.choice !== "defer";
      noteLabel.textContent = custom ? "Your answer" : "Notes (optional)";
      if (custom) field.insertBefore(noteField, details);
      else details.append(noteField);
    }
    const options = [...question.options, {id: "custom", label: "Answer in your own words"}, {id: "defer", label: "Defer this question"}];
    for (const option of options) {
      const label = make("label", "", "grill-option cursor-interaction");
      const radio = make("input");
      radio.type = "radio";
      radio.name = question.id;
      radio.value = option.id;
      radio.checked = option.id === entry.choice;
      const description = make("span", option.label);
      if (option === question.options[0]) description.append(make("span", "Recommended · " + option.reason, "grill-recommend"));
      label.append(radio, description);
      radio.addEventListener("change", () => {
        draft[question.id].choice = option.id;
        if (option.steps) visiblePaths.get(question.id).add(option.id);
        placeNote();
        renderDiagram(question);
        draftChanged();
        if (option.id === "custom") note.focus();
      });
      (option.id === "defer" ? details : field).append(label);
    }
    note.addEventListener("input", () => {
      draft[question.id].note = note.value;
      draftChanged();
    });
    field.append(details);
    placeNote();
    field.append(questionDiagram(question));
    return field;
  }

  function showQuestion(index) {
    currentQuestion = index;
    Array.from(get("questions").children).forEach((page, at) => { page.hidden = at !== index; });
    get("question-position").textContent = questions.length ? "Question " + (index + 1) + " of " + questions.length : "";
    for (const bar of pagerBars) bar.hidden = questions.length < 2;
    for (const button of pagerButtons) {
      const next = index + Number(button.dataset.questionStep);
      button.disabled = next < 0 || next >= questions.length;
    }
  }

  function mountQuestions() {
    get("questions").replaceChildren(...questions.map(questionField));
    showQuestion(currentQuestion);
  }

  function snapshot(entries = draft, edits = diagramEdits, activity = {reopened, caseRequests, clarifications}) {
    const answers = questions.map(question => {
      const {choice, note: rawNote, trigger} = entries[question.id];
      const note = rawNote.trim().slice(0, noteLimit);
      const option = question.options.find(candidate => candidate.id === choice);
      const answer = option?.label ?? (choice === "custom" ? note || null : null);
      const disposition = answer ? "answered" : choice === "defer" ? "deferred"
        : choice === "custom" ? "incomplete" : "open";
      return {id: question.id, question: question.title, choice, disposition, answer,
        note: choice === "custom" ? "" : note,
        ...(choice === "defer" && trigger.trim() ? {trigger: trigger.trim()} : {})};
    });
    const result = {format, interview, round, revision, answers};
    if (edits.length) result.diagramEdits = edits;
    if (activity.reopened.size) result.reopened = [...activity.reopened].sort();
    for (const field of ["caseRequests", "clarifications"]) {
      const entries = [...activity[field]].filter(([, value]) => value.trim())
        .map(([id, value]) => ({id, text: value.trim()})).sort((left, right) => left.id.localeCompare(right.id));
      if (entries.length) result[field] = entries;
    }
    return result;
  }

  function renderSaved() {
    if (!saved) return;
    const rows = saved.answers.flatMap(({question, answer, disposition, note, trigger}) => [
      make("dt", question),
      make("dd", [answer ?? (disposition === "deferred" ? "Deferred" : "Open"), note,
        trigger && "Return when " + trigger].filter(Boolean).join("\n"))
    ]);
    get("records").replaceChildren(...rows);
    const count = saved.diagramEdits?.length ?? 0;
    get("saved-diagrams").hidden = !count;
    get("saved-diagrams").textContent = count + (count === 1 ? " flowchart section edited" : " flowchart sections edited");
    caseReview.hidden = !(saved.caseRequests?.length || saved.clarifications?.length);
    get("saved").hidden = false;
  }

  function restore(state) {
    if (saving || !state || state.format !== format || state.interview !== interview ||
        state.round !== round || state.revision !== revision || !Array.isArray(state.answers)) return;
    const entries = {};
    for (const question of questions) {
      const record = state.answers.find(answer => answer?.id === question.id);
      if (!record || !["", "custom", "defer", ...question.options.map(option => option.id)].includes(record.choice)) return;
      const note = record.choice === "custom" ? record.answer : record.note;
      if (typeof note !== "string") return;
      entries[question.id] = {choice: record.choice, note: note.slice(0, noteLimit),
        trigger: typeof record.trigger === "string" ? record.trigger.slice(0, noteLimit) : ""};
    }
    const restoredEdits = [];
    for (const edit of Array.isArray(state.diagramEdits) ? state.diagramEdits : []) {
      const question = questions.find(item => item.id === edit?.questionId);
      const section = diagramSections.get(question)?.find(item => item.id === edit.sectionId);
      if (!section || !Array.isArray(edit.steps) || !edit.steps.every(step =>
        Array.isArray(step) && Object.hasOwn(nodeKinds, step[0]) && typeof step[1] === "string" && step[1].trim()
      )) continue;
      restoredEdits.push({questionId: edit.questionId, sectionId: section.id, section: section.label,
        steps: edit.steps.map(([kind, text]) => [kind, text.slice(0, stepLimit)])});
    }
    const validReopens = new Set((briefing.deferred ?? []).map(item => item.id));
    const readTexts = (field, list) => new Map((Array.isArray(state[field]) ? state[field] : [])
      .filter(item => list.some(source => source.id === item?.id) && typeof item.text === "string")
      .map(item => [item.id, item.text.slice(0, noteLimit)]));
    const activity = {
      reopened: new Set((Array.isArray(state.reopened) ? state.reopened : []).filter(id => validReopens.has(id))),
      caseRequests: readTexts("caseRequests", questions),
      clarifications: readTexts("clarifications", briefing.pending ?? [])
    };
    const next = snapshot(entries, restoredEdits, activity);
    if (JSON.stringify(next) === JSON.stringify(saved)) return;
    const canRestoreDraft = saved ? JSON.stringify(snapshot()) === JSON.stringify(saved)
      : JSON.stringify(snapshot()) === emptySnapshot;
    saved = next;
    if (canRestoreDraft) {
      Object.assign(draft, entries);
      diagramEdits = restoredEdits;
      for (const [target, values] of [[reopened, activity.reopened], [caseRequests, activity.caseRequests],
        [clarifications, activity.clarifications]]) {
        target.clear();
        for (const value of values) {
          if (target instanceof Set) target.add(value);
          else target.set(...value);
        }
      }
      mountBriefing();
      mountQuestions();
    } else {
      for (const question of questions) renderDiagram(question);
    }
    renderSaved();
    refreshProgress();
  }

  form.addEventListener("submit", async event => {
    event.preventDefault();
    if (submit.disabled) return;
    const decisionRound = snapshot();
    saving = true;
    get("save-status").textContent = "Saving round…";
    get("review-status").textContent = "";
    refreshProgress();
    try {
      const location = await bridge.save(decisionRound);
      saved = decisionRound;
      renderSaved();
      for (const question of questions) renderDiagram(question);
      get("save-status").textContent = location === "memory"
        ? "Round saved for this view. Download it to keep a copy." : "Round saved to this canvas.";
    } catch {
      get("save-status").textContent = "Saving failed. Try Save round again.";
    } finally {
      saving = false;
      refreshProgress();
    }
  });

  async function sendSaved(action) {
    const updateCases = action === "update-cases";
    if (review.disabled || (updateCases && caseReview.hidden)) return;
    reviewing = true;
    refreshProgress();
    try {
      const title = updateCases ? "Update saved comparisons" : "Review saved Round " + round;
      const prompt = updateCases ? "Review my case requests and clarifications in this round."
        : "Review my saved Grill with Chart round and follow the interview workflow.";
      await bridge.submit({action, ...saved}, title, prompt);
      if (!bridge.canMessage()) get("review-status").textContent = "Share the downloaded JSON with the agent.";
    } catch {
      get("review-status").textContent = "The review request couldn’t be sent. Try again.";
    } finally {
      reviewing = false;
      refreshProgress();
    }
  }

  function updateReviewLabels() {
    const connected = bridge.canMessage();
    review.textContent = connected ? "Ask agent to review" : "Download saved round";
    caseReview.textContent = connected ? "Ask agent to update cases" : "Download case update";
  }

  review.addEventListener("click", () => sendSaved("review-round"));
  caseReview.addEventListener("click", () => sendSaved("update-cases"));

  for (const button of pagerButtons) {
    button.addEventListener("click", () => {
      if (button.disabled) return;
      showQuestion(currentQuestion + Number(button.dataset.questionStep));
      const topButton = pagerButtons.slice(0, 2).find(item => !item.disabled &&
        item.dataset.questionStep === button.dataset.questionStep) ??
        pagerButtons.slice(0, 2).find(item => !item.disabled);
      const fromBottom = !pagerBars[0].contains(button);
      if (fromBottom) pagerBars[0].scrollIntoView({block: "start"});
      if (button.disabled || fromBottom) topButton?.focus({preventScroll: true});
    });
  }
  const emptySnapshot = JSON.stringify(snapshot());
  get("title").textContent = model.interview.title;
  get("round").textContent = "Round " + round;
  if (!questions.length) root.querySelector("#__ROOT__-questions").hidden = true;
  mountBriefing();
  mountQuestions();
  refreshProgress();
  updateReviewLabels();
  restore(bridge.read() ?? initial);
  window.addEventListener("openai:set_globals", event => {
    updateReviewLabels();
    restore(event.detail?.globals?.widgetState?.modelContent);
  });
})();
