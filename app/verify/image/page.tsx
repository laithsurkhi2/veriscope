'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { motion } from 'framer-motion';
import {
  Shield, ArrowLeft, CheckCircle, XCircle, AlertTriangle,
  HelpCircle, Eye, Cpu, Search, FileImage,
} from 'lucide-react';
import type { ImageAnalysisPipelineResult } from '@/lib/image-analysis/types';

// ─── Assessment config ────────────────────────────────────────
const ASSESSMENT_CONFIG = {
  authentic:          { label: 'Authentic',          color: '#4ade80', bg: 'rgba(74,222,128,0.08)',  ring: 'rgba(74,222,128,0.2)',  Icon: CheckCircle },
  likely_ai:          { label: 'Likely AI-Generated',color: '#f87171', bg: 'rgba(248,113,113,0.08)',ring: 'rgba(248,113,113,0.2)', Icon: Cpu },
  likely_manipulated: { label: 'Likely Manipulated', color: '#fb923c', bg: 'rgba(251,146,60,0.08)', ring: 'rgba(251,146,60,0.2)',  Icon: AlertTriangle },
  out_of_context:     { label: 'Out of Context',     color: '#fbbf24', bg: 'rgba(251,191,36,0.08)', ring: 'rgba(251,191,36,0.2)',  Icon: AlertTriangle },
  unverifiable:       { label: 'Unverifiable',       color: '#94a3b8', bg: 'rgba(148,163,184,0.08)',ring: 'rgba(148,163,184,0.2)', Icon: HelpCircle },
} as const;

const SEVERITY_COLOR = { low: '#4ade80', medium: '#fbbf24', high: '#f87171' };

interface StoredResult {
  ok: boolean;
  data?: { requestId: string; filename: string; question?: string; result: ImageAnalysisPipelineResult };
  durationMs?: number;
  error?: { message: string };
}

function ScoreBar({ value, color }: { value: number; color: string }) {
  return (
    <div className="h-1.5 rounded-full bg-black/20 overflow-hidden">
      <motion.div
        className="h-full rounded-full"
        style={{ background: color }}
        initial={{ width: 0 }}
        animate={{ width: `${value}%` }}
        transition={{ duration: 1.0, ease: [0.22, 1, 0.36, 1], delay: 0.3 }}
      />
    </div>
  );
}

