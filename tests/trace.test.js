"use strict";

const { test } = require("node:test");
const assert = require("node:assert/strict");
const { traceWorkflow, flowLayers } = require("../.agents/skills/chart-map/assets/trace.js");
const { workflows } = require("../.agents/skills/chart-map/references/example.json");
const delivery = workflows.delivery;

test("precedence pauses until chosen and the same case exposes different outcomes", () => {
  const input = {urgent:true, inQuietHours:true};
  assert.deepEqual(traceWorkflow(delivery,input,{}).path,["receive","precedence"]);
  assert.equal(traceWorkflow(delivery,input,{}).status,"pending");
  assert.equal(traceWorkflow(delivery,input,{precedence:"quiet-first"}).id,"defer");
  assert.equal(traceWorkflow(delivery,input,{precedence:"urgent-first"}).id,"send-urgent");
});

test("unsupplied case inputs pause while explicit false follows the No branch", () => {
  const selection = {precedence:"quiet-first"};
  assert.equal(traceWorkflow(delivery,{},selection).status,"missing-input");
  const result = traceWorkflow(delivery,{urgent:false,inQuietHours:false},selection);
  assert.equal(result.id,"send-normal");
  assert.equal(result.followed.get("urgency-second"),"no");
});

test("a choice opens its own gate and leaves a later decision pending", () => {
  const workflow = {
    entry:"first",
    nodes:{
      first:{kind:"pending",options:{change:{next:"second"}}},
      second:{kind:"pending",options:{agree:{next:"outcome"}}},
      outcome:{kind:"outcome"}
    }
  };
  const result = traceWorkflow(workflow,{}, {first:"change"});
  assert.equal(result.status,"pending");
  assert.equal(result.id,"second");
  assert.equal(traceWorkflow(workflow,{}, {first:"change",second:"agree"}).status,"outcome");
});

test("a looping path terminates its trace and its layout", () => {
  const workflow = {entry:"entry",nodes:{entry:{kind:"step",next:"entry"}}};
  assert.equal(traceWorkflow(workflow,{},{}).status,"cycle");
  assert.deepEqual(flowLayers(workflow),[["entry"]]);
});
