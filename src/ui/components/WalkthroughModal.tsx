import React, { useEffect, useRef, useState } from 'react';
import {
  X,
  ChevronLeft,
  ChevronRight,
  Play,
  Compass,
  Calendar,
  Database,
  Trophy,
  CheckCircle2
} from 'lucide-react';
import type { NavTab } from './Navbar';

interface WalkthroughStep {
  id: string;
  title: string;
  subtitle: string;
  targetTab?: NavTab;
  targetTabLabel?: string;
  icon: React.ReactNode;
  points: { label: string; detail: string }[];
  shortcutHint?: string;
}

interface WalkthroughModalProps {
  isOpen: boolean;
  onClose: () => void;
  onNavigateTab: (tab: NavTab) => void;
}

const STEPS: WalkthroughStep[] = [
  {
    id: 'welcome',
    title: 'Welcome to PitchCore',
    subtitle: 'Deterministic football management and 60 FPS match simulation.',
    icon: <Trophy className="w-5 h-5 text-emerald-400" />,
    points: [
      {
        label: '20 Clubs, 500 Players',
        detail: 'Every league is procedurally generated from a seed with Box-Muller ability distributions and club finances.'
      },
      {
        label: 'Full Match & Season Loop',
        detail: 'Set your formation in Tactic Studio, watch matches play out on the 2D pitch, and track a 38-gameweek table.'
      },
      {
        label: '100% Deterministic',
        detail: 'Using the same Universe Seed and Match Seed always reproduces the exact same events, shots, and final score.'
      }
    ]
  },
  {
    id: 'match',
    title: 'Live 2D Match Simulator',
    subtitle: 'Watch all 22 players, ball trajectories, fouls, cards, and offsides.',
    targetTab: 'match',
    targetTabLabel: 'Open Match Simulator',
    icon: <Play className="w-5 h-5 text-emerald-400" />,
    points: [
      {
        label: 'Playback Controls',
        detail: 'Click Play or press Space to start. Step forward by 20s ticks, jump to Full Time, or drag the timeline scrubber.'
      },
      {
        label: 'Speed & Player Inspection',
        detail: 'Switch between 1x, 2x, 5x, and 10x speeds. Hover over any player circle on the pitch to inspect role and stamina.'
      },
      {
        label: 'Cards, Penalties & Offsides',
        detail: 'Yellow cards, second-yellow or straight red cards (10 MEN), box penalties, and offside traps appear in the feed and scoreboard.'
      }
    ],
    shortcutHint: 'Shortcut: Press Spacebar to Play / Pause the live match.'
  },
  {
    id: 'tactics',
    title: 'Tactic Studio (5x5 Grid)',
    subtitle: 'Shape your formation, player roles, and defensive line.',
    targetTab: 'tactics',
    targetTabLabel: 'Open Tactic Studio',
    icon: <Compass className="w-5 h-5 text-emerald-400" />,
    points: [
      {
        label: 'Roles & Duties',
        detail: 'Pick a preset formation (4-3-3, 4-2-3-1, 3-5-2) and assign Defend, Support, or Attack duties per slot.'
      },
      {
        label: 'In Possession & Transition',
        detail: 'Adjust width, passing directness, tempo, and whether your squad counter-presses or regroups after losing the ball.'
      },
      {
        label: 'Out of Possession',
        detail: 'Raise the defensive line, increase pressing intensity, or toggle the Offside Trap to catch attackers offside.'
      }
    ]
  },
  {
    id: 'fixtures',
    title: 'Fixtures, League & Analytics',
    subtitle: 'Play a 38-gameweek season and inspect post-match xG data.',
    targetTab: 'fixtures',
    targetTabLabel: 'Open Fixtures & League',
    icon: <Calendar className="w-5 h-5 text-emerald-400" />,
    points: [
      {
        label: '380-Match Schedule',
        detail: 'Browse Gameweeks 1 to 38, click Play on any fixture to load it in the 2D simulator, or simulate a full gameweek at once.'
      },
      {
        label: 'Official Standings',
        detail: 'Track points, goal difference, and last-5 form with Top 4 Champions League and Bottom 3 relegation zones.'
      },
      {
        label: 'Shot Map & Hub',
        detail: 'After any match, switch to Shot Map & Hub to inspect 2D shot locations, xG values, and 1.0 to 10.0 player ratings.'
      }
    ]
  },
  {
    id: 'universe',
    title: 'Seeds, Tiers & Saving',
    subtitle: 'Generate new football worlds or export your progress.',
    targetTab: 'universe',
    targetTabLabel: 'Open Universe Inspector',
    icon: <Database className="w-5 h-5 text-emerald-400" />,
    points: [
      {
        label: 'Tier 1 vs Tier 2',
        detail: 'Use the top bar toggle to switch between Premier Division (mean CA 145) and Championship (mean CA 115).'
      },
      {
        label: 'Custom Universe Seed',
        detail: 'Type any seed in the top bar and click Regenerate to build a fresh 20-club league with new squads and schedules.'
      },
      {
        label: 'Save & JSON Export',
        detail: 'Save your current universe to browser storage or export/import a JSON snapshot anytime. Reopen this guide via the ? button.'
      }
    ]
  }
];

