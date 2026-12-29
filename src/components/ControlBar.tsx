import { memo, useState } from 'react';
import {
  Eye,
  EyeOff,
  History,
  Mic,
  MicOff,
  Send,
  Settings2,
} from 'lucide-react';
import type { OrbState, WsConnectionState } from '../types/jarvis';

interface TopControlBarProps {
  connectionState: WsConnectionState;
  latencyMs: number | null;
  unreadLogCount: number;
  onOpenEndpoint: () => void;
  onToggleLogs: () => void;
}

const CONNECTION_META: Record<
  WsConnectionState,
  { label: string; dotColor: string; textColor: string }
> = {
  connected: {
    label: 'Connected',
    dotColor: 'bg-emerald-400',
    textColor: 'text-emerald-300',
  },
  connecting: {
    label: 'Connecting',
    dotColor: 'bg-[#FF9900]',
    textColor: 'text-[#FFD700]',
  },
  reconnecting: {
    label: 'Reconnecting',
    dotColor: 'bg-[#FF9900]',
    textColor: 'text-[#FFD700]',
  },
  disconnected: {
    label: 'Disconnected',
    dotColor: 'bg-rose-400',
    textColor: 'text-rose-300',
  },
};

export const TopControlBar = memo(function TopControlBar({
  connectionState,
  latencyMs,
  unreadLogCount,
  onOpenEndpoint,
  onToggleLogs,
}: TopControlBarProps) {
  const conn = CONNECTION_META[connectionState];

  return (
    <header className="z-50 flex h-14 shrink-0 items-center justify-between gap-4 border-b border-white/10 bg-black/25 px-4 backdrop-blur-[16px] sm:gap-8 sm:px-6">
      {/* Zone 1: Single-line brand wordmark */}
      <a
        href="#top"
        className="shrink-0 text-base font-semibold tracking-wider text-white whitespace-nowrap sm:text-lg"
        style={{ fontFamily: 'var(--font-display)' }}
      >
        JARVIS Core
      </a>

      {/* Zone 2: Real live WebSocket stream status */}
      <div
        data-testid="ws-status-readout"
        className="hidden items-center gap-2 font-mono text-xs sm:flex"
      >
        <span
          aria-hidden="true"
          className={`h-1.5 w-1.5 rounded-full ${conn.dotColor}`}
        />
        <span className={conn.textColor}>{conn.label}</span>
        {connectionState === 'connected' && latencyMs !== null && (
          <>
            <span aria-hidden="true" className="text-white/25">
              ·
            </span>
            <span className="text-white/55 tabular-nums">{latencyMs} ms</span>
          </>
        )}
      </div>

      {/* Zone 3: Minimal utility controls */}
      <div className="flex shrink-0 items-center gap-2">
        <button
          type="button"
          onClick={onToggleLogs}
          aria-label="Toggle event log history"
          className="flex items-center gap-1.5 rounded-lg border border-white/10 bg-black/30 px-3 py-1.5 font-mono text-xs whitespace-nowrap text-white/75 transition-colors hover:border-white/20 hover:text-white focus-visible:outline-2 focus-visible:outline-[#FF9900]"
        >
          <History className="h-3.5 w-3.5 text-[#FF9900]" aria-hidden="true" />
          <span className="hidden sm:inline">Logs</span>
          {unreadLogCount > 0 && (
            <span className="font-mono text-[11px] text-white/55 tabular-nums">
              ({unreadLogCount})
            </span>
          )}
        </button>
        <button
          type="button"
          onClick={onOpenEndpoint}
          aria-label="Configure WebSocket endpoint"
          className="flex items-center gap-1.5 rounded-lg border border-white/10 bg-black/30 px-3 py-1.5 font-mono text-xs whitespace-nowrap text-white/75 transition-colors hover:border-[#FF9900]/40 hover:text-[#FFD700] focus-visible:outline-2 focus-visible:outline-[#FF9900]"
        >
          <Settings2 className="h-3.5 w-3.5 text-[#FF9900]" aria-hidden="true" />
          <span>Endpoint</span>
        </button>
      </div>
    </header>
  );
});

interface BottomControlBarProps {
  orbState: OrbState;
  muted: boolean;
  hudVisible: boolean;
  onSelectState: (state: OrbState) => void;
  onToggleMute: () => void;
  onToggleHud: () => void;
  onDispatchCommand: (command: string) => void;
}

