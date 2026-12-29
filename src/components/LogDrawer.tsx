import { memo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Trash2, X } from 'lucide-react';
import type { NotificationEntry } from '../types/jarvis';
import { formatClockTime } from '../utils/hudState';

interface LogDrawerProps {
  open: boolean;
  notifications: NotificationEntry[];
  onClose: () => void;
  onClear: () => void;
}

export const LogDrawer = memo(function LogDrawer({
  open,
  notifications,
  onClose,
  onClear,
}: LogDrawerProps) {
  return (
    <AnimatePresence>
      {open && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-label="Event log history"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          className="fixed inset-0 z-50 flex justify-end bg-black/45 backdrop-blur-[2px]"
          onClick={onClose}
        >
          <motion.div
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="hud-glass-elevated flex h-full w-full max-w-md flex-col border-l border-white/12"
          >
            <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
              <div>
                <h2
                  className="text-base font-semibold text-white"
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  Event Log
                </h2>
                <p className="font-mono text-xs text-white/55 tabular-nums">
                  {notifications.length} recorded
                </p>
              </div>
              <div className="flex items-center gap-2">
                {notifications.length > 0 && (
                  <button
                    type="button"
                    onClick={onClear}
                    aria-label="Clear event log"
                    className="flex items-center gap-1 rounded-lg border border-white/10 px-2.5 py-1.5 font-mono text-xs text-white/65 transition-colors hover:border-rose-400/40 hover:text-rose-200"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    Clear
                  </button>
                )}
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close event log"
                  className="rounded-lg p-1.5 text-white/60 transition-colors hover:bg-white/10 hover:text-white"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </div>

            <div className="hud-scroll min-h-0 flex-1 overflow-y-auto px-5 py-3">
              {notifications.length === 0 ? (
                <p className="py-10 text-center font-mono text-xs text-white/50">
                  No logged events yet.
                </p>
              ) : (
                <ul className="divide-y divide-white/8">
                  {notifications.map((entry) => {
                    const tone =
                      entry.level === 'success'
                        ? 'text-emerald-300'
                        : entry.level === 'warning'
                          ? 'text-[#FFD700]'
                          : entry.level === 'error'
                            ? 'text-rose-300'
                            : 'text-cyan-300';
                    return (
                      <li key={entry.id} className="py-3">
                        <div className="flex items-baseline justify-between gap-2">
                          <span className={`font-mono text-xs font-medium ${tone}`}>
                            {entry.title}
                          </span>
                          <span className="font-mono text-[11px] text-white/45 tabular-nums">
                            {formatClockTime(entry.timestamp)}
                          </span>
                        </div>
                        <p className="mt-1 font-mono text-xs leading-relaxed text-white/70">
                          {entry.message}
                        </p>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
});
