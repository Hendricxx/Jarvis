import http from 'node:http';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { WebSocketServer, WebSocket } from 'ws';
import type {
  BrainPlan,
  NotificationEntry,
  OrbState,
  PlanStep,
} from './src/types/jarvis.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const IS_PROD = process.env.NODE_ENV === 'production';

const VALID_STATES = new Set<OrbState>([
  'idle',
  'listening',
  'thinking',
  'speaking',
]);

interface RelayState {
  status: OrbState;
  thought: string;
  muted: boolean;
  activePlan: BrainPlan | null;
  steps: PlanStep[];
  notifications: NotificationEntry[];
  audioLevel: number;
}

const initialNow = Date.now();

const state: RelayState = {
  status: 'idle',
  thought: 'Core online. Standing by for voice or FastAPI stream.',
  muted: false,
  activePlan: null,
  steps: [
    {
      id: 'boot-ws-bridge',
      plan_id: 'plan-bootstrap',
      tool: 'ws_bridge',
      action: 'Establish WebSocket telemetry channel',
      target: '/ws',
      args: { protocol: 'json-frames', heartbeat: true },
      status: 'completed',
      needs_approval: false,
      risk_level: 'low',
      output: 'Bidirectional channel active.',
      started_at: initialNow - 1400,
      updated_at: initialNow - 820,
      duration_ms: 580,
    },
    {
      id: 'boot-safety-gate',
      plan_id: 'plan-bootstrap',
      tool: 'policy_guard',
      action: 'Bind safety approval interceptor',
      target: 'hands.py',
      args: { enforce_needs_approval: true },
      status: 'completed',
      needs_approval: false,
      risk_level: 'low',
      output: 'Approval gate armed for destructive actions.',
      started_at: initialNow - 810,
      updated_at: initialNow - 420,
      duration_ms: 390,
    },
  ],
  notifications: [
    {
      id: 'notif-boot-ready',
      level: 'info',
      title: 'WebSocket ready',
      message: 'Connected to /ws relay. Change URL in Endpoint.',
      timestamp: initialNow - 400,
    },
  ],
  audioLevel: 0.08,
};

let seqCounter = 1;
const activeTimers = new Set<ReturnType<typeof setTimeout>>();

function nextId(prefix: string): string {
  seqCounter += 1;
  return `${prefix}-${Date.now()}-${seqCounter}`;
}

function schedule(fn: () => void, ms: number): void {
  const timer = setTimeout(() => {
    activeTimers.delete(timer);
    fn();
  }, ms);
  activeTimers.add(timer);
}

const app = express();
app.use(express.json({ limit: '1mb' }));

const server = http.createServer(app);
const wss = new WebSocketServer({ server, path: '/ws' });

function broadcast(payload: Record<string, unknown>): void {
  const encoded = JSON.stringify(payload);
  for (const client of wss.clients) {
    if (client.readyState === WebSocket.OPEN) {
      client.send(encoded);
    }
  }
}

function pushNotification(
  level: NotificationEntry['level'],
  title: string,
  message: string,
  stepId?: string,
): NotificationEntry {
  const notification: NotificationEntry = {
    id: nextId('notif'),
    level,
    title,
    message,
    timestamp: Date.now(),
    step_id: stepId,
  };
  state.notifications = [notification, ...state.notifications].slice(0, 40);
  broadcast({ type: 'toast', notification });
  return notification;
}

function upsertStep(step: PlanStep): void {
  const idx = state.steps.findIndex((item) => item.id === step.id);
  if (idx === -1) {
    state.steps = [step, ...state.steps].slice(0, 60);
  } else {
    state.steps = state.steps.map((item, i) => (i === idx ? step : item));
  }
}

function emitStatus(status: OrbState, thought: string, audioLevel?: number): void {
  state.status = status;
  state.thought = thought;
  if (typeof audioLevel === 'number') {
    state.audioLevel = Math.max(0, Math.min(1, audioLevel));
  }
  broadcast({
    type: 'status',
    status: state.status,
    thought: state.thought,
    audio_level: state.audioLevel,
    muted: state.muted,
  });
}