const STATES: { id: OrbState; label: string }[] = [
  { id: 'idle', label: 'Idle' },
  { id: 'listening', label: 'Listening' },
  { id: 'thinking', label: 'Thinking' },
  { id: 'speaking', label: 'Speaking' },
];

export const BottomControlBar = memo(function BottomControlBar({
  orbState,
  muted,
  hudVisible,
  onSelectState,
  onToggleMute,
  onToggleHud,
  onDispatchCommand,
}: BottomControlBarProps) {
  const [command, setCommand] = useState('');

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    const target =
      command.trim() || 'Clean stale build cache and deploy patch';
    onDispatchCommand(target);
    setCommand('');
  };

  return (
    <footer className="z-50 shrink-0 px-3 pb-3 pt-1 sm:px-6 sm:pb-4">
      <div className="hud-glass mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-2 rounded-2xl px-3 py-2 sm:flex-nowrap sm:gap-3 sm:px-4">
        {/* Left: Mute & State Switcher */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onToggleMute}
            aria-label={muted ? 'Unmute microphone' : 'Mute microphone'}
            aria-pressed={muted}
            className={`flex h-9 items-center gap-1.5 rounded-lg border px-3 font-mono text-xs whitespace-nowrap shrink-0 transition-colors focus-visible:outline-2 focus-visible:outline-[#FF9900] ${
              muted
                ? 'border-rose-400/40 bg-rose-500/15 text-rose-200'
                : 'border-white/10 bg-black/30 text-white/80 hover:border-white/25 hover:text-white'
            }`}
          >
            {muted ? (
              <MicOff className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <Mic className="h-3.5 w-3.5 text-[#FF9900]" aria-hidden="true" />
            )}
            <span className="hidden md:inline">{muted ? 'Muted' : 'Mute'}</span>
          </button>

          <div
            role="group"
            aria-label="Orb state selector"
            className="flex items-center gap-0.5 rounded-lg border border-white/10 bg-black/30 p-0.5"
          >
            {STATES.map((item) => {
              const active = orbState === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => onSelectState(item.id)}
                  className={`rounded-md px-2 py-1.5 font-mono text-[11px] whitespace-nowrap shrink-0 transition-colors sm:px-2.5 sm:text-xs focus-visible:outline-2 focus-visible:outline-[#FF9900] ${
                    active
                      ? item.id === 'listening'
                        ? 'bg-cyan-500/25 text-cyan-200'
                        : 'bg-[#FF9900]/25 text-[#FFD700]'
                      : 'text-white/55 hover:bg-white/5 hover:text-white'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Middle: Dispatch command / BrainPlan form */}
        <form
          onSubmit={handleSubmit}
          className="order-3 flex w-full min-w-0 flex-1 items-center gap-2 sm:order-none sm:w-auto"
        >
          <label htmlFor="jarvis-command-input" className="sr-only">
            Command to send over WebSocket
          </label>
          <input
            id="jarvis-command-input"
            type="text"
            value={command}
            onChange={(e) => setCommand(e.target.value)}
            placeholder="Send command to BrainPlan..."
            className="h-9 min-w-0 flex-1 rounded-lg border border-white/10 bg-black/40 px-3 font-mono text-xs text-white placeholder:text-white/40 focus:border-[#FF9900]/60 focus:outline-none"
          />
          <button
            type="submit"
            className="flex h-9 shrink-0 items-center gap-1.5 rounded-lg bg-gradient-to-r from-[#FF9900] to-[#FFD700] px-3.5 text-xs font-semibold whitespace-nowrap text-black transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FFD700]"
          >
            <Send className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Run plan</span>
          </button>
        </form>

        {/* Right: Toggle HUD visibility */}
        <button
          type="button"
          onClick={onToggleHud}
          aria-label={hudVisible ? 'Hide HUD panels' : 'Show HUD panels'}
          aria-pressed={!hudVisible}
          className="flex h-9 shrink-0 items-center gap-1.5 rounded-lg border border-white/10 bg-black/30 px-3 font-mono text-xs whitespace-nowrap text-white/80 transition-colors hover:border-[#FF9900]/40 hover:text-[#FFD700] focus-visible:outline-2 focus-visible:outline-[#FF9900]"
        >
          {hudVisible ? (
            <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
          ) : (
            <Eye className="h-3.5 w-3.5 text-[#FF9900]" aria-hidden="true" />
          )}
          <span className="hidden lg:inline">
            {hudVisible ? 'Hide HUD' : 'Show HUD'}
          </span>
        </button>
      </div>
    </footer>
  );
});
