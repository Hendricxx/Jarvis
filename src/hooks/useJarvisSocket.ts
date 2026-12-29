import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  HudState,
  OrbState,
  PlanStep,
  WsConnectionState,
} from '../types/jarvis';
import {
  applyHudEvent,
  buildApprovalPayload,
  createInitialHudState,
  parseIncomingMessage,
  resolveDefaultWsUrl,
} from '../utils/hudState';

const ENDPOINT_STORAGE_KEY = 'jarvis_ws_endpoint';
const MAX_RECONNECT_DELAY_MS = 10000;

function readInitialEndpoint(): string {
  const defaultUrl = resolveDefaultWsUrl(window.location);
  try {
    const saved = window.localStorage.getItem(ENDPOINT_STORAGE_KEY);
    if (saved && (saved.startsWith('ws://') || saved.startsWith('wss://'))) {
      return saved;
    }
  } catch {
    // Ignore storage access issues
  }
  return defaultUrl;
}

export interface JarvisSocketController {
  hudState: HudState;
  connectionState: WsConnectionState;
  endpoint: string;
  defaultEndpoint: string;
  latencyMs: number | null;
  lastError: string | null;
  audioLevelRef: React.MutableRefObject<number>;
  setEndpoint: (nextUrl: string) => void;
  resetEndpoint: () => void;
  reconnect: () => void;
  sendOrbState: (status: OrbState, thought?: string) => void;
  sendCommand: (command: string) => void;
  sendMute: (muted: boolean) => void;
  sendApprovalDecision: (step: PlanStep, approved: boolean) => void;
  sendRawJson: (raw: string) => { ok: boolean; error?: string };
  dismissNotification: (id: string) => void;
  clearNotifications: () => void;
  setApprovalMinimized: (minimized: boolean) => void;
  restoreApprovalGate: () => void;
}

