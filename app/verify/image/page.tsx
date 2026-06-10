'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { motion } from 'framer-motion';
import {
  Shield, ArrowLeft, CheckCircle, XCircle, AlertTriangle,
  HelpCircle, Cpu, Search,
} from 'lucide-react';
import type { ImageAnalysisPipelineResult } from '@/lib/image-analysis/types';
import type { VerificationResult } from '@/lib/types/domain';
import type { AIGenerationAnalysis, ManipulationAnalysis } from '@/lib/types/api';

// ─── Verdict config ───────────────────────────────────────────
const FINAL_VERDICT_CONFIG = {
  real: {
    label: 'Real',
    sublabel: 'Visually authentic · Event verified',
    color: '#4ade80',
    bg: 'rgba(74,222,128,0.08)',
    ring: 'rgba(74,222,128,0.2)',
    Icon: CheckCircle,
  },
  misleading: {
    label: 'Misleading',
    sublabel: 'Looks real · Event false',
    color: '#f87171',
    bg: 'rgba(248,113,113,0.08)',
    ring: 'rgba(248,113,113,0.2)',
    Icon: XCircle,
  },
  ai_generated: {
    label: 'AI-Generated',
    sublabel: 'Created by an AI model',
    color: '#c084fc',
    bg: 'rgba(192,132,252,0.08)',
    ring: 'rgba(192,132,252,0.2)',
    Icon: Cpu,
  },
  manipulated: {
    label: 'Manipulated',
    sublabel: 'Digitally edited',
    color: '#fb923c',
    bg: 'rgba(251,146,60,0.08)',
    ring: 'rgba(251,146,60,0.2)',
    Icon: AlertTriangle,
  },
  uncertain: {
    label: 'Uncertain',
    sublabel: 'Insufficient evidence',
    color: '#94a3b8',
    bg: 'rgba(148,163,184,0.08)',
    ring: 'rgba(148,163,184,0.2)',
    Icon: HelpCircle,
  },
} as const;

const VERDICT_COLORS = {
  TRUE: '#4ade80', LIKELY_TRUE: '#a3e635', MIXED: '#fbbf24',
  LIKELY_FALSE: '#fb923c', FALSE: '#f87171', UNVERIFIABLE: '#94a3b8',
} as const;

const VERDICT_LABELS = {
  TRUE: 'True', LIKELY_TRUE: 'Likely True', MIXED: 'Mixed',
  LIKELY_FALSE: 'Likely False', FALSE: 'False', UNVERIFIABLE: 'Unverifiable',
} as const;

const SEVERITY_ORDER = { low: 0, medium: 1, high: 2 } as const;

type StoredResult = {
  ok: boolean;
  data?: { requestId: string; filename: string; question?: string; result: ImageAnalysisPipelineResult };
  durationMs?: number;
  error?: { message: string };
};

// ─── Helpers ──────────────────────────────────────────────────
function getOverallConfidence(
  verdict: string,
  ai: AIGenerationAnalysis,
  manip: ManipulationAnalysis,
  ev?: { claim: string; result: VerificationResult },
): number | null {
  if (verdict === 'ai_generated') return ai.confidence;
  if (verdict === 'manipulated') return manip.confidence;
  if (ev && (ev.result.status === 'verified' || ev.result.status === 'contested')) {
    return ev.result.verdict.confidence;
  }
  return null;
}

// ─── Sub-components ───────────────────────────────────────────
function ScoreBar({ value, color }: { value: number; color: string }) {
  return (
    <div className="h-1.5 rounded-full bg-black/20 overflow-hidden">
      <motion.div
        className="h-full rounded-full"
        style={{ background: color }}
        initial={{ width: 0 }}
        animate={{ width: `${value}%` }}
        transition={{ duration: 1, ease: [0.22, 1, 0.36, 1], delay: 0.2 }}
      />
    </div>
  );
}

function Card({ children, delay = 0 }: { children: React.ReactNode; delay?: number }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay, duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
      className="glass rounded-2xl p-6 space-y-4"
    >
      {children}
    </motion.div>
  );
}

function Label({ text }: { text: string }) {
  return <p className="text-[10px] text-slate-500 font-semibold uppercase tracking-wider">{text}</p>;
}