function runSampleBrainPlan(commandText: string): void {
  const now = Date.now();
  const planId = nextId('plan');
  const trimmed = commandText.trim() || 'Clean stale build cache and deploy patch';

  const step1: PlanStep = {
    id: nextId('step'),
    plan_id: planId,
    tool: 'intent_parser',
    action: 'Parse directive & extract target paths',
    target: 'brain.py',
    args: { command: trimmed, mode: 'strict' },
    status: 'executing',
    needs_approval: false,
    risk_level: 'low',
    started_at: now,
    updated_at: now,
  };

  const step2: PlanStep = {
    id: nextId('step'),
    plan_id: planId,
    tool: 'context_index',
    action: 'Verify workspace dependencies & checksums',
    target: 'memory.py',
    args: { scope: 'workspace', verify_hash: true },
    status: 'queued',
    needs_approval: false,
    risk_level: 'low',
    updated_at: now,
  };

  const step3: PlanStep = {
    id: nextId('step'),
    plan_id: planId,
    tool: 'shell_exec',
    action: trimmed.length > 60 ? `${trimmed.slice(0, 57)}...` : trimmed,
    target: 'hands.py',
    args: {
      executor: 'hands.py',
      command: trimmed,
      sandbox: 'verified_host',
      requires_human_signoff: true,
    },
    status: 'queued',
    needs_approval: true,
    risk_level: 'high',
    reason:
      'Step invokes hands.py with side effects on the local host environment and requires explicit human approval.',
    updated_at: now,
  };

  const plan: BrainPlan = {
    id: planId,
    command: trimmed,
    summary: `Synthesizing 3-step BrainPlan for "${trimmed}".`,
    steps: [step1, step2, step3],
    created_at: now,
  };

  state.activePlan = plan;
  for (let i = plan.steps.length - 1; i >= 0; i -= 1) {
    upsertStep(plan.steps[i]);
  }

  state.status = 'thinking';
  state.thought = `Evaluating BrainPlan ${planId} for "${trimmed}".`;

  broadcast({
    type: 'plan',
    plan,
    status: state.status,
    thought: state.thought,
  });

  schedule(() => {
    const done1: PlanStep = {
      ...step1,
      status: 'completed',
      output: 'Parsed 1 executable target for hands.py.',
      updated_at: Date.now(),
      duration_ms: 680,
    };
    const running2: PlanStep = {
      ...step2,
      status: 'executing',
      started_at: Date.now(),
      updated_at: Date.now(),
    };
    upsertStep(done1);
    upsertStep(running2);
    broadcast({
      type: 'step_update',
      step: done1,
      status: 'thinking',
      thought: 'Intent parsed. Checking workspace context...',
    });
    broadcast({
      type: 'step_update',
      step: running2,
    });
    pushNotification('info', 'Intent parsed', `${step1.tool} finished in 680 ms.`, step1.id);
  }, 700);

  schedule(() => {
    const done2: PlanStep = {
      ...step2,
      status: 'completed',
      output: 'Workspace integrity check passed.',
      updated_at: Date.now(),
      duration_ms: 720,
    };
    const gated3: PlanStep = {
      ...step3,
      status: 'awaiting_approval',
      needs_approval: true,
      updated_at: Date.now(),
    };
    upsertStep(done2);
    upsertStep(gated3);
    broadcast({
      type: 'step_update',
      step: done2,
    });
    state.status = 'thinking';
    state.thought = 'Safety gate triggered. Awaiting explicit operator approval for hands.py.';
    broadcast({
      type: 'approval_required',
      step: gated3,
      status: state.status,
      thought: state.thought,
    });
    pushNotification(
      'warning',
      'Approval required',
      `Intercepted ${gated3.tool} targeting hands.py.`,
      gated3.id,
    );
  }, 1500);
}

function handleApprovalResponse(msg: Record<string, unknown>): void {
  const stepId = typeof msg.step_id === 'string' ? msg.step_id : '';
  const approved = Boolean(msg.approved);
  const target = typeof msg.target === 'string' ? msg.target : 'hands.py';
  const existing = state.steps.find((item) => item.id === stepId);

  if (!existing) {
    pushNotification('warning', 'Unknown step', `No step matched id ${stepId || '(empty)'}.`);
    return;
  }

  if (!approved) {
    const rejected: PlanStep = {
      ...existing,
      status: 'rejected',
      output: `Aborted by operator before dispatching to ${target}.`,
      updated_at: Date.now(),
      duration_ms: 0,
    };
    upsertStep(rejected);
    state.status = 'idle';
    state.thought = `Action halted before reaching ${target}.`;
    broadcast({
      type: 'step_update',
      step: rejected,
      status: state.status,
      thought: state.thought,
    });
    pushNotification('warning', 'Action rejected', `${existing.tool} was blocked from ${target}.`, existing.id);
    return;
  }

  const startedAt = Date.now();
  const executing: PlanStep = {
    ...existing,
    status: 'executing',
    started_at: startedAt,
    updated_at: startedAt,
  };
  upsertStep(executing);
  state.status = 'speaking';
  state.thought = `Approval confirmed. Dispatching payload to ${target}.`;
  state.audioLevel = 0.78;
  broadcast({
    type: 'step_update',
    step: executing,
    status: state.status,
    thought: state.thought,
  });
  pushNotification('info', 'Approval granted', `Relayed execution signal to ${target}.`, existing.id);

  schedule(() => {
    const completed: PlanStep = {
      ...executing,
      status: 'completed',
      output: `${target} executed approved step with exit code 0.`,
      updated_at: Date.now(),
      duration_ms: Date.now() - startedAt,
    };
    upsertStep(completed);
    state.status = 'idle';
    state.thought = `Completed ${existing.tool} via ${target}. Standing by.`;
    state.audioLevel = 0.08;
    broadcast({
      type: 'step_update',
      step: completed,
      status: state.status,
      thought: state.thought,
    });
    pushNotification(
      'success',
      'Tool completed',
      `${existing.tool} completed in ${completed.duration_ms} ms.`,
      existing.id,
    );
  }, 1100);
}

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    wsPath: '/ws',
    clients: wss.clients.size,
    status: state.status,
  });
});

