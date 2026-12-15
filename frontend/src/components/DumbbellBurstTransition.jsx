import { useEffect, useState } from 'react';
import { Dumbbell } from 'lucide-react';

export function DumbbellBurstTransition({ active, onComplete }) {
  const [phase, setPhase] = useState('idle'); // 'idle' | 'ready' | 'blast'

  useEffect(() => {
    if (!active) {
      setPhase('idle');
      return;
    }

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (prefersReduced) {
      const immediateTimer = setTimeout(() => {
        onComplete?.();
      }, 150);
      return () => clearTimeout(immediateTimer);
    }

    setPhase('ready');
  }, [active, onComplete]);

  const handleTapTrigger = () => {
    if (phase !== 'ready') return;
    setPhase('blast');
    setTimeout(() => {
      onComplete?.();
    }, 1350);
  };

  if (!active || phase === 'idle') return null;

  return (
    <>
      <style>{`
        @keyframes gmDumbbellIdleFloat {
          0%, 100% {
            transform: scale(1) rotate(0deg);
          }
          50% {
            transform: scale(1.08) rotate(-8deg);
          }
        }

        @keyframes gmIdlePulseRing {
          0% {
            transform: scale(0.95);
            opacity: 0.7;
          }
          100% {
            transform: scale(1.65);
            opacity: 0;
          }
        }

        @keyframes gmDumbbellSpinBlast {
          0% {
            transform: scale(1) rotate(0deg);
            opacity: 1;
            filter: brightness(1);
          }
          28% {
            transform: scale(1.35) rotate(220deg);
            opacity: 1;
            filter: brightness(1.15);
          }
          62% {
            transform: scale(2.35) rotate(600deg);
            opacity: 0.92;
            filter: brightness(1.4);
          }
          100% {
            transform: scale(4.6) rotate(980deg);
            opacity: 0;
            filter: brightness(1.85);
          }
        }

        @keyframes gmWaveExpand {
          0% {
            transform: scale(0.25);
            opacity: 0.95;
          }
          100% {
            transform: scale(5.4);
            opacity: 0;
          }
        }

        @keyframes gmOverlayFadeOut {
          0% {
            opacity: 0.98;
          }
          68% {
            opacity: 0.94;
          }
          100% {
            opacity: 0;
          }
        }

        .gm-dumbbell-ready {
          animation: gmDumbbellIdleFloat 2s ease-in-out infinite;
        }

        .gm-idle-ring {
          animation: gmIdlePulseRing 2s cubic-bezier(0.16, 1, 0.3, 1) infinite;
        }

        .gm-dumbbell-spin-blast {
          animation: gmDumbbellSpinBlast 1.32s cubic-bezier(0.22, 1, 0.36, 1) forwards;
        }

        .gm-wave-ring-1 {
          animation: gmWaveExpand 1.25s cubic-bezier(0.16, 1, 0.3, 1) 0.08s forwards;
        }

        .gm-wave-ring-2 {
          animation: gmWaveExpand 1.25s cubic-bezier(0.16, 1, 0.3, 1) 0.28s forwards;
        }

        .gm-wave-ring-3 {
          animation: gmWaveExpand 1.25s cubic-bezier(0.16, 1, 0.3, 1) 0.48s forwards;
        }

        .gm-backdrop-blast {
          animation: gmOverlayFadeOut 1.32s ease-out forwards;
        }
      `}</style>

      <div
        onClick={handleTapTrigger}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            handleTapTrigger();
          }
        }}
        aria-label="Tap dumbbell to enter dashboard"
        className={`fixed inset-0 z-50 flex flex-col items-center justify-center overflow-hidden bg-slate-950/95 backdrop-blur-md select-none ${
          phase === 'ready' ? 'cursor-pointer' : 'pointer-events-none gm-backdrop-blast'
        }`}
      >
        {/* Expanding Shockwave Rings on Tap */}
        {phase === 'blast' && (
          <div className="relative flex items-center justify-center">
            <span className="gm-wave-ring-1 absolute h-28 w-28 rounded-full border-2 border-emerald-400/90 bg-emerald-500/15" />
            <span className="gm-wave-ring-2 absolute h-28 w-28 rounded-full border-2 border-sky-400/80" />
            <span className="gm-wave-ring-3 absolute h-28 w-28 rounded-full border border-emerald-300/70" />
          </div>
        )}

        {/* Idle Ripple Ring before Tap */}
        {phase === 'ready' && (
          <span className="gm-idle-ring absolute h-28 w-28 rounded-full border border-emerald-400/50 pointer-events-none" />
        )}

        {/* Center Interactive Dumbbell */}
        <div
          className={`relative flex h-28 w-28 items-center justify-center rounded-3xl border border-emerald-400/50 bg-emerald-500/15 text-emerald-400 shadow-[0_0_50px_rgba(16,185,129,0.4)] transition-transform active:scale-95 ${
            phase === 'ready' ? 'gm-dumbbell-ready' : 'gm-dumbbell-spin-blast'
          }`}
        >
          <Dumbbell className="h-14 w-14" />
        </div>

        {/* Prompt Text (fades out on tap) */}
        <div
          className={`mt-6 text-center transition-opacity duration-300 ${
            phase === 'ready' ? 'opacity-100' : 'opacity-0'
          }`}
        >
          <p className="text-sm font-semibold tracking-wide text-emerald-300">
            Tap Dumbbell to Enter
          </p>
          <p className="mt-1 text-xs text-slate-400">
            Apne GymMate workspace mein jaane ke liye tap karein
          </p>
        </div>
      </div>
    </>
  );
}

export default DumbbellBurstTransition;