// ─── Main page ────────────────────────────────────────────────
export default function ImageVerifyPage() {
  const router = useRouter();
  const [data, setData] = useState<StoredResult | null>(null);

  useEffect(() => {
    const raw = sessionStorage.getItem('imageAnalysisResult');
    if (!raw) { router.push('/'); return; }
    try { setData(JSON.parse(raw)); } catch { router.push('/'); }
  }, [router]);

  if (!data) return <div className="min-h-screen bg-[#07070f]" />;

  if (!data.ok || !data.data) {
    return (
      <PageShell onBack={() => router.push('/')}>
        <div className="glass rounded-2xl p-8 text-center">
          <XCircle className="w-10 h-10 text-red-400 mx-auto mb-4" />
          <h2 className="text-lg font-bold text-white mb-2">Analysis failed</h2>
          <p className="text-sm text-slate-400">{data.error?.message ?? 'Unknown error'}</p>
        </div>
      </PageShell>
    );
  }

  const { filename, result, question } = data.data;
  const { aiGeneration, manipulation, reverseSearch, eventVerifications, finalVerdict, finalSummary, processingMs } = result;

  const cfg = FINAL_VERDICT_CONFIG[finalVerdict] ?? FINAL_VERDICT_CONFIG.uncertain;
  const primaryEv = eventVerifications?.[0];
  const confidence = getOverallConfidence(finalVerdict, aiGeneration, manipulation, primaryEv);

  // ── Key evidence bullets (max 3) ──────────────────────────
  const evidenceBullets: string[] = [];

  const topSignal = [...aiGeneration.artifacts, ...manipulation.signals]
    .filter((s) => s.severity !== 'low')
    .sort((a, b) => SEVERITY_ORDER[b.severity] - SEVERITY_ORDER[a.severity])[0];
  if (topSignal) evidenceBullets.push(topSignal.description);

  if (primaryEv && (primaryEv.result.status === 'verified' || primaryEv.result.status === 'contested')) {
    const summary = primaryEv.result.verdict.shortSummary;
    if (summary && summary.length > 10) evidenceBullets.push(summary);
  }

  if (reverseSearch.earliestKnownDate) {
    evidenceBullets.push(`Image first found online: ${reverseSearch.earliestKnownDate}`);
  } else if (reverseSearch.matchedUrls.length > 0) {
    const domains = reverseSearch.matchedUrls.slice(0, 2).map((m) => m.domain).join(', ');
    evidenceBullets.push(`Image appears on: ${domains}`);
  }

  // ── Sources from event verification ──────────────────────
  const verifiedSources =
    primaryEv && (primaryEv.result.status === 'verified' || primaryEv.result.status === 'contested')
      ? primaryEv.result.sources.slice(0, 3)
      : [];

  // ── Event fact-check ──────────────────────────────────────
  const evVerdictKey = primaryEv
    ? (primaryEv.result.status === 'verified' || primaryEv.result.status === 'contested')
      ? (primaryEv.result.verdict.label as keyof typeof VERDICT_COLORS)
      : primaryEv.result.status === 'unverifiable'
      ? 'UNVERIFIABLE'
      : null
    : null;

  const evColor = evVerdictKey ? (VERDICT_COLORS[evVerdictKey] ?? '#94a3b8') : '#94a3b8';
  const evLabel = evVerdictKey ? (VERDICT_LABELS[evVerdictKey] ?? 'Error') : null;
  const evConfidence = primaryEv && (primaryEv.result.status === 'verified' || primaryEv.result.status === 'contested')
    ? primaryEv.result.verdict.confidence
    : null;

  return (
    <PageShell onBack={() => router.push('/')}>

      {/* ── Overall verdict ──────────────────────────────────── */}
      <motion.div
        initial={{ opacity: 0, scale: 0.97, y: 16 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
        className="rounded-2xl p-6 space-y-4"
        style={{ background: cfg.bg, border: `1px solid ${cfg.ring}` }}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2.5">
              <cfg.Icon className="w-5 h-5" style={{ color: cfg.color }} />
              <span className="text-xl font-black tracking-tight" style={{ color: cfg.color }}>
                {cfg.label}
              </span>
              {confidence !== null && (
                <span
                  className="text-sm font-bold px-2.5 py-0.5 rounded-full ml-1"
                  style={{ color: cfg.color, background: `${cfg.color}18` }}
                >
                  {confidence}%
                </span>
              )}
            </div>
            <p className="text-xs pl-7" style={{ color: `${cfg.color}80` }}>{cfg.sublabel}</p>
          </div>
          <span className="text-xs text-slate-600 font-mono shrink-0">{(processingMs / 1000).toFixed(1)}s</span>
        </div>

        {question && <p className="text-sm text-slate-400 italic border-t border-white/5 pt-3">"{question}"</p>}
        <p className="text-sm text-slate-300 leading-relaxed">{finalSummary}</p>

        <p className="text-[10px] text-slate-600 font-mono truncate">{filename}</p>
      </motion.div>

      {/* ── Visual Analysis ──────────────────────────────────── */}
      <Card delay={0.1}>
        <div className="flex items-center gap-2 mb-1">
          <Cpu className="w-4 h-4 text-indigo-400" />
          <Label text="Visual Analysis" />
        </div>

        <div className="space-y-3">
          {/* AI Generation */}
          {aiGeneration.isLikelyAIGenerated || aiGeneration.confidence >= 15 ? (
            <div className="space-y-1.5">
              <div className="flex justify-between text-xs">
                <span className="text-slate-400">AI-generated</span>
                <span className="font-bold text-purple-400">{aiGeneration.confidence}%</span>
              </div>
              <ScoreBar value={aiGeneration.confidence} color="#c084fc" />
              {aiGeneration.detectedGenerators.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-0.5">
                  {aiGeneration.detectedGenerators.slice(0, 2).map((g) => (
                    <span key={g.name} className="text-xs px-2 py-0.5 rounded-full bg-white/5 border border-white/5 text-slate-400">
                      {g.name} · {g.confidence}%
                    </span>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <div className="flex items-center justify-between">
              <span className="text-xs text-slate-400">AI generation</span>
              <span className="text-xs font-semibold text-emerald-400">None detected</span>
            </div>
          )}

          {/* Manipulation */}
          {manipulation.isLikelyManipulated || manipulation.confidence >= 15 ? (
            <div className="space-y-1.5">
              <div className="flex justify-between text-xs">
                <span className="text-slate-400">Manipulation</span>
                <span className="font-bold text-orange-400">{manipulation.confidence}%</span>
              </div>
              <ScoreBar value={manipulation.confidence} color="#fb923c" />
            </div>
          ) : (
            <div className="flex items-center justify-between">
              <span className="text-xs text-slate-400">Manipulation</span>
              <span className="text-xs font-semibold text-emerald-400">None detected</span>
            </div>
          )}
        </div>
      </Card>

      {/* ── Event Fact-Check ─────────────────────────────────── */}
      {primaryEv && evLabel && (
        <Card delay={0.2}>
          <div className="flex items-center gap-2 mb-1">
            <Search className="w-4 h-4 text-indigo-400" />
            <Label text="Event Fact-Check" />
          </div>

          <div
            className="rounded-xl p-4 space-y-3"
            style={{ background: `${evColor}0a`, border: `1px solid ${evColor}25` }}
          >
            <div className="flex items-start justify-between gap-3">
              <p className="text-sm text-slate-300 leading-snug flex-1">"{primaryEv.claim}"</p>
              <span
                className="text-xs font-bold shrink-0 px-2 py-0.5 rounded-full"
                style={{ color: evColor, background: `${evColor}15` }}
              >
                {evLabel}
              </span>
            </div>

            {evConfidence !== null && (
              <div className="space-y-1">
                <div className="flex justify-between text-xs">
                  <span className="text-slate-600">Evidence strength</span>
                  <span className="font-bold" style={{ color: evColor }}>{evConfidence}%</span>
                </div>
                <ScoreBar value={evConfidence} color={evColor} />
              </div>
            )}

            {primaryEv.result.status === 'unverifiable' && (
              <p className="text-xs text-slate-500 border-t border-white/5 pt-2">
                No credible sources found to verify this claim.
              </p>
            )}
            {primaryEv.result.status === 'error' && (
              <p className="text-xs text-slate-500 border-t border-white/5 pt-2">
                {primaryEv.result.error.message}
              </p>
            )}

            {verifiedSources.length > 0 && (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {verifiedSources.map((s) => (
                  <span key={s.id} className="text-[10px] px-2 py-0.5 rounded-full bg-white/5 border border-white/5 text-slate-500">
                    {s.domain}
                  </span>
                ))}
              </div>
            )}
          </div>
        </Card>
      )}

      {/* ── Key Evidence ─────────────────────────────────────── */}
      {evidenceBullets.length > 0 && (
        <Card delay={0.3}>
          <Label text="Key Evidence" />
          <ul className="space-y-2">
            {evidenceBullets.slice(0, 3).map((b, i) => (
              <li key={i} className="flex items-start gap-2 text-sm text-slate-300">
                <span className="text-indigo-400 shrink-0 mt-0.5">•</span>
                <span className="leading-snug">{b}</span>
              </li>
            ))}
          </ul>
        </Card>
      )}

    </PageShell>
  );
}

// ─── Layout shell ─────────────────────────────────────────────
function PageShell({ children, onBack }: { children: React.ReactNode; onBack: () => void }) {
  return (
    <div className="min-h-screen bg-[#07070f] text-[#f1f5f9]">
      <div className="fixed inset-0 pointer-events-none">
        <div
          className="absolute rounded-full opacity-[0.06] blur-[120px] w-[700px] h-[700px]"
          style={{ background: 'radial-gradient(circle, #6366f1, transparent)', top: '-15%', left: '-10%' }}
        />
      </div>
      <nav className="relative z-10 flex items-center gap-4 px-6 py-5 max-w-3xl mx-auto">
        <button onClick={onBack} className="flex items-center gap-2 text-sm text-slate-400 hover:text-white transition-colors">
          <ArrowLeft className="w-4 h-4" /> Back
        </button>
        <div className="flex items-center gap-2 ml-auto">
          <div className="flex items-center justify-center w-6 h-6 rounded-md bg-indigo-600/80">
            <Shield className="w-3 h-3 text-white" />
          </div>
          <span className="text-sm font-semibold text-white">TRUTH<span className="text-indigo-400">.AI</span></span>
        </div>
      </nav>
      <main className="relative z-10 max-w-3xl mx-auto px-6 pb-20 space-y-4">
        {children}
      </main>
    </div>
  );
}