wss.on('connection', (socket) => {
  socket.send(
    JSON.stringify({
      type: 'init',
      status: state.status,
      thought: state.thought,
      muted: state.muted,
      active_plan: state.activePlan,
      steps: state.steps,
      notifications: state.notifications,
      audio_level: state.audioLevel,
      connected_clients: wss.clients.size,
    }),
  );

  socket.on('message', (data) => {
    const raw = data.toString('utf8');
    let msg: Record<string, unknown>;
    try {
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        return;
      }
      msg = parsed as Record<string, unknown>;
    } catch {
      socket.send(
        JSON.stringify({
          type: 'toast',
          notification: {
            id: nextId('notif'),
            level: 'error',
            title: 'Invalid JSON frame',
            message: 'WebSocket message could not be parsed as JSON.',
            timestamp: Date.now(),
          },
        }),
      );
      return;
    }

    const type = typeof msg.type === 'string' ? msg.type : '';

    if (type === 'ping') {
      socket.send(
        JSON.stringify({
          type: 'pong',
          ts: Date.now(),
          client_ts: typeof msg.client_ts === 'number' ? msg.client_ts : undefined,
        }),
      );
      return;
    }

    if (type === 'set_status') {
      const nextStatus =
        typeof msg.status === 'string' && VALID_STATES.has(msg.status as OrbState)
          ? (msg.status as OrbState)
          : 'idle';
      const thoughtMap: Record<OrbState, string> = {
        idle: 'Core online. Standing by for voice or FastAPI stream.',
        listening: 'Acoustic channel open. Capturing operator speech...',
        thinking: 'Running multi-step reasoning graph across active tools.',
        speaking: 'Synthesizing voice response with live envelope modulation.',
      };
      const thought =
        typeof msg.thought === 'string' && msg.thought.trim()
          ? msg.thought.trim()
          : thoughtMap[nextStatus];
      const audioLevel =
        nextStatus === 'speaking' ? 0.72 : nextStatus === 'listening' ? 0.45 : 0.08;
      emitStatus(nextStatus, thought, audioLevel);
      return;
    }

    if (type === 'set_mute') {
      state.muted = Boolean(msg.muted);
      broadcast({
        type: 'status',
        muted: state.muted,
        thought: state.muted
          ? 'Microphone muted by operator.'
          : state.thought,
      });
      pushNotification(
        'info',
        state.muted ? 'Audio muted' : 'Audio unmuted',
        state.muted
          ? 'Voice input suspended across connected HUDs.'
          : 'Voice input channel restored.',
      );
      return;
    }

    if (type === 'dispatch_command') {
      const command = typeof msg.command === 'string' ? msg.command : '';
      runSampleBrainPlan(command);
      return;
    }

    if (type === 'approval_response') {
      handleApprovalResponse(msg);
      return;
    }

    if (type === 'clear_notifications') {
      state.notifications = [];
      broadcast({
        type: 'init',
        status: state.status,
        thought: state.thought,
        muted: state.muted,
        active_plan: state.activePlan,
        steps: state.steps,
        notifications: state.notifications,
        audio_level: state.audioLevel,
      });
      return;
    }

    if (type === 'inject_payload' && msg.payload && typeof msg.payload === 'object') {
      const injected = msg.payload as Record<string, unknown>;
      if (typeof injected.status === 'string' && VALID_STATES.has(injected.status as OrbState)) {
        state.status = injected.status as OrbState;
      }
      if (typeof injected.thought === 'string') {
        state.thought = injected.thought;
      }
      if (injected.needs_approval === true) {
        const step: PlanStep = {
          id: typeof injected.id === 'string' ? injected.id : nextId('step'),
          plan_id: typeof injected.plan_id === 'string' ? injected.plan_id : nextId('plan'),
          tool: typeof injected.tool === 'string' ? injected.tool : 'shell_exec',
          action: typeof injected.action === 'string' ? injected.action : 'Execute injected step',
          target: typeof injected.target === 'string' ? injected.target : 'hands.py',
          args:
            injected.args && typeof injected.args === 'object' && !Array.isArray(injected.args)
              ? (injected.args as Record<string, unknown>)
              : {},
          status: 'awaiting_approval',
          needs_approval: true,
          risk_level: 'high',
          reason:
            typeof injected.reason === 'string'
              ? injected.reason
              : 'Injected FastAPI step requires explicit approval.',
          updated_at: Date.now(),
        };
        upsertStep(step);
        broadcast({
          type: 'approval_required',
          step,
          status: state.status,
          thought: state.thought,
        });
        return;
      }
      broadcast(injected);
    }
  });
});

async function start(): Promise<void> {
  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`JARVIS Core HUD server listening on http://localhost:${PORT} (WS: /ws)`);
  });
}

start().catch((error) => {
  console.error('Failed to start server:', error);
  process.exit(1);
});

process.on('SIGTERM', () => {
  for (const timer of activeTimers) {
    clearTimeout(timer);
  }
  activeTimers.clear();
  wss.close();
  server.close();
});
