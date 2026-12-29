import { memo, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { ShieldAlert, Minimize2, Check, X } from 'lucide-react';
import type { PlanStep } from '../types/jarvis';

interface SafetyGateModalProps {
  step: PlanStep | null;
  queueCount: number;
  minimized: boolean;
  onApprove: (step: PlanStep) => void;
  onReject: (step: PlanStep) => void;
  onMinimize: () => void;
}

export const SafetyGateModal = memo(function SafetyGateModal({
  step,
  queueCount,
  minimized,
  onApprove,
  onReject,
  onMinimize,
}: SafetyGateModalProps) {
  const isOpen = Boolean(step && !minimized);

  useEffect(() => {
    if (!isOpen) {
      return;
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onMinimize();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onMinimize]);

  return (
    <AnimatePresence>
      {isOpen && step && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-labelledby="safety-gate-title"
          aria-describedby="safety-gate-description"
          data-testid="safety-gate-modal"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.94, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 8 }}
            transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
            className="hud-glass-elevated relative w-full max-w-xl overflow-hidden rounded-2xl border border-[#FF9900]/45 shadow-[0_0_60px_-14px_rgba(255,153,0,0.45)]"
          >
            {/* Header */}
            <div className="flex items-start justify-between gap-4 border-b border-white/10 px-6 py-4">
              <div className="flex items-start gap-3">
                <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#FF9900]/40 bg-[#FF9900]/15 text-[#FFD700]">
                  <ShieldAlert className="h-5 w-5" aria-hidden="true" />
                </div>
                <div>
                  <h2
                    id="safety-gate-title"
                    className="text-lg font-semibold text-white"
                    style={{ fontFamily: 'var(--font-display)' }}
                  >
                    Approval Required
                  </h2>
                  <p className="mt-0.5 font-mono text-xs text-white/60">
                    Target: {step.target || 'hands.py'} · Risk: {step.risk_level}
                    {queueCount > 1 ? ` · 1 of ${queueCount} queued` : ''}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onMinimize}
                aria-label="Minimize approval dialog to inspect status table"
                className="rounded-lg p-2 text-white/55 transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-2 focus-visible:outline-[#FF9900]"
              >
                <Minimize2 className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            {/* Body */}
            <div className="px-6 py-5">
              <p
                id="safety-gate-description"
                className="text-sm leading-relaxed text-white/85"
              >
                {step.reason ??
                  `This BrainPlan step requests approval before sending an execution command to ${step.target || 'hands.py'}.`}
              </p>

              <dl className="mt-4 grid grid-cols-1 gap-3 border-y border-white/10 py-3.5 sm:grid-cols-2">
                <div>
                  <dt className="font-mono text-[11px] text-white/45">Tool</dt>
                  <dd className="mt-0.5 font-mono text-xs font-medium text-[#FF9900]">
                    {step.tool}
                  </dd>
                </div>
                <div>
                  <dt className="font-mono text-[11px] text-white/45">Plan ID</dt>
                  <dd className="mt-0.5 truncate font-mono text-xs text-white/85 tabular-nums">
                    {step.plan_id}
                  </dd>
                </div>
                <div className="sm:col-span-2">
                  <dt className="font-mono text-[11px] text-white/45">Action</dt>
                  <dd className="mt-0.5 text-sm font-medium text-white">
                    {step.action}
                  </dd>
                </div>
              </dl>

              <div className="mt-4">
                <p className="font-mono text-[11px] text-white/45">
                  Payload to be forwarded to {step.target || 'hands.py'}
                </p>
                <pre className="hud-scroll mt-1.5 max-h-40 overflow-auto rounded-xl border border-white/10 bg-black/55 p-3 font-mono text-xs leading-relaxed text-amber-100/90">
                  {JSON.stringify(step.args, null, 2)}
                </pre>
              </div>
            </div>

            {/* Actions */}
            <div className="flex flex-wrap items-center justify-end gap-3 border-t border-white/10 bg-black/30 px-6 py-4">
              <button
                type="button"
                onClick={() => onReject(step)}
                className="flex items-center gap-1.5 rounded-lg border border-rose-400/35 bg-rose-500/12 px-4 py-2 text-xs font-semibold whitespace-nowrap text-rose-200 transition-colors hover:bg-rose-500/22 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-400"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
                Reject
              </button>
              <button
                type="button"
                onClick={() => onApprove(step)}
                className="flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-[#FF9900] to-[#FFD700] px-5 py-2 text-xs font-semibold whitespace-nowrap text-black transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FFD700]"
              >
                <Check className="h-3.5 w-3.5" aria-hidden="true" />
                Approve
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
});
