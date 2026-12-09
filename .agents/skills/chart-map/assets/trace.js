"use strict";

function transitions(node) {
  switch (node.kind) {
    case "step": return [{key:"next", label:"Next", target:node.next}];
    case "condition": return [
      {key:"yes", label:"Yes", target:node.yes},
      {key:"no", label:"No", target:node.no}
    ];
    case "pending": return Object.entries(node.options).map(([key, option]) => ({
      key, label:option.title, target:option.next
    }));
    default: return [];
  }
}

function traceWorkflow(workflow, facts, choices) {
  const path = [];
  const seen = new Set();
  const followed = new Map();
  let id = workflow.entry;
  while (!seen.has(id)) {
    seen.add(id);
    const node = workflow.nodes[id];
    path.push(id);
    if (node.kind === "outcome") return {path, followed, status:"outcome", id};
    if (node.kind === "condition") {
      const value = facts[node.fact];
      if (typeof value !== "boolean") return {path, followed, status:"missing-input", id};
      const branch = value ? "yes" : "no";
      followed.set(id,branch);
      id = node[branch];
    } else if (node.kind === "pending") {
      const choice = choices[id];
      if (!Object.hasOwn(choices,id) || !Object.hasOwn(node.options,choice)) return {path, followed, status:"pending", id};
      followed.set(id,choice);
      id = node.options[choice].next;
    } else {
      followed.set(id,"next");
      id = node.next;
    }
  }
  return {path, followed, status:"cycle", id};
}

function flowLayers(workflow) {
  const layers = [[workflow.entry]];
  const seen = new Set(layers[0]);
  for (let depth = 0; depth < layers.length; depth++) {
    const next = [];
    for (const id of layers[depth]) {
      for (const {target} of transitions(workflow.nodes[id])) {
        if (seen.has(target)) continue;
        seen.add(target);
        next.push(target);
      }
    }
    if (next.length) layers.push(next);
  }
  return layers;
}

if (typeof module !== "undefined") {
  module.exports = {transitions, traceWorkflow, flowLayers};
}
