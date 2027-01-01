'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const config = require('./config.json');
const workflow = fs.readFileSync('.github/workflows/maintenance.yml', 'utf8').replaceAll('\r\n', '\n');

test('only monitored completions, daily recovery and operator dispatch trigger maintenance', () => {
  const triggers = workflow.split('\non:\n')[1].split('\npermissions:')[0];
  assert.deepEqual([...triggers.matchAll(/^  (\w+):/gm)].map(m => m[1]),
    ['workflow_run', 'schedule', 'workflow_dispatch']);
  const names = JSON.parse(triggers.match(/^    workflows: (\[.*\])$/m)[1]);
  assert.deepEqual(names, [...config.workflowNames, ...config.monitoredWorkflows]);
  assert.match(triggers, /^    types: \[completed\]$/m);
  assert.match(triggers, /schedule:\n    - cron: "41 3 \* \* \*"/);
  assert.match(triggers, /workflow_dispatch:\n    inputs:\n      priority_pr:/);
  assert.doesNotMatch(workflow, /pull_request_target|github\.event\.pull_request/);
});

// Keep this truth table tied to the job condition without evaluating YAML as code.
function allowed(github) {
  return github.ref == 'refs/heads/main' &&
    (github.event_name == 'schedule' || github.event_name == 'workflow_dispatch' ||
    (github.event_name == 'workflow_run' && github.event.workflow_run.head_repository.full_name == github.repository));
}
test('maintenance job matches the reviewed event condition', () => {
  const condition = workflow.match(/^  maintain:\n    if: >-\n((?:      .+\n)+)/m)[1];
  const model = allowed.toString().match(/return ([^;]+);/)[1];
  assert.equal(condition.trim().replace(/\s+/g, ' '), model.replace(/\s+/g, ' '));
});
const event = (event_name, repository = 'owner/project', ref = 'refs/heads/main') => ({
  event_name, ref, repository: 'owner/project',
  event: {workflow_run: {head_repository: {full_name: repository}}},
});
for (const name of ['workflow_run', 'schedule', 'workflow_dispatch']) {
  test(`${name} retained on main only`, () => {
    assert.equal(allowed(event(name)), true);
    assert.equal(allowed(event(name, undefined, 'refs/heads/feature')), false);
  });
}
test('fork runs, missing source repositories and PR payloads cannot start the privileged job', () => {
  assert.equal(allowed(event('workflow_run', 'fork/project')), false);
  assert.equal(allowed(event('workflow_run', '')), false);
  assert.equal(allowed(event('pull_request_target')), false);
  assert.equal(allowed(event('pull_request')), false);
});
test('the only checkout is trusted main and guardrails run before creating a repository-scoped token', () => {
  assert.equal(workflow.match(/uses: actions\/checkout@/g).length, 1);
  assert.match(workflow, /actions\/checkout@[a-f0-9]{40}.*\n        with:\n          ref: main\n          persist-credentials: false/);
  assert.doesNotMatch(workflow, /download-artifact|head_sha|head_ref|git checkout/);
  const checks = workflow.indexOf('run: node --test .github/automation/maintenance-*.check.cjs');
  const token = workflow.indexOf('uses: actions/create-github-app-token@');
  assert.ok(checks > 0 && token > checks);
  assert.match(workflow, /repositories: \$\{\{ github\.event\.repository\.name \}\}/);
  assert.deepEqual(workflow.match(/secrets\.\w+/g), ['secrets.MAINTENANCE_APP_PRIVATE_KEY']);
});
