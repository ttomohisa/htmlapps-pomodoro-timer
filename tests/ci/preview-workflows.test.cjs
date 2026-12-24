'use strict';
// Run once in the read-only PR job. The standalone build has no npm dependencies.
const {test} = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const YAML = require('yaml');
const read = name => YAML.parse(readFileSync('.github/workflows/' + name + '.yml', 'utf8'));
const build = read('preview');
const publish = read('preview-deploy');
const closed = read('preview-closed');
const cleanup = read('preview-cleanup');

test('every published PR base can signal cleanup without a token or PR checkout', () => {
  const bases = build.on.pull_request.branches;
  assert.deepEqual(closed.on, {pull_request: {branches:bases, types:['closed']}});
  assert.deepEqual(closed.permissions, {});
  assert.doesNotMatch(JSON.stringify(closed.jobs), /secrets\.|checkout@|permissions/);
  assert.deepEqual(Object.keys(cleanup.on).sort(), ['workflow_dispatch', 'workflow_run']);
  assert.deepEqual(cleanup.on.workflow_run, {workflows:[closed.name], types:['completed']});
  assert.deepEqual(JSON.parse(cleanup.env.ALLOWED_BASE_BRANCHES), bases);
  for (const job of [publish.jobs.resolve, publish.jobs.deploy]) {
    const source = job.steps.find(s => s.id === 'source');
    assert.deepEqual(JSON.parse(source.env.ALLOWED_BASE_BRANCHES), bases);
  }
});

test('deploy and cleanup share a per-PR queue so pending deletion survives a late build', () => {
  for (const job of [publish.jobs.deploy, cleanup.jobs.cleanup]) {
    assert.deepEqual(job.concurrency, {
      group:'cloudflare-pr-preview-${{ needs.resolve.outputs.number }}', queue:'max'
    });
  }
});

test('only the cleanup step receives Cloudflare credentials and all control code comes from main', () => {
  assert.doesNotMatch(JSON.stringify(cleanup.permissions), /write/);
  for (const job of [...Object.values(cleanup.jobs), publish.jobs.verify]) {
    const checkout = job.steps.find(s => s.uses?.startsWith('actions/checkout@'));
    assert.equal(checkout.with.ref, '${{ github.workflow_sha }}');
    assert.equal(checkout.with['persist-credentials'], false);
    assert.doesNotMatch(JSON.stringify(job.permissions || {}), /write/);
  }
  assert.doesNotMatch(JSON.stringify(cleanup.jobs.resolve), /secrets\./);
  const privileged = cleanup.jobs.cleanup.steps.filter(s => JSON.stringify(s).includes('secrets.'));
  assert.equal(privileged.length, 1);
  assert.match(privileged[0].with.script, /await remove\(/);
});

test('public checks compare the deployed digest, run the browser suite and report to the PR head', () => {
  const {verify, report} = publish.jobs;
  assert.deepEqual(verify.permissions, {contents:'read'});
  assert.doesNotMatch(JSON.stringify(verify), /secrets\./);
  const step = verify.steps.find(s => s.run?.includes('node .github/scripts/preview-browser.cjs'));
  for (const key of ['PREVIEW_URL','PREVIEW_NAME','HTML_SHA256']) {
    assert.equal(step.env[key], '${{ needs.deploy.outputs.' + key.toLowerCase() + ' }}');
    assert.ok(publish.jobs.deploy.outputs[key.toLowerCase()]);
  }
  assert.ok(verify.steps.some(s => s.uses?.startsWith('actions/upload-artifact@') && s.if === 'failure()'));
  assert.ok(report.needs.includes('verify'));
  const check = report.steps.find(s => s.env?.VERIFY_RESULT);
  assert.equal(check.env.VERIFY_RESULT, '${{ needs.verify.result }}');
  assert.equal(check.env.HEAD_SHA, '${{ needs.resolve.outputs.sha }}');
});
