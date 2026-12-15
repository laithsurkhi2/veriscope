'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { motion } from 'framer-motion';
import { Shield, Video, ArrowLeft, Clock, Sparkles } from 'lucide-react';

interface VideoPending {
  name: string;
  size: number;
}

function formatSize(bytes: number): string {
  const mb = bytes / (1024 * 1024);
  return mb >= 1 ? `${mb.toFixed(1)} MB` : `${(bytes / 1024).toFixed(0)} KB`;
}

export default function VideoVerifyPage() {
  const router = useRouter();
  const [pending, setPending] = useState<VideoPending | null>(null);

  useEffect(() => {
    const raw = sessionStorage.getItem('videoPending');
    if (raw) {
      try { setPending(JSON.parse(raw) as VideoPending); } catch { /* ignore */ }
    }
  }, []);

  return (
    <div className="min-h-screen" style={{ background: '#080c14' }}>
      {/* Ambient glow */}
      <div className="fixed inset-0 z-0 pointer-events-none overflow-hidden">
        <div className="absolute rounded-full opacity-[0.07] blur-[140px]"
          style={{ width: 800, height: 800, background: 'radial-gradient(circle, #6366f1, transparent 70%)', top: '-20%', left: '-10%' }} />
        <div className="absolute rounded-full opacity-[0.05] blur-[120px]"
          style={{ width: 600, height: 600, background: 'radial-gradient(circle, #a78bfa, transparent 70%)', bottom: '-10%', right: '-5%' }} />
      </div>

      {/* Nav */}
      <nav className="relative z-20 flex items-center gap-3 px-6 py-5 max-w-3xl mx-auto">
        <button
          onClick={() => router.push('/')}
          className="flex items-center gap-1.5 text-sm text-slate-400 hover:text-white transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          Back
        </button>
        <span className="text-slate-700">·</span>
        <div className="flex items-center gap-2">
          <div className="flex items-center justify-center w-5 h-5 rounded-md bg-indigo-600">
            <Shield className="w-3 h-3 text-white" />
          </div>
          <span className="text-sm font-semibold text-white tracking-tight">
            Veri<span className="text-indigo-400">scope</span>
          </span>
        </div>
      </nav>

      <main className="relative z-10 max-w-xl mx-auto px-4 pt-16 pb-24 space-y-5">

        {/* Coming soon card */}
        <motion.div
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
          className="rounded-2xl overflow-hidden"
          style={{ background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.07)' }}
        >
          {/* Header bar */}
          <div className="px-6 py-5 border-b border-white/5 flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl flex items-center justify-center"
              style={{ background: 'rgba(99,102,241,0.15)', border: '1px solid rgba(99,102,241,0.25)' }}>
              <Video className="w-4 h-4 text-indigo-400" />
            </div>
            <div>
              <p className="text-xs text-slate-500 uppercase tracking-wider font-semibold mb-0.5">Video Analysis</p>
              {pending ? (
                <p className="text-sm text-white font-medium truncate max-w-xs">{pending.name}</p>
              ) : (
                <p className="text-sm text-slate-400">No file selected</p>
              )}
            </div>
            {pending && (
              <span className="ml-auto text-xs text-slate-600 font-mono shrink-0">{formatSize(pending.size)}</span>
            )}
          </div>

          {/* Body */}
          <div className="px-6 py-8 text-center space-y-5">
            {/* Animated icon */}
            <div className="flex items-center justify-center">
              <motion.div
                animate={{ scale: [1, 1.08, 1], opacity: [0.7, 1, 0.7] }}
                transition={{ duration: 2.4, repeat: Infinity, ease: 'easeInOut' }}
                className="w-16 h-16 rounded-2xl flex items-center justify-center"
                style={{ background: 'rgba(99,102,241,0.12)', border: '1px solid rgba(99,102,241,0.2)' }}
              >
                <Sparkles className="w-7 h-7 text-indigo-400" />
              </motion.div>
            </div>

            <div className="space-y-2">
              <h2 className="text-xl font-black tracking-tight text-white">Video analysis coming soon</h2>
              <p className="text-sm text-slate-400 leading-relaxed max-w-sm mx-auto">
                We're building deep-fake detection, frame-by-frame forensics, and audio analysis for video content. Stay tuned.
              </p>
            </div>

            {/* Feature preview pills */}
            <div className="flex flex-wrap gap-2 justify-center pt-2">
              {[
                'Deepfake detection',
                'Face swap analysis',
                'Audio authenticity',
                'Frame forensics',
                'Metadata inspection',
              ].map((f) => (
                <span key={f}
                  className="text-xs px-3 py-1.5 rounded-full text-slate-400"
                  style={{ background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.07)' }}
                >
                  {f}
                </span>
              ))}
            </div>
          </div>

          {/* Footer */}
          <div className="px-6 py-4 border-t border-white/5 flex items-center gap-2 text-xs text-slate-600">
            <Clock className="w-3.5 h-3.5" />
            <span>Expected availability — Q3 2026</span>
          </div>
        </motion.div>

        {/* Back CTA */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.3 }}
          className="text-center"
        >
          <button
            onClick={() => router.push('/')}
            className="text-sm text-slate-500 hover:text-indigo-400 transition-colors"
          >
            ← Analyse an image or claim instead
          </button>
        </motion.div>
      </main>
    </div>
  );
}