export function useJarvisSocket(): JarvisSocketController {
  const defaultEndpoint = resolveDefaultWsUrl(window.location);
  const [endpoint, setEndpointState] = useState<string>(() => readInitialEndpoint());
  const [hudState, setHudState] = useState<HudState>(() => createInitialHudState());
  const [connectionState, setConnectionState] =
    useState<WsConnectionState>('connecting');
  const [latencyMs, setLatencyMs] = useState<number | null>(null);
  const [lastError, setLastError] = useState<string | null>(null);
  const [connectNonce, setConnectNonce] = useState(0);

  const socketRef = useRef<WebSocket | null>(null);
  const reconnectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pingTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const reconnectAttemptRef = useRef(0);
  const intentionalCloseRef = useRef(false);
  const audioLevelRef = useRef(0.08);
  const pendingOutboxRef = useRef<string[]>([]);

  const clearTimers = useCallback(() => {
    if (reconnectTimerRef.current !== null) {
      clearTimeout(reconnectTimerRef.current);
      reconnectTimerRef.current = null;
    }
    if (pingTimerRef.current !== null) {
      clearInterval(pingTimerRef.current);
      pingTimerRef.current = null;
    }
  }, []);

  const transmit = useCallback((payload: Record<string, unknown>): boolean => {
    const encoded = JSON.stringify(payload);
    const socket = socketRef.current;
    if (socket && socket.readyState === WebSocket.OPEN) {
      socket.send(encoded);
      return true;
    }
    pendingOutboxRef.current = [...pendingOutboxRef.current.slice(-12), encoded];
    return false;
  }, []);

  useEffect(() => {
    let mounted = true;
    intentionalCloseRef.current = false;
    clearTimers();

    if (socketRef.current) {
      try {
        socketRef.current.close();
      } catch {
        // Ignore close errors during endpoint swap
      }
      socketRef.current = null;
    }

    const openSocket = () => {
      if (!mounted) {
        return;
      }
      setConnectionState(
        reconnectAttemptRef.current > 0 ? 'reconnecting' : 'connecting',
      );

      let ws: WebSocket;
      try {
        ws = new WebSocket(endpoint);
      } catch (error) {
        setConnectionState('disconnected');
        setLastError(
          error instanceof Error ? error.message : 'Unable to initialize WebSocket.',
        );
        return;
      }

      socketRef.current = ws;

      ws.onopen = () => {
        if (!mounted) {
          return;
        }
        reconnectAttemptRef.current = 0;
        setConnectionState('connected');
        setLastError(null);

        if (pendingOutboxRef.current.length > 0) {
          const queued = [...pendingOutboxRef.current];
          pendingOutboxRef.current = [];
          for (const frame of queued) {
            if (ws.readyState === WebSocket.OPEN) {
              ws.send(frame);
            }
          }
        }

        ws.send(JSON.stringify({ type: 'ping', client_ts: Date.now() }));
        pingTimerRef.current = setInterval(() => {
          if (ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({ type: 'ping', client_ts: Date.now() }));
          }
        }, 12000);
      };

      ws.onmessage = (event) => {
        if (!mounted) {
          return;
        }
        const raw = typeof event.data === 'string' ? event.data : '';
        if (!raw) {
          return;
        }
        const parsed = parseIncomingMessage(raw, Date.now());
        if (!parsed) {
          return;
        }
        if (parsed.type === 'pong') {
          if (typeof parsed.client_ts === 'number') {
            setLatencyMs(Math.max(0, Date.now() - parsed.client_ts));
          }
          return;
        }
        if (parsed.type === 'audio') {
          audioLevelRef.current = parsed.audio_level;
          return;
        }
        if (
          (parsed.type === 'status' || parsed.type === 'init') &&
          typeof parsed.audio_level === 'number'
        ) {
          audioLevelRef.current = parsed.audio_level;
        }
        setHudState((prev) => applyHudEvent(prev, parsed, Date.now(), raw));
      };

      ws.onerror = () => {
        if (!mounted) {
          return;
        }
        setLastError(`WebSocket error connecting to ${endpoint}`);
      };

      ws.onclose = () => {
        if (pingTimerRef.current !== null) {
          clearInterval(pingTimerRef.current);
          pingTimerRef.current = null;
        }
        if (!mounted || intentionalCloseRef.current) {
          return;
        }
        const attempt = reconnectAttemptRef.current;
        const delay = Math.min(
          MAX_RECONNECT_DELAY_MS,
          1000 * Math.pow(1.6, attempt),
        );
        reconnectAttemptRef.current += 1;
        setConnectionState('reconnecting');
        reconnectTimerRef.current = setTimeout(openSocket, delay);
      };
    };

    openSocket();

    return () => {
      mounted = false;
      intentionalCloseRef.current = true;
      clearTimers();
      if (socketRef.current) {
        try {
          socketRef.current.close();
        } catch {
          // Ignore close errors on unmount
        }
        socketRef.current = null;
      }
    };
  }, [endpoint, connectNonce, clearTimers]);

  const setEndpoint = useCallback(
    (nextUrl: string) => {
      const cleaned = nextUrl.trim();
      reconnectAttemptRef.current = 0;
      setLastError(null);
      setLatencyMs(null);
      try {
        window.localStorage.setItem(ENDPOINT_STORAGE_KEY, cleaned);
      } catch {
        // Ignore storage write errors
      }
      setEndpointState(cleaned);
    },
    [],
  );

  const resetEndpoint = useCallback(() => {
    try {
      window.localStorage.removeItem(ENDPOINT_STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }
    reconnectAttemptRef.current = 0;
    setLastError(null);
    setEndpointState(defaultEndpoint);
  }, [defaultEndpoint]);

  const reconnect = useCallback(() => {
    reconnectAttemptRef.current = 0;
    setLastError(null);
    setConnectNonce((n) => n + 1);
  }, []);

  const sendOrbState = useCallback(
    (status: OrbState, thought?: string) => {
      const fallbackThoughts: Record<OrbState, string> = {
        idle: 'Core online. Standing by for voice or FastAPI stream.',
        listening: 'Acoustic channel open. Capturing operator speech...',
        thinking: 'Running multi-step reasoning graph across active tools.',
        speaking: 'Synthesizing voice response with live envelope modulation.',
      };
      audioLevelRef.current =
        status === 'speaking' ? 0.72 : status === 'listening' ? 0.45 : 0.08;
      setHudState((prev) => ({
        ...prev,
        orbState: status,
        thought: thought ?? fallbackThoughts[status],
        lastUpdatedAt: Date.now(),
      }));
      transmit({ type: 'set_status', status, thought });
    },
    [transmit],
  );

  const sendCommand = useCallback(
    (command: string) => {
      const trimmed = command.trim();
      if (!trimmed) {
        return;
      }
      transmit({ type: 'dispatch_command', command: trimmed });
    },
    [transmit],
  );

  const sendMute = useCallback(
    (muted: boolean) => {
      setHudState((prev) => ({
        ...prev,
        muted,
        lastUpdatedAt: Date.now(),
      }));
      transmit({ type: 'set_mute', muted });
    },
    [transmit],
  );

  const sendApprovalDecision = useCallback(
    (step: PlanStep, approved: boolean) => {
      const payload = buildApprovalPayload(step, approved, Date.now());
      const nextStep: PlanStep = {
        ...step,
        status: approved ? 'executing' : 'rejected',
        updated_at: payload.decided_at,
      };
      setHudState((prev) =>
        applyHudEvent(
          prev,
          {
            type: 'step_update',
            step: nextStep,
            thought: approved
              ? `Approval sent to ${payload.target} for ${step.tool}.`
              : `Rejected ${step.tool} before reaching ${payload.target}.`,
          },
          payload.decided_at,
        ),
      );
      transmit(payload as unknown as Record<string, unknown>);
    },
    [transmit],
  );

  const sendRawJson = useCallback(
    (raw: string): { ok: boolean; error?: string } => {
      let parsed: unknown;
      try {
        parsed = JSON.parse(raw);
      } catch {
        return { ok: false, error: 'Payload is not valid JSON.' };
      }
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        return { ok: false, error: 'JSON payload must be an object.' };
      }
      const msg = parseIncomingMessage(raw, Date.now());
      if (msg) {
        if (msg.type === 'audio') {
          audioLevelRef.current = msg.audio_level;
        }
        setHudState((prev) => applyHudEvent(prev, msg, Date.now(), raw));
      }
      transmit({ type: 'inject_payload', payload: parsed });
      return { ok: true };
    },
    [transmit],
  );

  const dismissNotification = useCallback((id: string) => {
    setHudState((prev) => ({
      ...prev,
      notifications: prev.notifications.map((item) =>
        item.id === id ? { ...item, dismissed: true } : item,
      ),
    }));
  }, []);

  const clearNotifications = useCallback(() => {
    setHudState((prev) => ({
      ...prev,
      notifications: [],
    }));
    transmit({ type: 'clear_notifications' });
  }, [transmit]);

  const setApprovalMinimized = useCallback((minimized: boolean) => {
    setHudState((prev) => ({
      ...prev,
      approvalMinimized: minimized,
    }));
  }, []);

  const restoreApprovalGate = useCallback(() => {
    setHudState((prev) => ({
      ...prev,
      approvalMinimized: false,
    }));
  }, []);

  return {
    hudState,
    connectionState,
    endpoint,
    defaultEndpoint,
    latencyMs,
    lastError,
    audioLevelRef,
    setEndpoint,
    resetEndpoint,
    reconnect,
    sendOrbState,
    sendCommand,
    sendMute,
    sendApprovalDecision,
    sendRawJson,
    dismissNotification,
    clearNotifications,
    setApprovalMinimized,
    restoreApprovalGate,
  };
}
