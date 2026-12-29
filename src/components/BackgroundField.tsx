import { memo } from 'react';
import { motion } from 'framer-motion';
import type { OrbState } from '../types/jarvis';

interface BackgroundFieldProps {
  orbState: OrbState;
}

export const BackgroundField = memo(function BackgroundField({
  orbState,
}: BackgroundFieldProps) {
  const isListening = orbState === 'listening';
  const isThinking = orbState === 'thinking';
  const isSpeaking = orbState === 'speaking';

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden bg-[#050403]"
    >
      {/* Subtle architectural core ambience from user-supplied asset */}
      <motion.img
        src="/assets/aistudio/images_119ba5b2.jpg"
        alt=""
        referrerPolicy="no-referrer"
        className="absolute inset-0 h-full w-full object-cover object-center mix-blend-screen"
        animate={{
          opacity: isListening ? 0.03 : isThinking ? 0.09 : isSpeaking ? 0.08 : 0.055,
          scale: isThinking ? 1.04 : 1,
        }}
        transition={{ duration: 0.9, ease: [0.16, 1, 0.3, 1] }}
      />

      {/* Primary radial mesh gradient reacting to orb state */}
      <motion.div
        className="absolute inset-0"
        animate={{
          background: isListening
            ? 'radial-gradient(circle at 38% 48%, rgba(6, 182, 212, 0.22) 0%, rgba(37, 99, 235, 0.08) 32%, rgba(5, 4, 3, 0) 68%)'
            : isThinking
              ? 'radial-gradient(circle at 38% 48%, rgba(255, 153, 0, 0.24) 0%, rgba(255, 215, 0, 0.07) 34%, rgba(5, 4, 3, 0) 70%)'
              : isSpeaking
                ? 'radial-gradient(circle at 38% 48%, rgba(255, 175, 25, 0.25) 0%, rgba(255, 153, 0, 0.08) 36%, rgba(5, 4, 3, 0) 72%)'
                : 'radial-gradient(circle at 38% 48%, rgba(255, 153, 0, 0.16) 0%, rgba(120, 64, 0, 0.05) 35%, rgba(5, 4, 3, 0) 70%)',
        }}
        transition={{ duration: 0.8, ease: [0.16, 1, 0.3, 1] }}
      />

      {/* Secondary counterweight gradient behind right glass panel */}
      <div
        className="absolute inset-0"
        style={{
          background: isListening
            ? 'radial-gradient(circle at 82% 28%, rgba(6, 182, 212, 0.07) 0%, transparent 45%)'
            : 'radial-gradient(circle at 82% 28%, rgba(255, 153, 0, 0.06) 0%, transparent 45%)',
        }}
      />

      {/* Hairline coordinate grid (very low opacity) */}
      <div
        className="absolute inset-0 opacity-[0.045]"
        style={{
          backgroundImage:
            'linear-gradient(to right, rgba(255,255,255,0.6) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.6) 1px, transparent 1px)',
          backgroundSize: '88px 88px',
        }}
      />

      {/* Dark edge vignette so glass panels pop cleanly */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse at center, transparent 40%, rgba(0, 0, 0, 0.72) 100%)',
        }}
      />

      {/* Ultra-low-opacity analog film grain */}
      <div className="hud-grain absolute inset-0 opacity-[0.04]" />
    </div>
  );
});
