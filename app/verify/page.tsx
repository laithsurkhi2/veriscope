'use client';

import { useEffect, useState, useRef, Suspense } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Shield, ArrowLeft, ExternalLink, CheckCircle, XCircle,
  AlertTriangle, HelpCircle, Clock, Zap, Globe, FileText,
} from 'lucide-react';
import type { VerificationResult, RankedSource } from '@/lib/types/domain';
import { verdictDisplay, sourceWeightLabel } from '@/lib/fact-check/verdictDisplay';
import { sourceStrength } from '@/lib/fact-check/finalVerdict';

// ─── Verdict config ───────────────────────────────────────────
const VERDICT_CONFIG = {
  TRUE:          { label: 'True',          color: '#4ade80', bg: 'rgba(74,222,128,0.08)',  ring: 'rgba(74,222,128,0.2)',  Icon: CheckCircle },
  LIKELY_TRUE:   { label: 'Likely True',   color: '#a3e635', bg: 'rgba(163,230,53,0.08)', ring: 'rgba(163,230,53,0.2)',  Icon: CheckCircle },
  MIXED:         { label: 'Mixed',         color: '#fbbf24', bg: 'rgba(251,191,36,0.08)', ring: 'rgba(251,191,36,0.2)',  Icon: AlertTriangle },
  LIKELY_FALSE:  { label: 'Likely False',  color: '#fb923c', bg: 'rgba(251,146,60,0.08)', ring: 'rgba(251,146,60,0.2)',  Icon: AlertTriangle },
  FALSE:         { label: 'False',         color: '#f87171', bg: 'rgba(248,113,113,0.08)',ring: 'rgba(248,113,113,0.2)', Icon: XCircle },
  UNVERIFIABLE:  { label: 'Unverifiable',  color: '#94a3b8', bg: 'rgba(148,163,184,0.08)',ring: 'rgba(148,163,184,0.2)', Icon: HelpCircle },
} as const;

const STANCE_STYLE = {
  supports:     { label: 'Supports',     color: '#4ade80', dot: '#22c55e' },
  contradicts:  { label: 'Contradicts',  color: '#f87171', dot: '#ef4444' },
  neutral:      { label: 'Neutral',      color: '#94a3b8', dot: '#64748b' },
  unrelated:    { label: 'Unrelated',    color: '#475569', dot: '#334155' },
};

// ─── Loading screen ───────────────────────────────────────────
const STEPS = [
  'Extracting claims…',
  'Searching real-time sources…',
  'Ranking by credibility…',
  'Analysing source stances…',
  'Generating verdict…',
];

