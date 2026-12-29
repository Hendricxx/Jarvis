export type OrbState = 'idle' | 'listening' | 'thinking' | 'speaking';

export type StepStatus =
  | 'queued'
  | 'awaiting_approval'
  | 'executing'
  | 'completed'
  | 'rejected'
  | 'failed';

export type RiskLevel = 'low' | 'medium' | 'high' | 'critical';

export type ToastLevel = 'info' | 'success' | 'warning' | 'error';

export type WsConnectionState =
  | 'connecting'
  | 'connected'
  | 'reconnecting'
  | 'disconnected';

export type StepFilter = 'all' | 'active' | 'approval' | 'done';

export interface PlanStep {
  id: string;
  plan_id: string;
  tool: string;
  action: string;
  target: string;
  args: Record<string, unknown>;
  status: StepStatus;
  needs_approval: boolean;
  risk_level: RiskLevel;
  reason?: string;
  output?: string;
  started_at?: number;
  updated_at: number;
  duration_ms?: number;
}

export interface BrainPlan {
  id: string;
  command: string;
  summary: string;
  steps: PlanStep[];
  created_at: number;
}

export interface NotificationEntry {
  id: string;
  level: ToastLevel;
  title: string;
  message: string;
  timestamp: number;
  step_id?: string;
  dismissed?: boolean;
}

export interface ApprovalResponsePayload {
  type: 'approval_response';
  plan_id: string;
  step_id: string;
  approved: boolean;
  target: string;
  decided_at: number;
}

export interface FastApiInitMessage {
  type: 'init';
  status: OrbState;
  thought: string;
  muted: boolean;
  active_plan: BrainPlan | null;
  steps: PlanStep[];
  notifications: NotificationEntry[];
  audio_level?: number;
  connected_clients?: number;
}

export interface FastApiStatusMessage {
  type?: 'status';
  status?: OrbState;
  thought?: string;
  audio_level?: number;
  muted?: boolean;
}

export interface FastApiPlanMessage {
  type: 'plan';
  plan: BrainPlan;
  thought?: string;
  status?: OrbState;
}

export interface FastApiStepUpdateMessage {
  type: 'step_update';
  step: PlanStep;
  thought?: string;
  status?: OrbState;
}

export interface FastApiApprovalRequestMessage {
  type: 'approval_required';
  step: PlanStep;
  thought?: string;
  status?: OrbState;
}

export interface FastApiToastMessage {
  type: 'toast';
  notification: NotificationEntry;
}

export interface FastApiAudioMessage {
  type: 'audio';
  audio_level: number;
}

export interface FastApiPongMessage {
  type: 'pong';
  ts: number;
  client_ts?: number;
}

export type FastApiMessage =
  | FastApiInitMessage
  | FastApiStatusMessage
  | FastApiPlanMessage
  | FastApiStepUpdateMessage
  | FastApiApprovalRequestMessage
  | FastApiToastMessage
  | FastApiAudioMessage
  | FastApiPongMessage;

export interface HudState {
  orbState: OrbState;
  thought: string;
  muted: boolean;
  activePlan: BrainPlan | null;
  steps: PlanStep[];
  notifications: NotificationEntry[];
  pendingApprovalQueue: PlanStep[];
  approvalMinimized: boolean;
  lastUpdatedAt: number;
  audioLevel: number;
  messageCount: number;
  lastRawMessage: string | null;
}
