import { memo, useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { ChevronDown, ChevronUp, ShieldAlert } from 'lucide-react';
import type { BrainPlan, PlanStep, StepFilter } from '../types/jarvis';
import {
  filterSteps,
  formatClockTime,
  formatStepStatusLabel,
} from '../utils/hudState';

interface StatusTableProps {
  activePlan: BrainPlan | null;
  steps: PlanStep[];
  pendingApprovalCount: number;
  onReviewApproval: () => void;
  onTriggerSamplePlan: () => void;
}

const FILTER_OPTIONS: { id: StepFilter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'active', label: 'Active' },
  { id: 'approval', label: 'Approval' },
  { id: 'done', label: 'Done' },
];

export const StatusTable = memo(function StatusTable({
  activePlan,
  steps,
  pendingApprovalCount,
  onReviewApproval,
  onTriggerSamplePlan,
}: StatusTableProps) {
  const [filter, setFilter] = useState<StepFilter>('all');
  const [expandedStepId, setExpandedStepId] = useState<string | null>(null);

  const visibleSteps = useMemo(
    () => filterSteps(steps, filter),
    [steps, filter],
  );

  const completedCount = useMemo(
    () => steps.filter((s) => s.status === 'completed').length,
    [steps],
  );

  return (
    <motion.aside
      aria-label="Live Tool Status Table"
      initial={{ opacity: 0, x: 24 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: 24 }}
      transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
      className="hud-glass z-20 flex min-h-[210px] w-full flex-1 flex-col overflow-hidden rounded-2xl lg:h-[min(60svh,540px)] lg:w-[460px] lg:flex-none xl:w-[500px]"
    >
      {/* Header */}
      <div className="flex items-start justify-between gap-4 border-b border-white/10 px-5 py-4">
        <div className="min-w-0">
          <h2
            className="text-base font-semibold tracking-wide text-white"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            Action Stream
          </h2>
          <p className="mt-0.5 truncate font-mono text-xs text-white/60 tabular-nums">
            {steps.length} tracked · {completedCount} completed
            {activePlan ? ` · ${activePlan.command}` : ''}
          </p>
        </div>

        {pendingApprovalCount > 0 && (
          <button
            type="button"
            onClick={onReviewApproval}
            className="flex shrink-0 items-center gap-1.5 rounded-lg border border-[#FF9900]/50 bg-[#FF9900]/15 px-3 py-1.5 font-mono text-xs font-medium whitespace-nowrap text-[#FFD700] transition-colors hover:bg-[#FF9900]/25 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FF9900]"
          >
            <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
            Review ({pendingApprovalCount})
          </button>
        )}
      </div>

      {/* Interactive segmented filter tabs */}
      <div
        role="tablist"
        aria-label="Filter plan steps"
        className="flex items-center gap-1 border-b border-white/10 bg-black/20 px-4 py-2"
      >
        {FILTER_OPTIONS.map((opt) => {
          const active = filter === opt.id;
          const count =
            opt.id === 'approval' ? pendingApprovalCount : undefined;
          return (
            <button
              key={opt.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setFilter(opt.id)}
              className={`rounded-md px-3 py-1.5 font-mono text-xs whitespace-nowrap shrink-0 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FF9900] ${
                active
                  ? 'bg-[#FF9900]/20 text-[#FFD700]'
                  : 'text-white/60 hover:bg-white/5 hover:text-white'
              }`}
            >
              {opt.label}
              {count && count > 0 ? ` (${count})` : ''}
            </button>
          );
        })}
      </div>

      {/* Column header row */}
      <div className="grid grid-cols-[minmax(0,1.55fr)_minmax(0,0.8fr)_auto] gap-3 border-b border-white/10 px-5 py-2 font-mono text-[11px] tracking-wide text-white/45">
        <span>Tool &amp; action</span>
        <span>Status</span>
        <span className="text-right">Time</span>
      </div>

      {/* Scrollable rows within fixed glass card height */}
      <div className="hud-scroll min-h-0 flex-1 overflow-y-auto">
        {visibleSteps.length === 0 ? (
          <div className="flex h-full min-h-[160px] flex-col items-center justify-center px-6 py-8 text-center">
            <p className="text-sm text-white/75">
              {filter === 'all'
                ? 'No actions received from the WebSocket stream yet.'
                : `No steps match the "${filter}" filter.`}
            </p>
            <p className="mt-1 font-mono text-xs text-white/50">
              {filter === 'all'
                ? 'Dispatch a command below to watch a live BrainPlan execute.'
                : 'Switch back to All to inspect every recorded step.'}
            </p>
            {filter === 'all' && (
              <button
                type="button"
                onClick={onTriggerSamplePlan}
                className="mt-4 rounded-lg border border-[#FF9900]/45 bg-[#FF9900]/12 px-4 py-2 text-xs font-medium whitespace-nowrap text-[#FFD700] transition-colors hover:bg-[#FF9900]/22 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FF9900]"
              >
                Run sample plan
              </button>
            )}
          </div>
        ) : (
          <ul className="divide-y divide-white/8" data-testid="status-table-list">
            <AnimatePresence initial={false}>
              {visibleSteps.map((step) => {
                const statusMeta = formatStepStatusLabel(step.status);
                const isExpanded = expandedStepId === step.id;
                const statusColor =
                  step.status === 'awaiting_approval'
                    ? 'text-[#FFD700]'
                    : step.status === 'executing'
                      ? 'text-cyan-300'
                      : step.status === 'completed'
                        ? 'text-emerald-300'
                        : step.status === 'rejected' || step.status === 'failed'
                          ? 'text-rose-300'
                          : 'text-white/60';

                return (
                  <motion.li
                    key={step.id}
                    layout
                    initial={{ opacity: 0, y: -6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.22 }}
                    className="group"
                  >
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedStepId(isExpanded ? null : step.id)
                      }
                      aria-expanded={isExpanded}
                      className="grid w-full grid-cols-[minmax(0,1.55fr)_minmax(0,0.8fr)_auto] items-center gap-3 px-5 py-3 text-left transition-colors hover:bg-white/[0.04] focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-[#FF9900]"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 font-mono text-xs text-white">
                          <span className="truncate font-medium text-[#FF9900]">
                            {step.tool}
                          </span>
                          <span aria-hidden="true" className="text-white/25">
                            ·
                          </span>
                          <span className="truncate text-white/55">
                            {step.target}
                          </span>
                        </div>
                        <p className="mt-0.5 truncate text-xs text-white/80">
                          {step.action}
                        </p>
                      </div>

                      <div
                        className={`flex min-w-0 items-center gap-1.5 font-mono text-xs ${statusColor}`}
                      >
                        <span aria-hidden="true">{statusMeta.glyph}</span>
                        <span className="truncate">{statusMeta.label}</span>
                      </div>

                      <div className="flex items-center gap-1.5 font-mono text-[11px] text-white/55 tabular-nums">
                        <span>{formatClockTime(step.updated_at)}</span>
                        {isExpanded ? (
                          <ChevronUp
                            className="h-3.5 w-3.5 text-white/40"
                            aria-hidden="true"
                          />
                        ) : (
                          <ChevronDown
                            className="h-3.5 w-3.5 text-white/40"
                            aria-hidden="true"
                          />
                        )}
                      </div>
                    </button>

                    <AnimatePresence initial={false}>
                      {isExpanded && (
                        <motion.div
                          initial={{ opacity: 0, height: 0 }}
                          animate={{ opacity: 1, height: 'auto' }}
                          exit={{ opacity: 0, height: 0 }}
                          transition={{ duration: 0.18 }}
                          className="overflow-hidden border-t border-white/8 bg-black/30 px-5 py-3"
                        >
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 font-mono text-[11px] text-white/55">
                            <span>Plan: {step.plan_id}</span>
                            <span aria-hidden="true">·</span>
                            <span>Risk: {step.risk_level}</span>
                            {step.duration_ms !== undefined && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="tabular-nums">
                                  {step.duration_ms} ms
                                </span>
                              </>
                            )}
                          </div>
                          {step.output && (
                            <p className="mt-2 font-mono text-xs text-white/85">
                              {step.output}
                            </p>
                          )}
                          {Object.keys(step.args).length > 0 && (
                            <pre className="hud-scroll mt-2 max-h-28 overflow-auto rounded-lg border border-white/10 bg-black/50 p-2.5 font-mono text-[11px] leading-relaxed text-amber-100/85">
                              {JSON.stringify(step.args, null, 2)}
                            </pre>
                          )}
                          {step.needs_approval &&
                            step.status === 'awaiting_approval' && (
                              <button
                                type="button"
                                onClick={onReviewApproval}
                                className="mt-3 rounded-lg bg-[#FF9900] px-3 py-1.5 text-xs font-semibold text-black transition-colors hover:bg-[#FFD700] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FFD700]"
                              >
                                Open safety gate
                              </button>
                            )}
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </motion.li>
                );
              })}
            </AnimatePresence>
          </ul>
        )}
      </div>
    </motion.aside>
  );
});