export const WalkthroughModal: React.FC<WalkthroughModalProps> = ({
  isOpen,
  onClose,
  onNavigateTab
}) => {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const [stepIndex, setStepIndex] = useState<number>(0);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (isOpen) {
      setStepIndex(0);
      if (!dialog.open) {
        dialog.showModal();
      }
    } else if (dialog.open) {
      dialog.close();
    }
  }, [isOpen]);

  // Sync native dialog close (Esc or backdrop light-dismiss) back to React state
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    const handleNativeClose = () => {
      dialog.returnValue = '';
      onClose();
    };

    dialog.addEventListener('close', handleNativeClose);
    return () => dialog.removeEventListener('close', handleNativeClose);
  }, [onClose]);

  const handleBackdropClick = (e: React.MouseEvent<HTMLDialogElement>) => {
    // Fallback light-dismiss for browsers without closedby="any" (e.g., Safari)
    if (e.target === dialogRef.current) {
      onClose();
    }
  };

  const step = STEPS[stepIndex];
  const isFirst = stepIndex === 0;
  const isLast = stepIndex === STEPS.length - 1;

  const handleJumpToTab = (tab: NavTab) => {
    onNavigateTab(tab);
    onClose();
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="walkthrough-title"
      closedby="any"
      onClick={handleBackdropClick}
      className="m-auto w-[min(92vw,620px)] rounded-2xl bg-slate-900 border border-slate-700 text-slate-100 p-0 shadow-2xl"
    >
      <div className="p-6 space-y-5">
        {/* Header */}
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center shrink-0">
              {step.icon}
            </div>
            <div>
              <div className="text-[11px] font-mono font-semibold text-emerald-400">
                STEP {stepIndex + 1} OF {STEPS.length}
              </div>
              <h1 id="walkthrough-title" className="text-lg font-extrabold text-white tracking-tight">
                {step.title}
              </h1>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close walkthrough"
            className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-400"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Step Progress Dots */}
        <div className="flex items-center gap-2" aria-label="Walkthrough progress">
          {STEPS.map((s, idx) => (
            <button
              key={s.id}
              type="button"
              onClick={() => setStepIndex(idx)}
              aria-label={`Go to step ${idx + 1}: ${s.title}`}
              aria-current={idx === stepIndex ? 'step' : undefined}
              className={`h-2 flex-1 rounded-full transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-400 ${
                idx === stepIndex
                  ? 'bg-emerald-500'
                  : idx < stepIndex
                    ? 'bg-emerald-700 hover:bg-emerald-600'
                    : 'bg-slate-700 hover:bg-slate-600'
              }`}
            />
          ))}
        </div>

        {/* Subtitle */}
        <p className="text-sm text-slate-300 leading-relaxed">
          {step.subtitle}
        </p>

        {/* Step Content Points */}
        <div className="space-y-2.5">
          {step.points.map((pt) => (
            <div
              key={pt.label}
              className="bg-slate-950 border border-slate-800 rounded-xl p-3.5"
            >
              <div className="text-xs font-mono font-bold text-white flex items-center gap-2">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                <span>{pt.label}</span>
              </div>
              <p className="text-xs text-slate-300 mt-1 leading-relaxed pl-5">
                {pt.detail}
              </p>
            </div>
          ))}
        </div>

        {/* Optional Keyboard Shortcut Hint */}
        {step.shortcutHint && (
          <div className="px-3.5 py-2.5 rounded-xl bg-emerald-950/50 border border-emerald-700/60 text-xs font-mono text-emerald-300">
            {step.shortcutHint}
          </div>
        )}

        {/* Footer Controls */}
        <div className="pt-3 border-t border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-2 rounded-lg text-xs font-mono font-semibold text-slate-300 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-400"
            >
              Skip Guide
            </button>

            {step.targetTab && step.targetTabLabel && (
              <button
                type="button"
                onClick={() => handleJumpToTab(step.targetTab!)}
                className="px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-mono font-semibold text-emerald-300 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-400"
              >
                {step.targetTabLabel}
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setStepIndex(prev => Math.max(0, prev - 1))}
              disabled={isFirst}
              className="flex items-center gap-1 px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 disabled:opacity-40 disabled:pointer-events-none text-xs font-mono font-semibold transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-400"
            >
              <ChevronLeft className="w-4 h-4" />
              Back
            </button>

            {isLast ? (
              <button
                type="button"
                autoFocus
                onClick={onClose}
                className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-mono font-bold transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-400"
              >
                Start Managing
              </button>
            ) : (
              <button
                type="button"
                autoFocus
                onClick={() => setStepIndex(prev => Math.min(STEPS.length - 1, prev + 1))}
                className="flex items-center gap-1 px-4 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-mono font-bold transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-400"
              >
                Next
                <ChevronRight className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      </div>
    </dialog>
  );
};