export default function ImageVerifyPage() {
  const router = useRouter();
  const [data, setData] = useState<StoredResult | null>(null);

  useEffect(() => {
    const raw = sessionStorage.getItem('imageAnalysisResult');
    if (!raw) { router.push('/'); return; }
    try {
      setData(JSON.parse(raw));
    } catch {
      router.push('/');
    }
  }, [router]);

  if (!data) {
    return <div className="min-h-screen bg-[#07070f]" />;
  }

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
  const { aiGeneration, manipulation, assessment, metadata, reverseSearch, processingMs } = result;

  const verdictKey = assessment.verdict as keyof typeof ASSESSMENT_CONFIG;
  const cfg = ASSESSMENT_CONFIG[verdictKey] ?? ASSESSMENT_CONFIG.unverifiable;
  const confidence = assessment.verdict !== 'unverifiable' ? (assessment as { confidence: number }).confidence : null;

  return (
    <PageShell onBack={() => router.push('/')}>
      {/* Assessment header */}
      <motion.div
        initial={{ opacity: 0, scale: 0.97, y: 16 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
        className="rounded-2xl p-6 space-y-5"
        style={{ background: cfg.bg, border: `1px solid ${cfg.ring}` }}
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <cfg.Icon className="w-5 h-5" style={{ color: cfg.color }} />
            <span className="text-lg font-black tracking-tight" style={{ color: cfg.color }}>{cfg.label}</span>
          </div>
          <span className="text-xs text-slate-500 font-mono">{(processingMs / 1000).toFixed(1)}s</span>
        </div>

        <p className="text-xs text-slate-500 font-mono truncate">Image: {filename}</p>
        {question && (
          <p className="text-sm text-slate-300 italic">"{question}"</p>
        )}

        {confidence !== null && (
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-500">Overall confidence</span>
              <span className="font-bold tabular-nums" style={{ color: cfg.color }}>{confidence}%</span>
            </div>
            <ScoreBar value={confidence} color={cfg.color} />
          </div>
        )}

        {assessment.verdict === 'out_of_context' && (
          <p className="text-xs text-slate-400 italic">"{(assessment as { originalContext: string }).originalContext}"</p>
        )}
        {assessment.verdict === 'unverifiable' && (
          <p className="text-xs text-slate-400">{(assessment as { reason: string }).reason}</p>
        )}
      </motion.div>

      {/* AI detection */}
      <motion.div
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.2, duration: 0.5 }}
        className="glass rounded-2xl p-6 space-y-4"
      >
        <div className="flex items-center gap-2 mb-1">
          <Cpu className="w-4 h-4 text-indigo-400" />
          <p className="text-xs text-slate-400 font-semibold uppercase tracking-wider">AI Detection</p>
        </div>

        <div className="flex items-center justify-between">
          <span className="text-sm text-slate-300">
            {aiGeneration.isLikelyAIGenerated ? 'Likely AI-generated' : 'Likely not AI-generated'}
          </span>
          <span className={`text-sm font-bold ${aiGeneration.isLikelyAIGenerated ? 'text-red-400' : 'text-emerald-400'}`}>
            {aiGeneration.confidence}%
          </span>
        </div>
        <ScoreBar value={aiGeneration.confidence} color={aiGeneration.isLikelyAIGenerated ? '#f87171' : '#4ade80'} />

        {aiGeneration.detectedGenerators.length > 0 && (
          <div className="flex flex-wrap gap-2 pt-1">
            {aiGeneration.detectedGenerators.map((g) => (
              <span key={g.name} className="text-xs px-2 py-0.5 rounded-full bg-white/5 border border-white/5 text-slate-400">
                {g.name} ({g.confidence}%)
              </span>
            ))}
          </div>
        )}

        {aiGeneration.artifacts.length > 0 && (
          <div className="space-y-2 pt-2 border-t border-white/5">
            <p className="text-xs text-slate-600 font-medium uppercase tracking-wider">Detected artifacts</p>
            {aiGeneration.artifacts.map((a, i) => (
              <div key={i} className="flex items-start gap-2 text-xs text-slate-400">
                <span
                  className="mt-1 w-1.5 h-1.5 rounded-full shrink-0"
                  style={{ background: SEVERITY_COLOR[a.severity] }}
                />
                <div>
                  <span className="font-medium text-slate-300">{a.type.replace(/_/g, ' ')}</span>
                  {' — '}{a.description}
                </div>
              </div>
            ))}
          </div>
        )}
      </motion.div>

      {/* Manipulation detection */}
      <motion.div
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.3, duration: 0.5 }}
        className="glass rounded-2xl p-6 space-y-4"
      >
        <div className="flex items-center gap-2 mb-1">
          <Eye className="w-4 h-4 text-indigo-400" />
          <p className="text-xs text-slate-400 font-semibold uppercase tracking-wider">Manipulation Detection</p>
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

        {manipulation.signals.length > 0 && (
          <div className="space-y-2 pt-2 border-t border-white/5">
            <p className="text-xs text-slate-600 font-medium uppercase tracking-wider">Signals</p>
            {manipulation.signals.map((s, i) => (
              <div key={i} className="flex items-start gap-2 text-xs text-slate-400">
                <span
                  className="mt-1 w-1.5 h-1.5 rounded-full shrink-0"
                  style={{ background: SEVERITY_COLOR[s.severity] }}
                />
                <div>
                  <span className="font-medium text-slate-300">{s.type.replace(/_/g, ' ')}</span>
                  {' — '}{s.description}
                </div>
              </div>
            ))}
          </div>
        )}
      </motion.div>

      {/* Reverse search */}
      {(reverseSearch.matchedUrls.length > 0 || reverseSearch.contextualClaims.length > 0) && (
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.4, duration: 0.5 }}
          className="glass rounded-2xl p-6 space-y-3"
        >
          <div className="flex items-center gap-2 mb-1">
            <Search className="w-4 h-4 text-indigo-400" />
            <p className="text-xs text-slate-400 font-semibold uppercase tracking-wider">Reverse Image Search</p>
          </div>
          {reverseSearch.earliestKnownDate && (
            <p className="text-xs text-slate-400">Earliest known date: <span className="text-slate-200">{reverseSearch.earliestKnownDate}</span></p>
          )}
          {reverseSearch.matchedUrls.slice(0, 3).map((m, i) => (
            <div key={i} className="text-xs text-slate-500">
              <span className="text-slate-300">{m.domain}</span> — {m.similarity}% match
            </div>
          ))}
          {reverseSearch.contextualClaims.length > 0 && (
            <div className="space-y-1 pt-2 border-t border-white/5">
              {reverseSearch.contextualClaims.map((c, i) => (
                <p key={i} className="text-xs text-slate-400">• {c}</p>
              ))}
            </div>
          )}
        </motion.div>
      )}

      {/* Metadata */}
      <motion.div
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.5, duration: 0.5 }}
        className="glass rounded-2xl p-6"
      >
        <div className="flex items-center gap-2 mb-4">
          <FileImage className="w-4 h-4 text-indigo-400" />
          <p className="text-xs text-slate-400 font-semibold uppercase tracking-wider">Image Metadata</p>
        </div>
        <div className="grid grid-cols-2 gap-3 text-xs">
          {[
            ['Dimensions', `${metadata.width} × ${metadata.height} px`],
            ['Format', metadata.format.toUpperCase()],
            ['Size', `${(metadata.sizeBytes / 1024).toFixed(0)} KB`],
            ['EXIF data', metadata.hasExif ? 'Present' : 'Not found'],
            ...(metadata.colorSpace ? [['Color space', metadata.colorSpace]] : []),
          ].map(([label, value]) => (
            <div key={label}>
              <p className="text-slate-600">{label}</p>
              <p className="text-slate-300 font-medium mt-0.5">{value}</p>
            </div>
          ))}
        </div>
      </motion.div>
    </PageShell>
  );
}

function PageShell({ children, onBack }: { children: React.ReactNode; onBack: () => void }) {
  return (
    <div className="min-h-screen bg-[#07070f] text-[#f1f5f9]">
      <div className="fixed inset-0 pointer-events-none">
        <div className="absolute rounded-full opacity-[0.06] blur-[120px] w-[700px] h-[700px]" style={{ background: 'radial-gradient(circle, #6366f1, transparent)', top: '-15%', left: '-10%' }} />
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
