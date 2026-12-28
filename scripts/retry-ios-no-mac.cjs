'use strict';
// Retries an iPhone build only when GitHub never found a Mac for it. A real build or test failure is left alone.
const { execFileSync } = require('node:child_process');
const MAX_RETRIES = 2, NO_MAC = /was not acquired by Runner/i;

// jobs: [{ name, conclusion, steps, messages }] from the latest attempt; branchHead: the branch's newest commit, or null if it is gone.
function decide({ repo, run, jobs, branchHead }) {
  const no = reason => ({ retry: false, reason });
  if (run.status !== 'completed' || run.conclusion !== 'failure') return no('the build did not fail');
  if (!run.head_repository || run.head_repository.full_name !== repo) return no('the build is from another repository');
  if (run.run_attempt > MAX_RETRIES) return no(`already retried ${MAX_RETRIES} times`);
  if (branchHead !== run.head_sha) return no('a newer commit replaced this one');
  const bad = jobs.filter(j => !['success', 'skipped', 'neutral'].includes(j.conclusion));
  if (!bad.length) return no('no failed job was found');
  const real = bad.find(j => j.steps > 0 || !j.messages.some(m => NO_MAC.test(m)));
  return real ? no(`"${real.name}" stopped for another reason`) : { retry: true, reason: 'GitHub never found a Mac for it' };
}

function api(...args) { return execFileSync('gh', ['api', ...args], { encoding: 'utf8', maxBuffer: 1 << 26 }); }
function main() {
  const repo = process.env.GITHUB_REPOSITORY, id = process.env.RUN_ID;
  if (!/^[\w.-]+\/[\w.-]+$/.test(repo || '') || !/^\d+$/.test(id || '')) throw new Error('GITHUB_REPOSITORY and a numeric RUN_ID are required');
  const base = `repos/${repo}`, run = JSON.parse(api(`${base}/actions/runs/${id}`));
  let branchHead = null;
  try { branchHead = JSON.parse(api(`${base}/git/ref/heads/${run.head_branch.split('/').map(encodeURIComponent).join('/')}`)).object.sha; }
  catch (e) { if (!/404/.test(String(e.stderr || e.message))) throw e; }
  const jobs = JSON.parse(api(`${base}/actions/runs/${id}/jobs?per_page=100`)).jobs.map(j => ({
    name: j.name, conclusion: j.conclusion, steps: j.steps.length,
    messages: j.conclusion === 'success' ? [] : JSON.parse(api(`${base}/check-runs/${j.id}/annotations`)).map(a => a.message || '')
  }));
  const { retry, reason } = decide({ repo, run, jobs, branchHead });
  if (retry && process.env.DRY_RUN !== '1') api('-X', 'POST', `${base}/actions/runs/${id}/rerun-failed-jobs`);
  console.log(`${retry ? 'RETRY' : 'NO RETRY'}: run ${id}, attempt ${run.run_attempt}: ${reason}.`);
}

module.exports = { decide, MAX_RETRIES };
if (require.main === module) main();
