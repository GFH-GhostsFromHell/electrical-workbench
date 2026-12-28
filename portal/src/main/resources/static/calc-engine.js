/*
 * Calculation engine: runs several calculators as one job.
 *
 * A module is one existing calculation with typed inputs, outputs, units, a source and a verification status.
 * A job is plain data: its own inputs, and steps that say which value goes into which module.
 * The one-line drawing, workflows and an assistant can all use this. None of them has to know how a module works.
 *
 *  - No page code, no network, no storage, and no electrical formula or table. Modules call the calculators' own code.
 *  - A blank input is never zero. A step with a blank required input reports what it needs, and the steps after it wait.
 *  - A value used without being entered is listed as an assumption.
 *  - Values only join when their units match. That is checked when a job is defined.
 *  - Nothing here is a Code approval. See docs/CALCULATION_ENGINE.md.
 */
(function (root) {
'use strict';
const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
const blank = v => v === null || v === undefined || v === '' || (Array.isArray(v) && !v.length);
const LEVELS = ['bad', 'warn', 'info'], ID = /^[a-z][a-z0-9-]*$/;
const modules = new Map();

function define(m) {
  const fail = why => { throw Error('Module ' + (m && m.id) + ': ' + why); };
  if (!m || !ID.test(m.id || '')) fail('needs an id.');
  if (modules.has(m.id)) fail('is already defined.');
  for (const k of ['name', 'version', 'source', 'reference', 'status']) if (typeof m[k] !== 'string' || !m[k]) fail('needs ' + k + '.');
  if (typeof m.verified !== 'boolean') fail('must say whether it is verified.');
  if (typeof m.run !== 'function') fail('needs run().');
  for (const [k, d] of Object.entries(m.inputs)) { if (!d.label || typeof d.unit !== 'string' || !['number', 'choice', 'flag', 'list', 'text'].includes(d.type)) fail('input ' + k + ' needs a label, unit and type.'); if (has(d, 'assume') && !d.why) fail('input ' + k + ' must say why it is assumed.'); if (d.neededWhen && !(Object.keys(m.inputs).indexOf(d.neededWhen.input) < Object.keys(m.inputs).indexOf(k) && has(m.inputs, d.neededWhen.input))) fail('input ' + k + ' depends on an input that does not come before it.'); }
  for (const [k, d] of Object.entries(m.outputs)) if (!d.label || typeof d.unit !== 'string') fail('output ' + k + ' needs a label and unit.');
  modules.set(m.id, Object.freeze(m)); return m;
}
const get = id => modules.get(id) || (() => { throw Error('There is no calculation module called ' + id + '.'); })();
/** Everything about the modules except their code. Safe to show, or to hand to an assistant that picks modules. */
const describe = () => [...modules.values()].map(({ run, ...m }) => JSON.parse(JSON.stringify(m)));

function readNumber(v, d) {
  if (typeof v !== 'number' || !Number.isFinite(v)) throw Error('Enter ' + d.label.toLowerCase() + ' as one number.');
  const low = d.min ?? 0, over = d.above === true;
  if (v < low || (over && v <= low)) throw Error(d.label + ' must be ' + (over ? 'more than ' : 'at least ') + low + (d.unit ? ' ' + d.unit : '') + '.');
  if (d.max !== undefined && v > d.max) throw Error(d.label + ' must be ' + d.max + (d.unit ? ' ' + d.unit : '') + ' or less.');
  return v;
}
/** One entry, checked. Throws with words a person can act on. */
function read(v, d) {
  if (d.type === 'number') return readNumber(v, d);
  if (d.type === 'list') { if (!Array.isArray(v) || v.length > (d.most || 24)) throw Error('Enter ' + d.label.toLowerCase() + ' as a list of up to ' + (d.most || 24) + '.'); return v.map(x => readNumber(x, d)); }
  if (d.type === 'flag') { if (typeof v !== 'boolean') throw Error('Answer yes or no: ' + d.label + '.'); return v; }
  if (d.type === 'choice') { if (!d.values.includes(v)) throw Error('Choose ' + d.label.toLowerCase() + '.'); return v; }
  if (typeof v !== 'string') throw Error('Enter ' + d.label.toLowerCase() + '.'); return v;
}

/** '@name' is a job input, 'step.output' another step's answer, and { value } a fixed value. */
function source(ref) {
  if (ref && typeof ref === 'object' && has(ref, 'value')) return { fixed: ref.value };
  if (typeof ref !== 'string') throw Error('A step input must name where its value comes from.');
  if (ref[0] === '@') return { input: ref.slice(1) };
  const at = ref.indexOf('.'); if (at < 1) throw Error('"' + ref + '" is not a value in this job.'); return { step: ref.slice(0, at), output: ref.slice(at + 1) };
}

/** Checks a job and works out its order. A job with a loop, a missing module or mismatched units never runs. */
function plan(job) {
  const by = new Map(), fail = why => { throw Error('Job ' + job.id + ': ' + why); };
  for (const s of job.steps) { if (by.has(s.id)) fail('has two steps called ' + s.id + '.'); by.set(s.id, s); }
  const needs = new Map();
  for (const s of job.steps) {
    const m = get(s.module), from = new Set();
    for (const k of Object.keys(s.in)) if (!has(m.inputs, k)) fail(s.id + ' has no input called ' + k + '.');
    for (const [k, d] of Object.entries(m.inputs)) {
      if (!has(s.in, k)) { if (!d.optional && !has(d, 'assume')) fail(s.id + ' does not say where ' + k + ' comes from.'); continue; }
      const q = source(s.in[k]); if (has(q, 'fixed')) { read(q.fixed, d); continue; }
      let given;
      if (q.step !== undefined) { const up = by.get(q.step); if (!up) fail(s.id + ' uses ' + q.step + ', which is not a step.'); const outs = get(up.module).outputs; if (!has(outs, q.output)) fail(q.step + ' has no answer called ' + q.output + '.'); given = outs[q.output]; from.add(q.step); }
      else { if (!has(job.inputs, q.input)) fail(s.id + ' uses ' + q.input + ', which is not a job input.'); given = job.inputs[q.input]; }
      if (given.unit !== d.unit) fail(s.id + '.' + k + ' is in ' + (d.unit || 'no unit') + ' but ' + JSON.stringify(s.in[k]) + ' is in ' + (given.unit || 'no unit') + '.');
    }
    if (s.when && !has(job.inputs, s.when.input)) fail(s.id + ' depends on ' + s.when.input + ', which is not a job input.');
    needs.set(s.id, from);
  }
  const order = [], done = new Set();
  while (order.length < job.steps.length) { const next = job.steps.find(s => !done.has(s.id) && [...needs.get(s.id)].every(q => done.has(q))); if (!next) fail('goes around in a circle.'); done.add(next.id); order.push(next.id); }
  return { order, by };
}

/**
 * Runs a job. `values` are the job's inputs. `previous` is an earlier result of the same job: a step whose inputs did not change keeps its answer.
 * Step status: done, needs (blank inputs), waiting (an earlier step has no answer), error, or skipped (does not apply).
 */
function solve(job, values, previous) {
  const { order, by } = plan(job), steps = {}, entered = {}, bad = {}, missing = new Map(), assumed = [], ran = [], reused = [];
  for (const k of Object.keys(values || {})) if (!has(job.inputs, k)) throw Error(k + ' is not an input of this job.');
  for (const [k, d] of Object.entries(job.inputs)) {
    let v = values && has(values, k) ? values[k] : null;
    if (blank(v) && has(d, 'start')) v = d.start;
    if (blank(v)) { entered[k] = null; continue; }
    try { entered[k] = read(v, d); } catch (e) { bad[k] = e.message; entered[k] = null; }
  }
  const applies = ({ when: w }) => !w || (w.given ? entered[w.input] !== null || has(bad, w.input) : has(w, 'not') ? entered[w.input] !== w.not : entered[w.input] === w.is);
  for (const id of order) {
    const s = by.get(id), m = get(s.module), r = steps[id] = { id, name: s.name, module: m.id, moduleName: m.name, version: m.version, source: m.source, reference: m.reference, verified: m.verified, verification: m.status, inputs: {}, outputs: null, assumed: [], notes: [], missing: [], waiting: [] };
    if (!applies(s)) { r.status = 'skipped'; if (s.otherwise) r.notes.push({ level: 'info', text: s.otherwise }); continue; }
    const input = {};
    for (const [k, d] of Object.entries(m.inputs)) {
      let v = null; const q = has(s.in, k) ? source(s.in[k]) : {};
      if (has(q, 'fixed')) v = q.fixed;
      else if (q.step !== undefined) { const up = steps[q.step]; if (up.status === 'done') v = up.outputs[q.output]; else if (up.status !== 'skipped') { if (!r.waiting.includes(q.step)) r.waiting.push(q.step); continue; } }
      else if (q.input !== undefined) { if (has(bad, q.input)) { r.error = bad[q.input]; continue; } v = entered[q.input]; }
      if (blank(v)) {
        if (has(d, 'assume')) { v = d.assume; const a = { step: id, input: k, label: d.label, value: v, unit: d.unit, why: d.why }; r.assumed.push(a); }
        else {
          // neededWhen reads an input declared earlier in the same module.
          const must = !d.optional || (d.neededWhen && input[d.neededWhen.input] === d.neededWhen.is);
          if (must) r.missing.push({ input: q.input ?? null, label: q.input !== undefined ? job.inputs[q.input].label : d.label }); else input[k] = d.type === 'list' ? [] : null;
          continue;
        }
      }
      try { input[k] = read(v, d); } catch (e) { r.error = e.message; }
    }
    r.inputs = input;
    if (r.error) { r.status = 'error'; continue; }
    if (r.missing.length) { r.status = 'needs'; for (const q of r.missing) missing.set(q.input ?? id + q.label, q); continue; }
    if (r.waiting.length) { r.status = 'waiting'; continue; }
    const key = m.id + '@' + m.version + JSON.stringify(input), old = previous && previous.job === job.id && previous.steps[id]; r.key = key;
    if (old && old.status === 'done' && old.key === key) { r.outputs = old.outputs; r.notes = old.notes; r.status = 'done'; reused.push(id); assumed.push(...r.assumed); continue; }
    try {
      const got = m.run(input), out = {};
      for (const [k, d] of Object.entries(m.outputs)) { const v = got[k]; if (v === null || v === undefined) { if (!d.optional) throw Error(m.name + ' gave no ' + d.label.toLowerCase() + '.'); out[k] = null; } else if (typeof v === 'number' && !Number.isFinite(v)) throw Error(m.name + ' gave no usable ' + d.label.toLowerCase() + '.'); else out[k] = v; }
      r.outputs = out; r.notes = (got.notes || []).map(([level, text]) => { if (!LEVELS.includes(level)) throw Error('Unknown note level ' + level); return { level, text }; }); r.status = 'done'; ran.push(id); assumed.push(...r.assumed);
    } catch (e) { r.status = 'error'; r.error = e.message; ran.push(id); }
  }
  const list = order.map(id => steps[id]), live = list.filter(r => r.status !== 'skipped'), errors = [...new Set([...Object.values(bad), ...live.filter(r => r.error).map(r => r.error)])];
  const notes = list.flatMap(r => r.notes.map(n => ({ ...n, step: r.id }))).sort((a, b) => LEVELS.indexOf(a.level) - LEVELS.indexOf(b.level));
  // Invalid entered values may belong only to a skipped step. They still block
  // completion and export; the completion flag must agree with the job status.
  const complete = errors.length === 0 && live.every(r => r.status === 'done');
  return { job: job.id, version: job.version, order, steps, entered, missing: [...missing.values()], errors, notes, assumed, ran, reused, complete, status: errors.length ? 'error' : complete ? 'done' : 'needs', unverified: [...new Set(live.filter(r => !r.verified).map(r => r.module))], codeComplianceVerified: false };
}

const jobs = new Map();
function defineJob(job) { if (!ID.test(job.id || '') || jobs.has(job.id)) throw Error('A job needs its own id.'); plan(job); jobs.set(job.id, Object.freeze(job)); return job; }

const api = { define, describe, plan, solve, defineJob, module: get, job: id => jobs.get(id) || null };
if (typeof module === 'object' && module.exports) module.exports = api; else root.EWBCalcEngine = api;
})(typeof globalThis === 'object' ? globalThis : this);