function LoadingScreen({ query }: { query: string }) {
  const [step, setStep] = useState(0);

  useEffect(() => {
    const interval = setInterval(() => setStep((s) => Math.min(s + 1, STEPS.length - 1)), 1200);
    return () => clearInterval(interval);
  }, []);

  return (
    <div className="min-h-screen bg-[#07070f] flex flex-col items-center justify-center px-6">
      {/* Aurora */}
      <div className="fixed inset-0 pointer-events-none">
        <div className="absolute rounded-full opacity-[0.06] blur-[120px] w-[600px] h-[600px]" style={{ background: 'radial-gradient(circle, #6366f1, transparent)', top: '-10%', left: '-10%' }} />
        <div className="absolute rounded-full opacity-[0.04] blur-[100px] w-[500px] h-[500px]" style={{ background: 'radial-gradient(circle, #22d3ee, transparent)', bottom: 0, right: 0 }} />
      </div>

      <div className="relative z-10 text-center max-w-lg w-full">
        {/* Animated shield */}
        <motion.div
          animate={{ scale: [1, 1.05, 1] }}
          transition={{ duration: 2, repeat: Infinity, ease: 'easeInOut' }}
          className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-indigo-600/20 border border-indigo-500/20 mb-8 mx-auto"
        >
          <Shield className="w-7 h-7 text-indigo-400" />
        </motion.div>

        <h2 className="text-xl font-bold text-white mb-2">Verifying claim</h2>
        <p className="text-sm text-slate-500 mb-10 font-mono line-clamp-2">"{query}"</p>

        {/* Steps */}
        <div className="space-y-3 text-left glass rounded-2xl p-6">
          {STEPS.map((s, i) => (
            <div key={s} className="flex items-center gap-3">
              <div className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 transition-all duration-500 ${
                i < step ? 'bg-emerald-500/20 border border-emerald-500/30' :
                i === step ? 'bg-indigo-500/20 border border-indigo-500/30' :
                'bg-white/5 border border-white/5'
              }`}>
                {i < step ? (
                  <CheckCircle className="w-3 h-3 text-emerald-400" />
                ) : i === step ? (
                  <motion.div
                    animate={{ rotate: 360 }}
                    transition={{ duration: 1, repeat: Infinity, ease: 'linear' }}
                    className="w-2.5 h-2.5 rounded-full border border-indigo-400 border-t-transparent"
                  />
                ) : null}
              </div>
              <span className={`text-sm transition-colors duration-300 ${
                i < step ? 'text-emerald-400' :
                i === step ? 'text-white' :
                'text-slate-600'
              }`}>{s}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

// ─── Source card ──────────────────────────────────────────────
function SourceCard({ source, index }: { source: RankedSource; index: number }) {
  const stance = STANCE_STYLE[source.stance] ?? STANCE_STYLE.neutral;
  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: index * 0.06, duration: 0.4 }}
      className="glass rounded-xl p-4 group hover:border-white/10 transition-all"
    >
      <div className="flex items-start justify-between gap-3 mb-2">
        <div className="flex-1 min-w-0">
          <p className="text-sm font-medium text-white truncate">{source.title || source.domain}</p>
          <p className="text-xs text-slate-500 truncate">{source.domain}</p>
        </div>
        <a
          href={source.url}
          target="_blank"
          rel="noopener noreferrer"
          className="shrink-0 text-slate-600 hover:text-slate-300 transition-colors"
        >
          <ExternalLink className="w-3.5 h-3.5" />
        </a>
      </div>

      {source.evidenceExcerpt ? (
        <div className="mb-3 border-l-2 pl-3" style={{ borderColor: stance.dot }}>
          <p className="text-[10px] uppercase tracking-wider text-slate-500 mb-0.5">Relevant part</p>
          <p className="text-xs text-slate-300 leading-relaxed">“{source.evidenceExcerpt}”</p>
        </div>
      ) : (
        <p className="text-xs text-slate-500 line-clamp-2 mb-3 leading-relaxed">{source.snippet}</p>
      )}

      <div className="flex items-center justify-between">
        <span
          className="flex items-center gap-1.5 text-xs font-medium"
          style={{ color: stance.color }}
        >
          <span className="w-1.5 h-1.5 rounded-full" style={{ background: stance.dot }} />
          {stance.label}
        </span>
        <div className="flex items-center gap-3 text-xs text-slate-600">
          <span>Credibility {source.credibilityScore}%</span>
          <span>Relevance {source.relevanceScore}%</span>
          {/* How much this source counts toward the verdict (credibility × relevance), shown as a word */}
          <span
            className="text-slate-400 font-medium cursor-help"
            title={`Counts ${Math.round(sourceStrength(source) * 100)}% toward the verdict (credibility × relevance)`}
          >
            {sourceWeightLabel(sourceStrength(source))}
          </span>
        </div>
      </div>
    </motion.div>
  );
}

// ─── Results ──────────────────────────────────────────────────
function Results({ result, fromImage = false }: { result: VerificationResult; fromImage?: boolean }) {
  const router = useRouter();

  if (result.status === 'error') {
    return (
      <div className="min-h-screen bg-[#07070f] flex items-center justify-center px-6">
        <div className="glass rounded-2xl p-8 max-w-md w-full text-center">
          <XCircle className="w-10 h-10 text-red-400 mx-auto mb-4" />
          <h2 className="text-lg font-bold text-white mb-2">Verification failed</h2>
          <p className="text-sm text-slate-400 mb-6">{result.error.message}</p>
          <button onClick={() => router.back()} className="text-sm text-indigo-400 hover:text-indigo-300 transition-colors">
            ← Try again
          </button>
        </div>
      </div>
    );
  }

  // The backend's final label and % — shown as-is, never recomputed here
  const display = verdictDisplay(result)!;

  if (result.status === 'unverifiable') {
    const cfg = VERDICT_CONFIG[display.label];
    return (
      <ResultLayout>
        <VerdictHeader
          label={display.labelText}
          color={cfg.color}
          bg={cfg.bg}
          ring={cfg.ring}
          Icon={cfg.Icon}
          confidence={display.confidence}
          claim={result.claim.rawText}
          checkedAs={result.claim.normalizedText}
          fromImage={fromImage}
          processingMs={result.processingMs}
        />
        <div className="glass rounded-2xl p-6 text-center text-slate-400 text-sm">
          {result.reason === 'insufficient_sources'
            ? 'Not enough reliable sources were found to verify this claim.'
            : 'This claim is too vague or broad to verify conclusively.'}
        </div>
      </ResultLayout>
    );
  }

  const verdict = result.verdict;
  const cfg = VERDICT_CONFIG[display.label];

  return (
    <ResultLayout>
      <VerdictHeader
        label={display.labelText}
        color={cfg.color}
        bg={cfg.bg}
        ring={cfg.ring}
        Icon={cfg.Icon}
        confidence={display.confidence}
        claim={result.claim.rawText}
        checkedAs={result.claim.normalizedText}
        fromImage={fromImage}
        processingMs={result.processingMs}
      />

      {/* Summary */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.35, duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
        className="relative overflow-hidden rounded-2xl"
        style={{ background: 'linear-gradient(135deg, rgba(99,102,241,0.07) 0%, rgba(15,15,30,0.9) 50%, rgba(34,211,238,0.05) 100%)', border: '1px solid rgba(99,102,241,0.15)' }}
      >
        {/* Subtle glow behind the verdict color */}
        <div className="absolute top-0 left-0 w-1 h-full rounded-l-2xl" style={{ background: `linear-gradient(to bottom, ${cfg.color}, transparent)` }} />

        <div className="px-7 py-6 space-y-5">
          <div className="flex items-center gap-2">
            <span className="text-[10px] font-bold uppercase tracking-[0.15em]" style={{ color: cfg.color }}>Verdict Summary</span>
          </div>

          {/* Short verdict sentence — large */}
          <p className="text-base font-semibold text-white leading-snug">
            {verdict.shortSummary}
          </p>

          {/* Long summary — the evidence */}
          {verdict.longSummary && verdict.longSummary !== verdict.shortSummary && (
            <div className="text-sm text-slate-400 leading-relaxed space-y-2 pt-1 border-t border-white/[0.06]">
              {verdict.longSummary.split('\n').filter(Boolean).map((line, i) => (
                <p key={i} className={line.trim().startsWith('•') || line.trim().startsWith('-') ? 'flex gap-2' : ''}>
                  {(line.trim().startsWith('•') || line.trim().startsWith('-')) ? (
                    <>
                      <span className="mt-1.5 w-1.5 h-1.5 rounded-full shrink-0" style={{ background: cfg.color }} />
                      <span>{line.replace(/^[•\-]\s*/, '')}</span>
                    </>
                  ) : line}
                </p>
              ))}
            </div>
          )}

          {/* Multi-part claims: the verdict on each part */}
          {verdict.parts && verdict.parts.length > 1 && (
            <div className="space-y-2 pt-1 border-t border-white/[0.06]">
              <p className="text-[10px] uppercase tracking-wider text-slate-500">Each part of the claim</p>
              {verdict.parts.map((p, i) => (
                <div key={i} className="flex gap-2 text-sm">
                  <span className={p.verdict === 'TRUE' ? 'text-emerald-400' : p.verdict === 'FALSE' ? 'text-red-400' : 'text-slate-400'}>
                    {p.verdict === 'TRUE' ? '✓' : p.verdict === 'FALSE' ? '✗' : '?'}
                  </span>
                  <span className="text-slate-300">
                    <span className="font-medium">{p.part}</span>
                    {p.reason && <span className="text-slate-500"> — {p.reason}</span>}
                  </span>
                </div>
              ))}
            </div>
          )}

          {/* Nuances */}
          {verdict.nuances.length > 0 && (
            <div className="flex flex-wrap gap-2 pt-1">
              {verdict.nuances.map((n, i) => (
                <span
                  key={i}
                  className="inline-flex items-center gap-1.5 text-xs px-3 py-1 rounded-full border"
                  style={{ color: cfg.color, borderColor: `${cfg.color}30`, background: `${cfg.color}0a` }}
                >
                  <span className="w-1 h-1 rounded-full" style={{ background: cfg.color }} />
                  {n}
                </span>
              ))}
            </div>
          )}
        </div>
      </motion.div>

      {/* Sources */}
      {result.sources.length > 0 && (
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.5, duration: 0.5 }}
          className="space-y-3"
        >
          <p className="text-xs text-slate-500 font-semibold uppercase tracking-wider px-1">
            Sources ({result.sources.length})
          </p>
          {result.sources.map((src, i) => (
            <SourceCard key={src.id} source={src} index={i} />
          ))}
        </motion.div>
      )}
    </ResultLayout>
  );
}

function ResultLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  return (
    <div className="min-h-screen bg-[#07070f] text-[#f1f5f9]">
      <div className="fixed inset-0 pointer-events-none">
        <div className="absolute rounded-full opacity-[0.06] blur-[120px] w-[700px] h-[700px]" style={{ background: 'radial-gradient(circle, #6366f1, transparent)', top: '-15%', left: '-10%' }} />
      </div>
      <nav className="relative z-10 flex items-center gap-4 px-6 py-5 max-w-3xl mx-auto">
        <button onClick={() => router.push('/')} className="flex items-center gap-2 text-sm text-slate-400 hover:text-white transition-colors">
          <ArrowLeft className="w-4 h-4" /> Back
        </button>
        <div className="flex items-center gap-2 ml-auto">
          <div className="flex items-center justify-center w-6 h-6 rounded-md bg-indigo-600/80">
            <Shield className="w-3 h-3 text-white" />
          </div>
          <span className="text-sm font-semibold text-white">Veri<span className="text-indigo-400">scope</span></span>
        </div>
      </nav>
      <main className="relative z-10 max-w-3xl mx-auto px-6 pb-20 space-y-4">
        {children}
      </main>
    </div>
  );
}

function VerdictHeader({
  label, color, bg, ring, Icon, confidence, claim, checkedAs, fromImage = false, processingMs,
}: {
  label: string; color: string; bg: string; ring: string;
  Icon: React.ElementType; confidence: number | null;
  /** The claim exactly as the user typed it. */
  claim: string;
  /** The cleaned-up wording the pipeline searched with (spelling fixed, question → statement). */
  checkedAs?: string;
  /** The claim was read out of an uploaded image. */
  fromImage?: boolean;
  processingMs: number;
}) {
  const showCheckedAs = !!checkedAs && simplify(checkedAs) !== simplify(claim);
  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.97, y: 16 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
      className="rounded-2xl p-6 space-y-5"
      style={{ background: bg, border: `1px solid ${ring}` }}
    >
      {/* Verdict badge */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <Icon className="w-5 h-5" style={{ color }} />
          <span className="text-lg font-black tracking-tight" style={{ color }}>{label}</span>
        </div>
        <span className="text-xs text-slate-500 flex items-center gap-1.5">
          <Clock className="w-3 h-3" />
          {(processingMs / 1000).toFixed(1)}s
        </span>
      </div>

      {/* Claim */}
      {fromImage && (
        <p className="text-[10px] uppercase tracking-wider text-slate-500 -mb-3">Text read from your image</p>
      )}
      <p className="text-sm text-slate-300 font-mono leading-relaxed">"{claim}"</p>
      {showCheckedAs && (
        <p className="text-xs text-slate-500 -mt-3">Checked as: “{checkedAs}”</p>
      )}

      {/* Confidence bar — how sure the verdict is, in either direction */}
      {confidence !== null && (
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs">
            <span className="text-slate-500">Confidence</span>
            <span className="font-bold tabular-nums" style={{ color }}>{confidence}%</span>
          </div>
          <div className="h-1.5 rounded-full bg-black/20 overflow-hidden">
            <motion.div
              className="h-full rounded-full"
              style={{ background: color }}
              initial={{ width: 0 }}
              animate={{ width: `${confidence}%` }}
              transition={{ duration: 1.1, ease: [0.22, 1, 0.36, 1], delay: 0.2 }}
            />
          </div>
        </div>
      )}
    </motion.div>
  );
}

// ─── Main page ────────────────────────────────────────────────
function VerifyPageInner() {
  const params = useSearchParams();
  const query = params.get('q') ?? '';
  const inputType = (params.get('type') ?? 'text') as 'text' | 'url' | 'social_post';
  const fromImage = params.get('source') === 'image';

  const [state, setState] = useState<
    | { phase: 'loading' }
    | { phase: 'done'; result: VerificationResult }
    | { phase: 'error'; message: string }
  >({ phase: 'loading' });

  const called = useRef(false);

  useEffect(() => {
    if (called.current || !query) return;
    called.current = true;

    (async () => {
      try {
        const sessionId = getOrCreateSessionId();
        const res = await fetch('/api/verify', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ input: query, inputType, sessionId }),
        });
        const json = await res.json();

        if (!json.ok) {
          setState({ phase: 'error', message: json.error?.message ?? 'Unknown error' });
          return;
        }
        setState({ phase: 'done', result: json.data.result });
      } catch (e) {
        setState({ phase: 'error', message: 'Network error. Is the dev server running?' });
      }
    })();
  }, [query, inputType]);

  if (!query) {
    return (
      <div className="min-h-screen bg-[#07070f] flex items-center justify-center">
        <p className="text-slate-500 text-sm">No query provided. <a href="/" className="text-indigo-400 underline">Go back</a></p>
      </div>
    );
  }

  if (state.phase === 'loading') return <LoadingScreen query={query} />;

  if (state.phase === 'error') {
    return (
      <div className="min-h-screen bg-[#07070f] flex items-center justify-center px-6">
        <div className="glass rounded-2xl p-8 max-w-md w-full text-center">
          <XCircle className="w-10 h-10 text-red-400 mx-auto mb-4" />
          <h2 className="text-lg font-bold text-white mb-2">Something went wrong</h2>
          <p className="text-sm text-slate-400 mb-6">{state.message}</p>
          <a href="/" className="text-sm text-indigo-400 hover:text-indigo-300 transition-colors">← Try again</a>
        </div>
      </div>
    );
  }

  return <Results result={state.result} fromImage={fromImage} />;
}

export default function VerifyPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#07070f]" />}>
      <VerifyPageInner />
    </Suspense>
  );
}

// Generates or retrieves a stable anonymous session UUID from localStorage.
// Replaced with a real user ID once Clerk auth is added.
function getOrCreateSessionId(): string {
  try {
    const key = 'truth_session_id';
    const existing = localStorage.getItem(key);
    if (existing) return existing;
    const id = crypto.randomUUID();
    localStorage.setItem(key, id);
    return id;
  } catch {
    return crypto.randomUUID();
  }
}

/** Lowercase, letters and digits only — so punctuation or capitalisation alone doesn't show "Checked as". */
function simplify(text: string): string {
  return text.toLowerCase().replace(/[^a-z0-9]/g, '');
}
