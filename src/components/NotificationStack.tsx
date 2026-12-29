import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { AlertTriangle, CheckCircle2, Info, X, XCircle } from 'lucide-react';
import type { NotificationEntry } from '../types/jarvis';
import { formatClockTime } from '../utils/hudState';

interface NotificationStackProps {
  notifications: NotificationEntry[];
  onDismiss: (id: string) => void;
}

const LEVEL_META = {
  success: {
    Icon: CheckCircle2,
    accent: 'text-emerald-300',
    border: 'border-emerald-400/25',
  },
  warning: {
    Icon: AlertTriangle,
    accent: 'text-[#FFD700]',
    border: 'border-[#FF9900]/35',
  },
  error: {
    Icon: XCircle,
    accent: 'text-rose-300',
    border: 'border-rose-400/35',
  },
  info: {
    Icon: Info,
    accent: 'text-cyan-300',
    border: 'border-white/15',
  },
} as const;

const TOAST_TTL_MS = 5000;

export const NotificationStack = memo(function NotificationStack({
  notifications,
  onDismiss,
}: NotificationStackProps) {
  const [hovered, setHovered] = useState(false);
  const timersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());

  const visible = useMemo(
    () => notifications.filter((item) => !item.dismissed).slice(0, 3),
    [notifications],
  );

  useEffect(() => {
    if (hovered) {
      for (const timer of timersRef.current.values()) {
        clearTimeout(timer);
      }
      timersRef.current.clear();
      return;
    }

    for (const item of visible) {
      if (!timersRef.current.has(item.id)) {
        const timer = setTimeout(() => {
          timersRef.current.delete(item.id);
          onDismiss(item.id);
        }, TOAST_TTL_MS);
        timersRef.current.set(item.id, timer);
      }
    }

    return () => {
      for (const [id, timer] of timersRef.current.entries()) {
        if (!visible.some((item) => item.id === id)) {
          clearTimeout(timer);
          timersRef.current.delete(id);
        }
      }
    };
  }, [visible, hovered, onDismiss]);

  useEffect(() => {
    return () => {
      for (const timer of timersRef.current.values()) {
        clearTimeout(timer);
      }
      timersRef.current.clear();
    };
  }, []);

  if (visible.length === 0) {
    return null;
  }

  return (
    <div
      aria-live="polite"
      aria-label="Event notifications"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      className="pointer-events-none fixed right-4 bottom-32 z-30 flex w-[min(360px,calc(100vw-2rem))] flex-col gap-2 sm:top-16 sm:right-6 sm:bottom-auto"
    >
      <AnimatePresence initial={false}>
        {visible.map((entry, idx) => {
          const meta = LEVEL_META[entry.level];
          const Icon = meta.Icon;
          return (
            <motion.div
              key={entry.id}
              layout
              initial={{ opacity: 0, x: 28, scale: 0.96 }}
              animate={{ opacity: 1, x: 0, scale: 1 }}
              exit={{ opacity: 0, x: 24, scale: 0.96 }}
              transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
              className={`hud-glass pointer-events-auto items-start gap-3 rounded-xl border px-3.5 py-2.5 ${meta.border} ${
                idx > 0 ? 'hidden sm:flex' : 'flex'
              }`}
            >
              <Icon
                className={`mt-0.5 h-4 w-4 shrink-0 ${meta.accent}`}
                aria-hidden="true"
              />
              <div className="min-w-0 flex-1">
                <div className="flex items-baseline justify-between gap-2">
                  <p className="truncate text-xs font-semibold text-white">
                    {entry.title}
                  </p>
                  <span className="shrink-0 font-mono text-[10px] text-white/45 tabular-nums">
                    {formatClockTime(entry.timestamp)}
                  </span>
                </div>
                <p className="mt-0.5 font-mono text-[11px] leading-snug text-white/75">
                  {entry.message}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onDismiss(entry.id)}
                aria-label={`Dismiss notification: ${entry.title}`}
                className="rounded p-1 text-white/45 transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-2 focus-visible:outline-[#FF9900]"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
});
