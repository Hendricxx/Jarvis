import type {
  ApprovalResponsePayload,
  BrainPlan,
  FastApiMessage,
  HudState,
  NotificationEntry,
  OrbState,
  PlanStep,
  RiskLevel,
  StepFilter,
  StepStatus,
  ToastLevel,
} from '../types/jarvis';

const VALID_ORB_STATES = new Set<OrbState>([
  'idle',
  'listening',
  'thinking',
  'speaking',
]);

const VALID_STEP_STATUSES = new Set<StepStatus>([
  'queued',
  'awaiting_approval',
  'executing',
  'completed',
  'rejected',
  'failed',
]);

const VALID_RISK_LEVELS = new Set<RiskLevel>([
  'low',
  'medium',
  'high',
  'critical',
]);

const VALID_TOAST_LEVELS = new Set<ToastLevel>([
  'info',
  'success',
  'warning',
  'error',
]);

export const MAX_NOTIFICATIONS = 40;
export const MAX_STEPS_HISTORY = 60;

export function createInitialHudState(now = Date.now()): HudState {
  return {
    orbState: 'idle',
    thought: 'Ready for voice or command stream.',
    muted: false,
    activePlan: null,
    steps: [],
    notifications: [],
    pendingApprovalQueue: [],
    approvalMinimized: false,
    lastUpdatedAt: now,
    audioLevel: 0,
    messageCount: 0,
    lastRawMessage: null,
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function normalizeOrbState(value: unknown): OrbState | undefined {
  if (typeof value === 'string' && VALID_ORB_STATES.has(value as OrbState)) {
    return value as OrbState;
  }
  return undefined;
}

function normalizeStepStatus(
  value: unknown,
  needsApproval: boolean,
): StepStatus {
  if (
    typeof value === 'string' &&
    VALID_STEP_STATUSES.has(value as StepStatus)
  ) {
    return value as StepStatus;
  }
  return needsApproval ? 'awaiting_approval' : 'queued';
}

function normalizeRiskLevel(value: unknown): RiskLevel {
  if (
    typeof value === 'string' &&
    VALID_RISK_LEVELS.has(value as RiskLevel)
  ) {
    return value as RiskLevel;
  }
  return 'low';
}

function normalizeToastLevel(value: unknown): ToastLevel {
  if (
    typeof value === 'string' &&
    VALID_TOAST_LEVELS.has(value as ToastLevel)
  ) {
    return value as ToastLevel;
  }
  return 'info';
}

function clampAudioLevel(value: unknown): number | undefined {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return undefined;
  }
  return Math.max(0, Math.min(1, value));
}

export function normalizePlanStep(
  raw: unknown,
  fallbackPlanId: string,
  now = Date.now(),
): PlanStep | null {
  if (!isRecord(raw)) {
    return null;
  }

  const tool =
    typeof raw.tool === 'string' && raw.tool.trim()
      ? raw.tool.trim()
      : 'hands.py';
  const action =
    typeof raw.action === 'string' && raw.action.trim()
      ? raw.action.trim()
      : typeof raw.description === 'string' && raw.description.trim()
        ? raw.description.trim()
        : 'Execute step';
  const id =
    typeof raw.id === 'string' && raw.id.trim()
      ? raw.id.trim()
      : `step-${now}-${Math.floor(Math.random() * 1000)}`;
  const planId =
    typeof raw.plan_id === 'string' && raw.plan_id.trim()
      ? raw.plan_id.trim()
      : fallbackPlanId;
  const needsApproval = Boolean(raw.needs_approval);
  const status = normalizeStepStatus(raw.status, needsApproval);

  return {
    id,
    plan_id: planId,
    tool,
    action,
    target:
      typeof raw.target === 'string' && raw.target.trim()
        ? raw.target.trim()
        : 'hands.py',
    args: isRecord(raw.args) ? raw.args : {},
    status,
    needs_approval: needsApproval,
    risk_level: normalizeRiskLevel(raw.risk_level),
    reason: typeof raw.reason === 'string' ? raw.reason : undefined,
    output: typeof raw.output === 'string' ? raw.output : undefined,
    started_at:
      typeof raw.started_at === 'number' ? raw.started_at : undefined,
    updated_at: typeof raw.updated_at === 'number' ? raw.updated_at : now,
    duration_ms:
      typeof raw.duration_ms === 'number' ? raw.duration_ms : undefined,
  };
}

export function normalizeBrainPlan(
  raw: unknown,
  now = Date.now(),
): BrainPlan | null {
  if (!isRecord(raw)) {
    return null;
  }
  const id =
    typeof raw.id === 'string' && raw.id.trim()
      ? raw.id.trim()
      : `plan-${now}`;
  const rawSteps = Array.isArray(raw.steps) ? raw.steps : [];
  const steps: PlanStep[] = [];
  for (const item of rawSteps) {
    const normalized = normalizePlanStep(item, id, now);
    if (normalized) {
      steps.push(normalized);
    }
  }
  return {
    id,
    command:
      typeof raw.command === 'string' && raw.command.trim()
        ? raw.command.trim()
        : 'Incoming BrainPlan',
    summary:
      typeof raw.summary === 'string'
        ? raw.summary
        : `${steps.length} step${steps.length === 1 ? '' : 's'} queued`,
    steps,
    created_at: typeof raw.created_at === 'number' ? raw.created_at : now,
  };
}

function normalizeNotification(
  raw: unknown,
  now = Date.now(),
): NotificationEntry | null {
  if (!isRecord(raw)) {
    return null;
  }
  const message =
    typeof raw.message === 'string' && raw.message.trim()
      ? raw.message.trim()
      : '';
  const title =
    typeof raw.title === 'string' && raw.title.trim()
      ? raw.title.trim()
      : 'System event';
  if (!message && !title) {
    return null;
  }
  return {
    id:
      typeof raw.id === 'string' && raw.id.trim()
        ? raw.id.trim()
        : `notif-${now}-${Math.floor(Math.random() * 1000)}`,
    level: normalizeToastLevel(raw.level),
    title,
    message,
    timestamp: typeof raw.timestamp === 'number' ? raw.timestamp : now,
    step_id: typeof raw.step_id === 'string' ? raw.step_id : undefined,
    dismissed: Boolean(raw.dismissed),
  };
}

export function parseIncomingMessage(
  raw: string,
  now = Date.now(),
): FastApiMessage | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!isRecord(parsed)) {
    return null;
  }

  const msgType = typeof parsed.type === 'string' ? parsed.type : undefined;

  if (msgType === 'pong' && typeof parsed.ts === 'number') {
    return {
      type: 'pong',
      ts: parsed.ts,
      client_ts:
        typeof parsed.client_ts === 'number' ? parsed.client_ts : undefined,
    };
  }

  if (msgType === 'init') {
    const activePlan = parsed.active_plan
      ? normalizeBrainPlan(parsed.active_plan, now)
      : null;
    const rawSteps = Array.isArray(parsed.steps) ? parsed.steps : [];
    const steps: PlanStep[] = [];
    for (const s of rawSteps) {
      const normalized = normalizePlanStep(
        s,
        activePlan?.id ?? 'plan-init',
        now,
      );
      if (normalized) {
        steps.push(normalized);
      }
    }
    const rawNotifs = Array.isArray(parsed.notifications)
      ? parsed.notifications
      : [];
    const notifications: NotificationEntry[] = [];
    for (const n of rawNotifs) {
      const normalized = normalizeNotification(n, now);
      if (normalized) {
        notifications.push(normalized);
      }
    }
    return {
      type: 'init',
      status: normalizeOrbState(parsed.status) ?? 'idle',
      thought:
        typeof parsed.thought === 'string'
          ? parsed.thought
          : 'Connected to core stream.',
      muted: Boolean(parsed.muted),
      active_plan: activePlan,
      steps,
      notifications,
      audio_level: clampAudioLevel(parsed.audio_level),
      connected_clients:
        typeof parsed.connected_clients === 'number'
          ? parsed.connected_clients
          : undefined,
    };
  }

  if (msgType === 'plan' || isRecord(parsed.plan)) {
    const plan = normalizeBrainPlan(parsed.plan ?? parsed, now);
    if (!plan) {
      return null;
    }
    return {
      type: 'plan',
      plan,
      thought: typeof parsed.thought === 'string' ? parsed.thought : undefined,
      status: normalizeOrbState(parsed.status),
    };
  }

  // Direct BrainPlan object without wrapper
  if (Array.isArray(parsed.steps)) {
    const plan = normalizeBrainPlan(parsed, now);
    if (!plan) {
      return null;
    }
    return {
      type: 'plan',
      plan,
      thought: typeof parsed.thought === 'string' ? parsed.thought : undefined,
      status: normalizeOrbState(parsed.status),
    };
  }

  if (msgType === 'approval_required') {
    const step = normalizePlanStep(parsed.step ?? parsed, 'plan-external', now);
    if (!step) {
      return null;
    }
    return {
      type: 'approval_required',
      step: {
        ...step,
        needs_approval: true,
        status: 'awaiting_approval',
      },
      thought: typeof parsed.thought === 'string' ? parsed.thought : undefined,
      status: normalizeOrbState(parsed.status),
    };
  }

  if (msgType === 'step_update' || isRecord(parsed.step)) {
    const step = normalizePlanStep(parsed.step ?? parsed, 'plan-external', now);
    if (!step) {
      return null;
    }
    return {
      type: 'step_update',
      step,
      thought: typeof parsed.thought === 'string' ? parsed.thought : undefined,
      status: normalizeOrbState(parsed.status),
    };
  }

  // Shorthand step needing approval directly from FastAPI
  if (parsed.needs_approval === true) {
    const step = normalizePlanStep(parsed, 'plan-external', now);
    if (!step) {
      return null;
    }
    return {
      type: 'approval_required',
      step: {
        ...step,
        needs_approval: true,
        status: 'awaiting_approval',
      },
      thought: typeof parsed.thought === 'string' ? parsed.thought : undefined,
      status: normalizeOrbState(parsed.status),
    };
  }

  if (msgType === 'toast') {
    const notification = normalizeNotification(
      parsed.notification ?? parsed,
      now,
    );
    if (!notification) {
      return null;
    }
    return { type: 'toast', notification };
  }

  if (msgType === 'audio') {
    const level = clampAudioLevel(parsed.audio_level ?? parsed.level);
    if (level === undefined) {
      return null;
    }
    return { type: 'audio', audio_level: level };
  }

  const status = normalizeOrbState(parsed.status);
  const thought =
    typeof parsed.thought === 'string' ? parsed.thought : undefined;
  const audioLevel = clampAudioLevel(parsed.audio_level);
  const muted = typeof parsed.muted === 'boolean' ? parsed.muted : undefined;

  if (
    status !== undefined ||
    thought !== undefined ||
    audioLevel !== undefined ||
    muted !== undefined
  ) {
    return {
      type: 'status',
      status,
      thought,
      audio_level: audioLevel,
      muted,
    };
  }

  return null;
}

