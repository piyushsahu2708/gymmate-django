import { useEffect, useState } from 'react';
import { Dumbbell } from 'lucide-react';

export function DumbbellBurstTransition({ active, onComplete }) {
  const [phase, setPhase] = useState('idle'); // 'idle' | 'lift' | 'blast'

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
      }, 120);
      return () => clearTimeout(immediateTimer);
    }

    setPhase('lift');

    const blastTimer = setTimeout(() => {
      setPhase('blast');
    }, 260);

    const doneTimer = setTimeout(() => {
      onComplete?.();
    }, 820);

    return () => {
      clearTimeout(blastTimer);
      clearTimeout(doneTimer);
    };
  }, [active, onComplete]);

  if (!active || phase === 'idle') return null;

  return (
    <>
      <style>{`
        @keyframes gmDumbbellPop {
          0% {
            transform: scale(0.45) rotate(-18deg);
            opacity: 0;
          }
          65% {
            transform: scale(1.12) rotate(6deg);
            opacity: 1;
          }
          100% {
            transform: scale(1) rotate(0deg);
            opacity: 1;
          }
        }

        @keyframes gmDumbbellBlast {
          0% {
            transform: scale(1) rotate(0deg);
            opacity: 1;
            filter: brightness(1);
          }
          45% {
            transform: scale(1.65) rotate(-12deg);
            opacity: 0.95;
            filter: brightness(1.35);
          }
          100% {
            transform: scale(3.2) rotate(14deg);
            opacity: 0;
            filter: brightness(1.6);
          }
        }

        @keyframes gmWaveExpand {
          0% {
            transform: scale(0.25);
            opacity: 0.95;
          }
          100% {
            transform: scale(4.2);
            opacity: 0;
          }
        }

        @keyframes gmOverlayFadeOut {
          0% {
            opacity: 0.96;
          }
          100% {
            opacity: 0;
          }
        }

        .gm-dumbbell-lift {
          animation: gmDumbbellPop 0.26s cubic-bezier(0.22, 1, 0.36, 1) forwards;
        }

        .gm-dumbbell-blast {
          animation: gmDumbbellBlast 0.54s cubic-bezier(0.16, 1, 0.3, 1) forwards;
        }

        .gm-wave-ring-1 {
          animation: gmWaveExpand 0.56s cubic-bezier(0.16, 1, 0.3, 1) forwards;
        }

        .gm-wave-ring-2 {
          animation: gmWaveExpand 0.56s cubic-bezier(0.16, 1, 0.3, 1) 0.09s forwards;
        }

        .gm-wave-ring-3 {
          animation: gmWaveExpand 0.56s cubic-bezier(0.16, 1, 0.3, 1) 0.16s forwards;
        }

        .gm-backdrop-blast {
          animation: gmOverlayFadeOut 0.54s ease-out forwards;
        }
      `}</style>

      <div
        aria-hidden="true"
        className={`fixed inset-0 z-50 flex items-center justify-center overflow-hidden pointer-events-none bg-slate-950/95 backdrop-blur-sm ${
          phase === 'blast' ? 'gm-backdrop-blast' : ''
        }`}
      >
        {/* Expanding Waves on Blast */}
        {phase === 'blast' && (
          <div className="relative flex items-center justify-center">
            <span className="gm-wave-ring-1 absolute h-28 w-28 rounded-full border-2 border-emerald-400/80 bg-emerald-500/10" />
            <span className="gm-wave-ring-2 absolute h-28 w-28 rounded-full border-2 border-sky-400/70" />
            <span className="gm-wave-ring-3 absolute h-28 w-28 rounded-full border border-emerald-300/60" />
          </div>
        )}

        {/* Center Dumbbell */}
        <div
          className={`relative flex h-24 w-24 items-center justify-center rounded-3xl border border-emerald-400/40 bg-emerald-500/15 text-emerald-400 shadow-[0_0_45px_rgba(16,185,129,0.35)] ${
            phase === 'lift' ? 'gm-dumbbell-lift' : 'gm-dumbbell-blast'
          }`}
        >
          <Dumbbell className="h-12 w-12" />
        </div>
      </div>
    </>
  );
}

export default DumbbellBurstTransition;