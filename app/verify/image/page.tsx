'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { motion } from 'framer-motion';
import {
  Shield, ArrowLeft, CheckCircle, XCircle, AlertTriangle,
  HelpCircle, Eye, Cpu, Search, FileImage, Users, Package, Globe,
} from 'lucide-react';
import type { ImageAnalysisPipelineResult } from '@/lib/image-analysis/types';
import type { VerificationResult } from '@/lib/types/domain';

// ─── Final verdict config ─────────────────────────────────────
// These verdicts reflect combined visual + factual analysis.
// "Real" requires event fact-checks to pass, not just visual realism.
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
  TRUE:         '#4ade80',
  LIKELY_TRUE:  '#a3e635',
  MIXED:        '#fbbf24',
  LIKELY_FALSE: '#fb923c',
  FALSE:        '#f87171',
  UNVERIFIABLE: '#94a3b8',
} as const;

const VERDICT_LABELS = {
  TRUE:         'True',
  LIKELY_TRUE:  'Likely True',
  MIXED:        'Mixed',
  LIKELY_FALSE: 'Likely False',
  FALSE:        'False',
  UNVERIFIABLE: 'Unverifiable',
} as const;

const SEVERITY_DOT = { low: '#4ade80', medium: '#fbbf24', high: '#f87171' } as const;

type StoredResult = {
  ok: boolean;
  data?: { requestId: string; filename: string; question?: string; result: ImageAnalysisPipelineResult };
  durationMs?: number;
  error?: { message: string };
};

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