function upsertStep(existing: PlanStep[], incoming: PlanStep): PlanStep[] {
  const index = existing.findIndex((item) => item.id === incoming.id);
  if (index === -1) {
    return [incoming, ...existing].slice(0, MAX_STEPS_HISTORY);
  }
  const next = [...existing];
  next[index] = {
    ...next[index],
    ...incoming,
  };
  return next;
}

function upsertNotification(
  existing: NotificationEntry[],
  incoming: NotificationEntry,
): NotificationEntry[] {
  if (existing.some((item) => item.id === incoming.id)) {
    return existing;
  }
  return [incoming, ...existing].slice(0, MAX_NOTIFICATIONS);
}

function syncApprovalQueue(steps: PlanStep[]): PlanStep[] {
  return steps.filter(
    (step) => step.needs_approval && step.status === 'awaiting_approval',
  );
}

export function applyHudEvent(
  state: HudState,
  msg: FastApiMessage,
  now = Date.now(),
  rawMessage?: string,
): HudState {
  const baseMeta = {
    lastUpdatedAt: now,
    messageCount: state.messageCount + 1,
    lastRawMessage: rawMessage ?? state.lastRawMessage,
  };

  switch (msg.type) {
    case 'pong':
      return state;

    case 'audio':
      return {
        ...state,
        audioLevel: msg.audio_level,
        lastUpdatedAt: now,
      };

    case 'init': {
      const mergedSteps = msg.steps.slice(0, MAX_STEPS_HISTORY);
      const pendingApprovalQueue = syncApprovalQueue(mergedSteps);
      return {
        ...state,
        ...baseMeta,
        orbState: msg.status,
        thought: msg.thought,
        muted: msg.muted,
        activePlan: msg.active_plan,
        steps: mergedSteps,
        notifications: msg.notifications.slice(0, MAX_NOTIFICATIONS),
        pendingApprovalQueue,
        approvalMinimized:
          pendingApprovalQueue.length > 0 ? false : state.approvalMinimized,
        audioLevel: msg.audio_level ?? state.audioLevel,
      };
    }

    case 'plan': {
      let nextSteps = state.steps;
      for (let i = msg.plan.steps.length - 1; i >= 0; i -= 1) {
        nextSteps = upsertStep(nextSteps, msg.plan.steps[i]);
      }
      const pendingApprovalQueue = syncApprovalQueue(nextSteps);
      const hasNewApproval = pendingApprovalQueue.length > 0;
      const planNotif: NotificationEntry = {
        id: `plan-loaded-${msg.plan.id}`,
        level: hasNewApproval ? 'warning' : 'info',
        title: hasNewApproval ? 'Safety gate queued' : 'Plan received',
        message: `${msg.plan.command} (${msg.plan.steps.length} steps)`,
        timestamp: now,
      };
      return {
        ...state,
        ...baseMeta,
        orbState: msg.status ?? state.orbState,
        thought: msg.thought ?? msg.plan.summary,
        activePlan: msg.plan,
        steps: nextSteps,
        pendingApprovalQueue,
        approvalMinimized: hasNewApproval ? false : state.approvalMinimized,
        notifications: upsertNotification(state.notifications, planNotif),
      };
    }

    case 'approval_required': {
      const enforcedStep: PlanStep = {
        ...msg.step,
        needs_approval: true,
        status: 'awaiting_approval',
        updated_at: now,
      };
      const nextSteps = upsertStep(state.steps, enforcedStep);
      const pendingApprovalQueue = syncApprovalQueue(nextSteps);
      return {
        ...state,
        ...baseMeta,
        orbState: msg.status ?? state.orbState,
        thought:
          msg.thought ?? `Awaiting approval for ${enforcedStep.tool} action.`,
        steps: nextSteps,
        pendingApprovalQueue,
        approvalMinimized: false,
      };
    }

    case 'step_update': {
      const nextSteps = upsertStep(state.steps, msg.step);
      const pendingApprovalQueue = syncApprovalQueue(nextSteps);
      const gainedApproval =
        pendingApprovalQueue.length > state.pendingApprovalQueue.length;
      return {
        ...state,
        ...baseMeta,
        orbState: msg.status ?? state.orbState,
        thought: msg.thought ?? state.thought,
        steps: nextSteps,
        pendingApprovalQueue,
        approvalMinimized: gainedApproval ? false : state.approvalMinimized,
      };
    }

    case 'toast':
      return {
        ...state,
        ...baseMeta,
        notifications: upsertNotification(
          state.notifications,
          msg.notification,
        ),
      };

    case 'status':
    default:
      return {
        ...state,
        ...baseMeta,
        orbState: msg.status ?? state.orbState,
        thought: msg.thought ?? state.thought,
        muted: msg.muted ?? state.muted,
        audioLevel: msg.audio_level ?? state.audioLevel,
      };
  }
}

