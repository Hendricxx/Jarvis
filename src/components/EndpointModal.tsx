import { memo, useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { RefreshCw, RotateCcw, Send, X } from 'lucide-react';
import type { WsConnectionState } from '../types/jarvis';
import { validateWsUrl } from '../utils/hudState';

interface EndpointModalProps {
  open: boolean;
  endpoint: string;
  defaultEndpoint: string;
  connectionState: WsConnectionState;
  lastError: string | null;
  messageCount: number;
  lastRawMessage: string | null;
  onClose: () => void;
  onSaveEndpoint: (url: string) => void;
  onResetEndpoint: () => void;
  onReconnect: () => void;
  onSendRawJson: (raw: string) => { ok: boolean; error?: string };
}

const SAMPLE_STATUS_FRAME = JSON.stringify(
  {
    status: 'listening',
    thought: 'FastAPI WebSocket signal received — microphone armed.',
  },
  null,
  2,
);

const SAMPLE_APPROVAL_FRAME = JSON.stringify(
  {
    id: 'gate-demo-1',
    plan_id: 'plan-fastapi-demo',
    tool: 'shell_exec',
    action: 'Remove unused temp artifacts',
    target: 'hands.py',
    needs_approval: true,
    risk_level: 'high',
    reason: 'Modifies local filesystem via hands.py and requires sign-off.',
    args: { path: '/tmp/jarvis-cache', dry_run: false },
  },
  null,
  2,
);

export const EndpointModal = memo(function EndpointModal({
  open,
  endpoint,
  defaultEndpoint,
  connectionState,
  lastError,
  messageCount,
  lastRawMessage,
  onClose,
  onSaveEndpoint,
  onResetEndpoint,
  onReconnect,
  onSendRawJson,
}: EndpointModalProps) {
  const [urlInput, setUrlInput] = useState(endpoint);
  const [urlError, setUrlError] = useState<string | null>(null);
  const [rawInput, setRawInput] = useState(SAMPLE_STATUS_FRAME);
  const [rawFeedback, setRawFeedback] = useState<{
    ok: boolean;
    text: string;
  } | null>(null);

  useEffect(() => {
    if (open) {
      setUrlInput(endpoint);
      setUrlError(null);
      setRawFeedback(null);
    }
  }, [open, endpoint]);

  useEffect(() => {
    if (!open) {
      return;
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const handleSave = (event: React.FormEvent) => {
    event.preventDefault();
    const check = validateWsUrl(urlInput);
    if (!check.valid || !check.normalized) {
      setUrlError(check.error ?? 'Invalid URL.');
      return;
    }
    setUrlError(null);
    onSaveEndpoint(check.normalized);
  };

  const handleInject = () => {
    const res = onSendRawJson(rawInput);
    if (!res.ok) {
      setRawFeedback({ ok: false, text: res.error ?? 'Failed to send frame.' });
      return;
    }
    setRawFeedback({ ok: true, text: 'JSON frame applied and transmitted.' });
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-labelledby="endpoint-modal-title"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
          onClick={onClose}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 6 }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="hud-glass-elevated flex max-h-[88svh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-white/15"
          >
            <div className="flex items-center justify-between gap-4 border-b border-white/10 px-6 py-4">
              <div>
                <h2
                  id="endpoint-modal-title"
                  className="text-base font-semibold text-white"
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  WebSocket Endpoint &amp; Frame Tester
                </h2>
                <p className="mt-0.5 font-mono text-xs text-white/55 tabular-nums">
                  Status: {connectionState} · {messageCount} frames received
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close endpoint settings"
                className="rounded-lg p-2 text-white/55 transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-2 focus-visible:outline-[#FF9900]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="hud-scroll min-h-0 flex-1 space-y-6 overflow-y-auto px-6 py-5">
              {/* Endpoint form */}
              <form onSubmit={handleSave} className="space-y-2.5">
                <label
                  htmlFor="ws-endpoint-url"
                  className="block font-mono text-xs text-white/75"
                >
                  FastAPI WebSocket URL
                </label>
                <div className="flex flex-wrap gap-2 sm:flex-nowrap">
                  <input
                    id="ws-endpoint-url"
                    type="text"
                    value={urlInput}
                    onChange={(e) => setUrlInput(e.target.value)}
                    placeholder="ws://localhost:8000/ws"
                    className="h-10 min-w-0 flex-1 rounded-lg border border-white/15 bg-black/50 px-3 font-mono text-xs text-white placeholder:text-white/35 focus:border-[#FF9900]/60 focus:outline-none"
                  />
                  <button
                    type="submit"
                    className="h-10 shrink-0 rounded-lg bg-[#FF9900] px-4 text-xs font-semibold whitespace-nowrap text-black transition-colors hover:bg-[#FFD700] focus-visible:outline-2 focus-visible:outline-[#FFD700]"
                  >
                    Connect
                  </button>
                </div>
                {urlError && (
                  <p className="font-mono text-xs text-rose-300">{urlError}</p>
                )}
                {lastError && !urlError && (
                  <p className="font-mono text-xs text-[#FFD700]">{lastError}</p>
                )}
                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <button
                    type="button"
                    onClick={onReconnect}
                    className="flex items-center gap-1.5 font-mono text-xs text-white/65 transition-colors hover:text-white"
                  >
                    <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                    Reconnect
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setUrlInput(defaultEndpoint);
                      setUrlError(null);
                      onResetEndpoint();
                    }}
                    className="flex items-center gap-1.5 font-mono text-xs text-white/65 transition-colors hover:text-[#FFD700]"
                  >
                    <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                    Use built-in /ws relay
                  </button>
                </div>
              </form>

              {/* Raw JSON frame injector */}
              <div className="border-t border-white/10 pt-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label
                    htmlFor="ws-json-injector"
                    className="font-mono text-xs text-white/75"
                  >
                    Send JSON frame (matches FastAPI schema)
                  </label>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setRawInput(SAMPLE_STATUS_FRAME);
                        setRawFeedback(null);
                      }}
                      className="rounded border border-white/10 px-2 py-1 font-mono text-[11px] text-white/65 hover:border-white/25 hover:text-white"
                    >
                      Status sample
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setRawInput(SAMPLE_APPROVAL_FRAME);
                        setRawFeedback(null);
                      }}
                      className="rounded border border-[#FF9900]/30 px-2 py-1 font-mono text-[11px] text-[#FFD700] hover:bg-[#FF9900]/15"
                    >
                      Approval sample
                    </button>
                  </div>
                </div>

                <textarea
                  id="ws-json-injector"
                  rows={7}
                  value={rawInput}
                  onChange={(e) => setRawInput(e.target.value)}
                  className="hud-scroll mt-2 w-full rounded-xl border border-white/12 bg-black/55 p-3 font-mono text-xs leading-relaxed text-amber-100/90 focus:border-[#FF9900]/60 focus:outline-none"
                />

                <div className="mt-2.5 flex flex-wrap items-center justify-between gap-3">
                  <span
                    className={`font-mono text-xs ${
                      rawFeedback
                        ? rawFeedback.ok
                          ? 'text-emerald-300'
                          : 'text-rose-300'
                        : 'text-white/45'
                    }`}
                  >
                    {rawFeedback
                      ? rawFeedback.text
                      : 'Supports status, thought, BrainPlan, and needs_approval=true.'}
                  </span>
                  <button
                    type="button"
                    onClick={handleInject}
                    className="flex items-center gap-1.5 rounded-lg border border-[#FF9900]/50 bg-[#FF9900]/15 px-3.5 py-1.5 text-xs font-medium whitespace-nowrap text-[#FFD700] transition-colors hover:bg-[#FF9900]/25 focus-visible:outline-2 focus-visible:outline-[#FF9900]"
                  >
                    <Send className="h-3.5 w-3.5" aria-hidden="true" />
                    Send frame
                  </button>
                </div>
              </div>

              {/* Last received message */}
              {lastRawMessage && (
                <div className="border-t border-white/10 pt-4">
                  <p className="font-mono text-[11px] text-white/45">
                    Last received frame
                  </p>
                  <pre className="hud-scroll mt-1.5 max-h-28 overflow-auto rounded-lg border border-white/10 bg-black/45 p-2.5 font-mono text-[11px] text-white/70">
                    {lastRawMessage}
                  </pre>
                </div>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
});