function SectionCard({ children, delay = 0 }: { children: React.ReactNode; delay?: number }) {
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

function SectionHeading({ Icon, label }: { Icon: React.ElementType; label: string }) {
  return (
    <div className="flex items-center gap-2">
      <Icon className="w-4 h-4 text-indigo-400" />
      <p className="text-xs text-slate-400 font-semibold uppercase tracking-wider">{label}</p>
    </div>
  );
}

function EventVerdictCard({ claim, result }: { claim: string; result: VerificationResult }) {
  const verdictKey = (result.status === 'verified' || result.status === 'contested')
    ? result.verdict.label as keyof typeof VERDICT_COLORS
    : result.status === 'unverifiable'
    ? 'UNVERIFIABLE'
    : null;

  const color = verdictKey ? (VERDICT_COLORS[verdictKey] ?? '#94a3b8') : '#94a3b8';
  const label = verdictKey ? (VERDICT_LABELS[verdictKey] ?? 'Error') : 'Error';

  const summary = (result.status === 'verified' || result.status === 'contested')
    ? result.verdict.shortSummary
    : result.status === 'unverifiable'
    ? 'No credible sources found to verify this claim.'
    : result.status === 'error'
    ? result.error.message
    : '';

  const confidence = (result.status === 'verified' || result.status === 'contested')
    ? result.verdict.confidence
    : null;

  return (
    <div
      className="rounded-xl p-4 space-y-3"
      style={{ background: `${color}0a`, border: `1px solid ${color}25` }}
    >
      <div className="flex items-start justify-between gap-3">
        <p className="text-sm text-slate-300 leading-snug flex-1">"{claim}"</p>
        <span className="text-xs font-bold shrink-0 px-2 py-0.5 rounded-full" style={{ color, background: `${color}15` }}>
          {label}
        </span>
      </div>

      {confidence !== null && (
        <div className="space-y-1">
          <div className="flex justify-between text-xs">
            <span className="text-slate-600">Evidence strength</span>
            <span className="font-bold" style={{ color }}>{confidence}%</span>
          </div>
          <ScoreBar value={confidence} color={color} />
        </div>
      )}

      {summary && (
        <p className="text-xs text-slate-500 leading-relaxed border-t border-white/5 pt-2">{summary}</p>
      )}

      {(result.status === 'verified' || result.status === 'contested') && result.sources.length > 0 && (
        <div className="flex flex-wrap gap-1.5 pt-1">
          {result.sources.slice(0, 3).map((s) => (
            <span key={s.id} className="text-[10px] px-2 py-0.5 rounded-full bg-white/5 border border-white/5 text-slate-500">
              {s.domain}
            </span>
          ))}
        </div>
      )}
    </div>
  );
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
  const {
    aiGeneration, manipulation, metadata, reverseSearch,
    claimExtraction, eventVerifications,
    finalVerdict, finalSummary, processingMs,
  } = result;

  const cfg = FINAL_VERDICT_CONFIG[finalVerdict] ?? FINAL_VERDICT_CONFIG.uncertain;

  return (
    <PageShell onBack={() => router.push('/')}>

      {/* ── Main verdict header ──────────────────────────────── */}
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
              <span className="text-xl font-black tracking-tight" style={{ color: cfg.color }}>{cfg.label}</span>
            </div>
            <p className="text-xs font-medium pl-7" style={{ color: `${cfg.color}99` }}>{cfg.sublabel}</p>
          </div>
          <span className="text-xs text-slate-500 font-mono shrink-0">{(processingMs / 1000).toFixed(1)}s</span>
        </div>

        <p className="text-xs text-slate-500 font-mono truncate">Image: {filename}</p>
        {question && <p className="text-sm text-slate-300 italic">"{question}"</p>}

        <p className="text-sm text-slate-300 leading-relaxed">{finalSummary}</p>
      </motion.div>

      {/* ── Event verification (Stage 2) ─────────────────────── */}
      {claimExtraction && (
        <SectionCard delay={0.15}>
          <SectionHeading Icon={Globe} label="Event Verification" />

          <p className="text-sm text-slate-300 leading-relaxed">{claimExtraction.description}</p>

          <div className="grid grid-cols-1 gap-2">
            {claimExtraction.entities.people.length > 0 && (
              <div className="flex items-start gap-2">
                <Users className="w-3.5 h-3.5 text-slate-600 shrink-0 mt-0.5" />
                <div>
                  <p className="text-[10px] text-slate-600 uppercase tracking-wider mb-0.5">People</p>
                  <p className="text-xs text-slate-400">{claimExtraction.entities.people.join(', ')}</p>
                </div>
              </div>
            )}
            {claimExtraction.entities.objects.length > 0 && (
              <div className="flex items-start gap-2">
                <Package className="w-3.5 h-3.5 text-slate-600 shrink-0 mt-0.5" />
                <div>
                  <p className="text-[10px] text-slate-600 uppercase tracking-wider mb-0.5">Objects</p>
                  <p className="text-xs text-slate-400">{claimExtraction.entities.objects.join(', ')}</p>
                </div>
              </div>
            )}
            {claimExtraction.entities.impliedEvent && (
              <div className="flex items-start gap-2">
                <Globe className="w-3.5 h-3.5 text-slate-600 shrink-0 mt-0.5" />
                <div>
                  <p className="text-[10px] text-slate-600 uppercase tracking-wider mb-0.5">Implied event</p>
                  <p className="text-xs text-slate-400">{claimExtraction.entities.impliedEvent}</p>
                </div>
              </div>
            )}
          </div>

          {eventVerifications && eventVerifications.length > 0 && (
            <div className="space-y-3 pt-2 border-t border-white/5">
              <p className="text-[10px] text-slate-600 font-semibold uppercase tracking-wider">Claims verified against live sources</p>
              {eventVerifications.map((ev, i) => (
                <EventVerdictCard key={i} claim={ev.claim} result={ev.result} />
              ))}
            </div>
          )}

          {(!eventVerifications || eventVerifications.length === 0) && claimExtraction.claims.length > 0 && (
            <div className="pt-2 border-t border-white/5">
              <p className="text-[10px] text-slate-600 font-semibold uppercase tracking-wider mb-2">Claims extracted</p>
              {claimExtraction.claims.map((c, i) => (
                <p key={i} className="text-xs text-slate-400 py-1">• {c}</p>
              ))}
              <p className="text-xs text-slate-600 mt-2 italic">Event verification did not return results.</p>
            </div>
          )}
        </SectionCard>
      )}

      {/* ── Visual analysis (Stage 1) ────────────────────────── */}
      <SectionCard delay={0.25}>
        <SectionHeading Icon={Cpu} label="Visual Analysis" />

        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-sm text-slate-300">
              {aiGeneration.isLikelyAIGenerated ? 'Likely AI-generated' : 'Likely not AI-generated'}
            </span>
            <span className={`text-sm font-bold ${aiGeneration.isLikelyAIGenerated ? 'text-purple-400' : 'text-emerald-400'}`}>
              {aiGeneration.confidence}%
            </span>
          </div>
          <ScoreBar value={aiGeneration.confidence} color={aiGeneration.isLikelyAIGenerated ? '#c084fc' : '#4ade80'} />

          {aiGeneration.detectedGenerators.length > 0 && (
            <div className="flex flex-wrap gap-1.5 pt-1">
              {aiGeneration.detectedGenerators.map((g) => (
                <span key={g.name} className="text-xs px-2 py-0.5 rounded-full bg-white/5 border border-white/5 text-slate-400">
                  {g.name} ({g.confidence}%)
                </span>
              ))}
            </div>
          )}
        </div>

        <div className="space-y-2 pt-3 border-t border-white/5">
          <div className="flex items-center gap-2 mb-1">
            <Eye className="w-3.5 h-3.5 text-slate-600" />
            <p className="text-[10px] text-slate-600 font-semibold uppercase tracking-wider">Manipulation</p>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-sm text-slate-300">
              {manipulation.isLikelyManipulated ? 'Signs of manipulation found' : 'No manipulation detected'}
            </span>
            <span className={`text-sm font-bold ${manipulation.isLikelyManipulated ? 'text-orange-400' : 'text-emerald-400'}`}>
              {manipulation.confidence}%
            </span>
          </div>
          <ScoreBar value={manipulation.confidence} color={manipulation.isLikelyManipulated ? '#fb923c' : '#4ade80'} />
        </div>

        {(aiGeneration.artifacts.length > 0 || manipulation.signals.length > 0) && (
          <div className="space-y-1.5 pt-3 border-t border-white/5">
            <p className="text-[10px] text-slate-600 font-semibold uppercase tracking-wider">Detected signals</p>
            {[...aiGeneration.artifacts, ...manipulation.signals].map((a, i) => (
              <div key={i} className="flex items-start gap-2 text-xs text-slate-400">
                <span className="mt-1.5 w-1.5 h-1.5 rounded-full shrink-0" style={{ background: SEVERITY_DOT[a.severity] }} />
                <span className="font-medium text-slate-300">{a.type.replace(/_/g, ' ')}</span>
                <span>— {a.description}</span>
              </div>
            ))}
          </div>
        )}
      </SectionCard>

      {/* ── Reverse search ───────────────────────────────────── */}
      {(reverseSearch.matchedUrls.length > 0 || reverseSearch.contextualClaims.length > 0) && (
        <SectionCard delay={0.35}>
          <SectionHeading Icon={Search} label="Reverse Image Search" />
          {reverseSearch.earliestKnownDate && (
            <p className="text-xs text-slate-400">Earliest known: <span className="text-slate-200">{reverseSearch.earliestKnownDate}</span></p>
          )}
          {reverseSearch.matchedUrls.slice(0, 3).map((m, i) => (
            <div key={i} className="text-xs text-slate-500">
              <span className="text-slate-300">{m.domain}</span> — {m.similarity}% match
            </div>
          ))}
          {reverseSearch.contextualClaims.map((c, i) => (
            <p key={i} className="text-xs text-slate-400">• {c}</p>
          ))}
        </SectionCard>
      )}

      {/* ── Metadata ─────────────────────────────────────────── */}
      <SectionCard delay={0.4}>
        <SectionHeading Icon={FileImage} label="Image Metadata" />
        <div className="grid grid-cols-2 gap-3 text-xs">
          {([
            ['Dimensions', `${metadata.width} × ${metadata.height} px`],
            ['Format', metadata.format.toUpperCase()],
            ['Size', `${(metadata.sizeBytes / 1024).toFixed(0)} KB`],
            ['EXIF data', metadata.hasExif ? 'Present' : 'Not found'],
            ...(metadata.colorSpace ? [['Color space', metadata.colorSpace]] : []),
          ] as [string, string][]).map(([label, value]) => (
            <div key={label}>
              <p className="text-slate-600">{label}</p>
              <p className="text-slate-300 font-medium mt-0.5">{value}</p>
            </div>
          ))}
        </div>
      </SectionCard>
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