export function buildApprovalPayload(
  step: PlanStep,
  approved: boolean,
  now = Date.now(),
): ApprovalResponsePayload {
  return {
    type: 'approval_response',
    plan_id: step.plan_id,
    step_id: step.id,
    approved,
    target: step.target || 'hands.py',
    decided_at: now,
  };
}

export function filterSteps(steps: PlanStep[], filter: StepFilter): PlanStep[] {
  switch (filter) {
    case 'active':
      return steps.filter(
        (step) => step.status === 'queued' || step.status === 'executing',
      );
    case 'approval':
      return steps.filter(
        (step) => step.needs_approval && step.status === 'awaiting_approval',
      );
    case 'done':
      return steps.filter(
        (step) =>
          step.status === 'completed' ||
          step.status === 'rejected' ||
          step.status === 'failed',
      );
    case 'all':
    default:
      return steps;
  }
}

export function formatStepStatusLabel(status: StepStatus): {
  label: string;
  glyph: string;
} {
  switch (status) {
    case 'awaiting_approval':
      return { label: 'Awaiting approval', glyph: '▲' };
    case 'executing':
      return { label: 'Executing', glyph: '◆' };
    case 'completed':
      return { label: 'Completed', glyph: '●' };
    case 'rejected':
      return { label: 'Rejected', glyph: '✕' };
    case 'failed':
      return { label: 'Failed', glyph: '!' };
    case 'queued':
    default:
      return { label: 'Queued', glyph: '○' };
  }
}

export function formatClockTime(timestamp: number): string {
  const date = new Date(timestamp);
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  const ss = String(date.getSeconds()).padStart(2, '0');
  return `${hh}:${mm}:${ss}`;
}

export function resolveDefaultWsUrl(location: {
  protocol: string;
  host: string;
}): string {
  const wsProto = location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${wsProto}//${location.host}/ws`;
}

export function validateWsUrl(input: string): {
  valid: boolean;
  error?: string;
  normalized?: string;
} {
  const trimmed = input.trim();
  if (!trimmed) {
    return { valid: false, error: 'WebSocket URL is required.' };
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'ws:' && parsed.protocol !== 'wss:') {
      return {
        valid: false,
        error: 'URL must start with ws:// or wss://',
      };
    }
    return { valid: true, normalized: parsed.toString() };
  } catch {
    return {
      valid: false,
      error: 'Enter a valid WebSocket URL (e.g. ws://localhost:8000/ws).',
    };
  }
}

export function formatOrbStateLabel(state: OrbState): string {
  switch (state) {
    case 'listening':
      return 'Listening';
    case 'thinking':
      return 'Thinking';
    case 'speaking':
      return 'Speaking';
    case 'idle':
    default:
      return 'Idle';
  }
}
