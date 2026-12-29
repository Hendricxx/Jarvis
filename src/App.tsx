/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useMemo, useState } from 'react';
import { AnimatePresence } from 'framer-motion';
import { BackgroundField } from './components/BackgroundField';
import { CoreOrb } from './components/CoreOrb';
import { StatusTable } from './components/StatusTable';
import { NotificationStack } from './components/NotificationStack';
import { SafetyGateModal } from './components/SafetyGateModal';
import {
  BottomControlBar,
  TopControlBar,
} from './components/ControlBar';
import { EndpointModal } from './components/EndpointModal';
import { LogDrawer } from './components/LogDrawer';
import { useJarvisSocket } from './hooks/useJarvisSocket';
import type { PlanStep } from './types/jarvis';

export default function App() {
  const socket = useJarvisSocket();
  const [hudVisible, setHudVisible] = useState(true);
  const [endpointOpen, setEndpointOpen] = useState(false);
  const [logsOpen, setLogsOpen] = useState(false);

  const {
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
  } = socket;

  const activeApprovalStep = useMemo<PlanStep | null>(
    () => hudState.pendingApprovalQueue[0] ?? null,
    [hudState.pendingApprovalQueue],
  );

  const handleToggleMute = useCallback(() => {
    sendMute(!hudState.muted);
  }, [hudState.muted, sendMute]);

  const handleToggleHud = useCallback(() => {
    setHudVisible((prev) => !prev);
  }, []);

  const handleApproveStep = useCallback(
    (step: PlanStep) => {
      sendApprovalDecision(step, true);
    },
    [sendApprovalDecision],
  );

  const handleRejectStep = useCallback(
    (step: PlanStep) => {
      sendApprovalDecision(step, false);
    },
    [sendApprovalDecision],
  );

  const handleMinimizeGate = useCallback(() => {
    setApprovalMinimized(true);
  }, [setApprovalMinimized]);

  const handleTriggerSamplePlan = useCallback(() => {
    sendCommand('Clean stale build cache and deploy patch');
  }, [sendCommand]);

  const handleOpenEndpoint = useCallback(() => {
    setEndpointOpen(true);
  }, []);

  const handleCloseEndpoint = useCallback(() => {
    setEndpointOpen(false);
  }, []);

  const handleToggleLogs = useCallback(() => {
    setLogsOpen((prev) => !prev);
  }, []);

  const handleCloseLogs = useCallback(() => {
    setLogsOpen(false);
  }, []);

  return (
    <div
      id="top"
      data-orb-state={hudState.orbState}
      data-connection={connectionState}
      className="relative flex h-[100svh] w-[100svw] flex-col overflow-hidden bg-[#050403] text-white"
    >
      {/* Z-0: Ambient animated mesh gradient & subtle grain overlay */}
      <BackgroundField orbState={hudState.orbState} />

      {/* Z-50: Fixed top control bar */}
      <TopControlBar
        connectionState={connectionState}
        latencyMs={latencyMs}
        unreadLogCount={hudState.notifications.length}
        onOpenEndpoint={handleOpenEndpoint}
        onToggleLogs={handleToggleLogs}
      />

      {/* Z-10 & Z-20: Primary stage locked to viewport height with zero scrollbars */}
      <main className="relative z-10 flex min-h-0 flex-1 flex-col items-center justify-center gap-4 overflow-hidden px-4 py-3 sm:px-6 lg:flex-row lg:items-center lg:justify-center lg:gap-10 lg:px-10">
        <CoreOrb
          orbState={hudState.orbState}
          thought={hudState.thought}
          muted={hudState.muted}
          audioLevelRef={audioLevelRef}
          hudVisible={hudVisible}
          onSelectState={sendOrbState}
        />

        <AnimatePresence>
          {hudVisible && (
            <StatusTable
              activePlan={hudState.activePlan}
              steps={hudState.steps}
              pendingApprovalCount={hudState.pendingApprovalQueue.length}
              onReviewApproval={restoreApprovalGate}
              onTriggerSamplePlan={handleTriggerSamplePlan}
            />
          )}
        </AnimatePresence>
      </main>

      {/* Z-50: Fixed bottom tactile control bar */}
      <BottomControlBar
        orbState={hudState.orbState}
        muted={hudState.muted}
        hudVisible={hudVisible}
        onSelectState={sendOrbState}
        onToggleMute={handleToggleMute}
        onToggleHud={handleToggleHud}
        onDispatchCommand={sendCommand}
      />

      {/* Z-30: Top-right notification toast stack */}
      <NotificationStack
        notifications={hudState.notifications}
        onDismiss={dismissNotification}
      />

      {/* Z-50: Safety Gate modal intercepting needs_approval=true steps */}
      <SafetyGateModal
        step={activeApprovalStep}
        queueCount={hudState.pendingApprovalQueue.length}
        minimized={hudState.approvalMinimized}
        onApprove={handleApproveStep}
        onReject={handleRejectStep}
        onMinimize={handleMinimizeGate}
      />

      {/* WebSocket Endpoint & FastAPI JSON Frame Tester modal */}
      <EndpointModal
        open={endpointOpen}
        endpoint={endpoint}
        defaultEndpoint={defaultEndpoint}
        connectionState={connectionState}
        lastError={lastError}
        messageCount={hudState.messageCount}
        lastRawMessage={hudState.lastRawMessage}
        onClose={handleCloseEndpoint}
        onSaveEndpoint={setEndpoint}
        onResetEndpoint={resetEndpoint}
        onReconnect={reconnect}
        onSendRawJson={sendRawJson}
      />

      {/* Event log history drawer */}
      <LogDrawer
        open={logsOpen}
        notifications={hudState.notifications}
        onClose={handleCloseLogs}
        onClear={clearNotifications}
      />
    </div>
  );
}
