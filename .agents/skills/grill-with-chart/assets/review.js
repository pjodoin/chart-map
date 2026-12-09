(() => {
  const {model, revision} = __ROUND_DATA__;
  const {interview, review} = model;
  const root = document.getElementById("__ROOT__");
  const get = name => root.querySelector("[data-" + name + "]");
  const notes = root.querySelector("textarea");
  const confirm = get("confirm");
  const changes = get("changes");
  const status = get("status");
  const format = "grill-with-chart.review.v1";
  const bridge = grillBridge(format + "/" + interview.id + "/" + revision);
  let sending = false;

  function make(tag, text, className) {
    const element = document.createElement(tag);
    if (text) element.textContent = text;
    if (className) element.className = className;
    return element;
  }

  function nodes(steps) {
    const list = make("ol", "", "grill-review-steps");
    for (const [kind, text] of steps) {
      const node = make("li", text, "grill-review-node");
      node.dataset.kind = kind;
      list.append(node);
    }
    return list;
  }

  function junction() {
    const arrow = make("p", "↓", "grill-review-junction");
    arrow.setAttribute("aria-hidden", "true");
    return arrow;
  }

  function mainPath(steps) {
    const section = make("div", "", "grill-review-main");
    section.append(nodes(steps));
    return section;
  }

  function refresh() {
    const hasChanges = !!notes.value.trim();
    confirm.disabled = sending || hasChanges;
    changes.disabled = sending || !hasChanges;
    confirm.textContent = bridge.canMessage() ? "Confirm design" : "Download confirmation";
    changes.textContent = bridge.canMessage() ? "Send requested changes" : "Download requested changes";
  }

  async function send(action, title, instructions) {
    const payload = {format, action, interview: interview.id, revision};
    if (action === "request-changes") payload.changes = notes.value.trim();
    sending = true;
    status.textContent = "";
    refresh();
    try {
      await bridge.submit(payload, title, instructions);
      if (!bridge.canMessage()) status.textContent = "Share the downloaded JSON with the agent.";
    } catch {
      status.textContent = "The message couldn’t be sent. Try again.";
    } finally {
      sending = false;
      refresh();
    }
  }

  get("title").textContent = interview.title;
  get("confirmed").hidden = !review.confirmed;
  get("actions").hidden = !!review.confirmed;
  const paths = make("div", "", "grill-review-paths");
  for (const path of review.flow.paths) {
    const branch = make("div", "", "grill-review-path");
    branch.append(make("h4", path.title), nodes(path.steps));
    paths.append(branch);
  }
  const diagram = get("flow");
  diagram.className = "grill-review-flow";
  diagram.append(mainPath(review.flow.before), junction(), paths);
  if (review.flow.after?.length) diagram.append(junction(), mainPath(review.flow.after));
  for (const decision of review.summary) get("summary").append(make("dt", decision.title), make("dd", decision.detail));
  for (const item of review.open ?? []) get("open").append(make("li", item));
  get("open-section").hidden = !(review.open?.length);
  for (const source of review.sources ?? []) {
    const item = make("li");
    if (source.href) {
      const link = make("a", source.label);
      link.href = source.href;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      item.append(link);
    } else item.textContent = source.label;
    get("sources").append(item);
  }
  get("sources").hidden = !(review.sources?.length);
  notes.addEventListener("input", refresh);
  confirm.addEventListener("click", () => {
    if (!confirm.disabled && !review.confirmed) {
      return send("confirm-design", "Confirm the design", "I confirm the design in this review canvas.");
    }
  });
  changes.addEventListener("click", () => {
    if (!changes.disabled && !review.confirmed) {
      return send("request-changes", "Request design changes", "Review my requested changes before asking for confirmation.");
    }
  });
  refresh();
  window.addEventListener("openai:set_globals", refresh);
})();
