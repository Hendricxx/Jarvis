import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyHudEvent,
  buildApprovalPayload,
  createInitialHudState,
  filterSteps,
  parseIncomingMessage,
  resolveDefaultWsUrl,
  validateWsUrl,
} from './hudState';

test('parseIncomingMessage accepts shorthand FastAPI status and thought frames', () => {
  const msg = parseIncomingMessage(
    JSON.stringify({ status: 'listening', thought: 'Capturing voice command' }),
    1000,
  );
  assert.ok(msg);
  assert.equal(msg.type, 'status');
  if (msg.type === 'status') {
    assert.equal(msg.status, 'listening');
    assert.equal(msg.thought, 'Capturing voice command');
  }
});

test('parseIncomingMessage rejects malformed JSON and non-objects', () => {
  assert.equal(parseIncomingMessage('{bad json'), null);
  assert.equal(parseIncomingMessage('["array"]'), null);
  assert.equal(parseIncomingMessage('42'), null);
});

test('needs_approval=true shorthand queues step in Safety Gate', () => {
  const initial = createInitialHudState(1000);
  const parsed = parseIncomingMessage(
    JSON.stringify({
      id: 'step-rm-cache',
      plan_id: 'plan-99',
      tool: 'shell_exec',
      action: 'Delete temporary build cache',
      target: 'hands.py',
      needs_approval: true,
      risk_level: 'high',
      args: { path: '/tmp/build-cache' },
    }),
    1050,
  );

  assert.ok(parsed);
  assert.equal(parsed.type, 'approval_required');
  const next = applyHudEvent(initial, parsed, 1050);
  assert.equal(next.pendingApprovalQueue.length, 1);
  assert.equal(next.pendingApprovalQueue[0].id, 'step-rm-cache');
  assert.equal(next.pendingApprovalQueue[0].status, 'awaiting_approval');
  assert.equal(next.approvalMinimized, false);
});

test('applyHudEvent is idempotent on duplicate step and notification IDs', () => {
  const initial = createInitialHudState(1000);
  const planMsg = parseIncomingMessage(
    JSON.stringify({
      type: 'plan',
      plan: {
        id: 'plan-1',
        command: 'Run diagnostics',
        summary: '2 steps queued',
        steps: [
          {
            id: 's1',
            plan_id: 'plan-1',
            tool: 'sys_check',
            action: 'Inspect memory',
            target: 'brain.py',
            status: 'completed',
            needs_approval: false,
          },
          {
            id: 's2',
            plan_id: 'plan-1',
            tool: 'shell_exec',
            action: 'Restart worker',
            target: 'hands.py',
            needs_approval: true,
          },
        ],
      },
    }),
    2000,
  );

  assert.ok(planMsg);
  const once = applyHudEvent(initial, planMsg, 2000);
  const twice = applyHudEvent(once, planMsg, 2050);

  assert.equal(twice.steps.length, 2);
  assert.equal(twice.notifications.length, 1);
  assert.equal(twice.pendingApprovalQueue.length, 1);
});

test('buildApprovalPayload returns exact hands.py confirmation contract', () => {
  const payload = buildApprovalPayload(
    {
      id: 'step-42',
      plan_id: 'plan-7',
      tool: 'shell_exec',
      action: 'Patch config',
      target: 'hands.py',
      args: { file: 'config.yaml' },
      status: 'awaiting_approval',
      needs_approval: true,
      risk_level: 'high',
      updated_at: 1000,
    },
    true,
    5000,
  );

  assert.deepEqual(payload, {
    type: 'approval_response',
    plan_id: 'plan-7',
    step_id: 'step-42',
    approved: true,
    target: 'hands.py',
    decided_at: 5000,
  });
});

test('step_update clears item from approval queue once approved or rejected', () => {
  const initial = createInitialHudState(1000);
  const req = parseIncomingMessage(
    JSON.stringify({
      type: 'approval_required',
      step: {
        id: 'gate-1',
        plan_id: 'p1',
        tool: 'shell_exec',
        action: 'Write file',
        target: 'hands.py',
        needs_approval: true,
      },
    }),
    1000,
  );
  assert.ok(req);
  const gated = applyHudEvent(initial, req, 1000);
  assert.equal(gated.pendingApprovalQueue.length, 1);

  const rejected = parseIncomingMessage(
    JSON.stringify({
      type: 'step_update',
      step: {
        id: 'gate-1',
        plan_id: 'p1',
        tool: 'shell_exec',
        action: 'Write file',
        target: 'hands.py',
        status: 'rejected',
        needs_approval: true,
      },
    }),
    1200,
  );
  assert.ok(rejected);
  const resolved = applyHudEvent(gated, rejected, 1200);
  assert.equal(resolved.pendingApprovalQueue.length, 0);
  assert.equal(filterSteps(resolved.steps, 'done').length, 1);
  assert.equal(filterSteps(resolved.steps, 'approval').length, 0);
});

test('resolveDefaultWsUrl and validateWsUrl handle ws/wss endpoints safely', () => {
  assert.equal(
    resolveDefaultWsUrl({ protocol: 'http:', host: 'localhost:3000' }),
    'ws://localhost:3000/ws',
  );
  assert.equal(
    resolveDefaultWsUrl({ protocol: 'https:', host: 'hud.example.com' }),
    'wss://hud.example.com/ws',
  );
  assert.equal(validateWsUrl('ws://localhost:8000/ws').valid, true);
  assert.equal(validateWsUrl('wss://api.example.com/ws').valid, true);
  assert.equal(validateWsUrl('http://localhost:8000/ws').valid, false);
  assert.equal(validateWsUrl('not a url').valid, false);
  assert.equal(validateWsUrl('').valid, false);
});
