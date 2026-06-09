'use client';

import { useState, useRef } from 'react';
import { motion, useInView, AnimatePresence } from 'framer-motion';
import {
  Shield, ArrowRight, Zap, Globe, Image as ImageIcon,
  FileText, Share2, CheckCircle, ExternalLink,
  TrendingUp, Lock, Sparkles, Upload, X,
} from 'lucide-react';

// ─── Types ────────────────────────────────────────────────────
type InputMode = 'text' | 'url' | 'social' | 'image';
const API_INPUT_TYPE: Record<InputMode, string> = {
  text: 'text', url: 'url', social: 'social_post', image: 'image',
};
type Verdict = 'TRUE' | 'LIKELY_TRUE' | 'MIXED' | 'LIKELY_FALSE' | 'FALSE' | 'UNVERIFIABLE';

// ─── Config ───────────────────────────────────────────────────
const VERDICT_STYLE: Record<Verdict, { label: string; color: string; bg: string; dot: string }> = {
  TRUE:          { label: 'True',          color: '#4ade80', bg: 'rgba(74,222,128,0.08)',  dot: '#22c55e' },
  LIKELY_TRUE:   { label: 'Likely True',   color: '#a3e635', bg: 'rgba(163,230,53,0.08)',  dot: '#84cc16' },
  MIXED:         { label: 'Mixed',         color: '#fbbf24', bg: 'rgba(251,191,36,0.08)',  dot: '#f59e0b' },
  LIKELY_FALSE:  { label: 'Likely False',  color: '#fb923c', bg: 'rgba(251,146,60,0.08)',  dot: '#f97316' },
  FALSE:         { label: 'False',         color: '#f87171', bg: 'rgba(248,113,113,0.08)', dot: '#ef4444' },
  UNVERIFIABLE:  { label: 'Unverifiable',  color: '#94a3b8', bg: 'rgba(148,163,184,0.08)', dot: '#64748b' },
};

const MODES: { id: InputMode; label: string; Icon: typeof FileText; placeholder: string }[] = [
  { id: 'text',   label: 'Text',        Icon: FileText,   placeholder: 'Paste any claim or statement to verify…' },
  { id: 'url',    label: 'URL',         Icon: Globe,      placeholder: 'Paste a news article or web page URL…' },
  { id: 'social', label: 'Social post', Icon: Share2,     placeholder: 'Paste a tweet, caption, or social link…' },
  { id: 'image',  label: 'Image',       Icon: ImageIcon,  placeholder: 'Paste an image URL or drop a file…' },
];

const SUGGESTIONS = [
  '"The Great Wall is visible from space"',
  '"mRNA vaccines alter DNA permanently"',
  '"NASA faked the moon landing"',
];

const DEMO = {
  claim: '"mRNA vaccines permanently alter your DNA"',
  verdict: 'FALSE' as Verdict,
  confidence: 96,
  processingMs: 2341,
  summary:
    'mRNA never enters the cell nucleus and has no mechanism to interact with DNA. It degrades within days of injection. This claim contradicts foundational molecular biology.',
  sources: [
    { name: 'Nature Medicine', tag: 'Journal',    stance: 'contradicts' },
    { name: 'World Health Organization', tag: 'Gov', stance: 'contradicts' },
    { name: 'NIH / NCI',       tag: 'Gov',        stance: 'contradicts' },
    { name: 'CDC',             tag: 'Gov',        stance: 'contradicts' },
  ],
};

const FEATURES = [
  {
    Icon: Zap,
    title: 'Breaking news',
    desc: 'Verify claims the moment they surface — before they go viral.',
    color: '#fbbf24',
  },
  {
    Icon: Share2,
    title: 'Viral social posts',
    desc: 'Paste any tweet, caption, or link and get a verdict in seconds.',
    color: '#a78bfa',
  },
  {
    Icon: ImageIcon,
    title: 'AI image detection',
    desc: 'Detect AI-generated or manipulated media with Gemini 2.5 vision.',
    color: '#38bdf8',
  },
  {
    Icon: CheckCircle,
    title: 'Cited sources',
    desc: 'Every verdict is backed by ranked, credibility-scored evidence.',
    color: '#4ade80',
  },
];

const STATS = [
  { value: '128K+', label: 'Claims verified' },
  { value: '99.2%', label: 'Accuracy rate' },
  { value: '<3s',   label: 'Average response' },
  { value: '40+',   label: 'Source categories' },
];

// ─── Animation variants ───────────────────────────────────────
const fadeUp = {
  hidden: { opacity: 0, y: 24 },
  show: (i = 0) => ({
    opacity: 1,
    y: 0,
    transition: { duration: 0.55, ease: [0.22, 1, 0.36, 1], delay: i * 0.08 },
  }),
};

// ─── Components ───────────────────────────────────────────────

function Aurora() {
  return (
    <div className="fixed inset-0 z-0 pointer-events-none overflow-hidden">
      <div
        className="absolute rounded-full opacity-[0.09] blur-[140px]"
        style={{ width: 900, height: 900, background: 'radial-gradient(circle, #6366f1, transparent 70%)', top: '-25%', left: '-15%' }}
      />
      <div
        className="absolute rounded-full opacity-[0.06] blur-[120px]"
        style={{ width: 700, height: 700, background: 'radial-gradient(circle, #22d3ee, transparent 70%)', top: '5%', right: '-10%' }}
      />
      <div
        className="absolute rounded-full opacity-[0.05] blur-[100px]"
        style={{ width: 600, height: 600, background: 'radial-gradient(circle, #a78bfa, transparent 70%)', bottom: '-10%', left: '35%' }}
      />
      {/* Grid overlay */}
      <div
        className="absolute inset-0 opacity-[0.025]"
        style={{
          backgroundImage: 'linear-gradient(rgba(255,255,255,0.05) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.05) 1px, transparent 1px)',
          backgroundSize: '64px 64px',
        }}
      />
    </div>
  );
}

function Nav() {
  return (
    <nav className="relative z-20 flex items-center justify-between px-6 py-5 max-w-6xl mx-auto">
      <div className="flex items-center gap-2.5">
        <div className="flex items-center justify-center w-7 h-7 rounded-lg bg-indigo-600 shadow-lg shadow-indigo-900/50">
          <Shield className="w-3.5 h-3.5 text-white" />
        </div>
        <span className="font-semibold tracking-tight text-white text-sm">
          TRUTH<span className="text-indigo-400">.AI</span>
        </span>
      </div>

      <div className="hidden sm:flex items-center gap-1 px-1 py-1 glass rounded-xl text-sm">
        {['Product', 'How it works', 'Pricing'].map((item) => (
          <a
            key={item}
            href="#"
            className="px-3 py-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/5 transition-all"
          >
            {item}
          </a>
        ))}
      </div>

      <div className="flex items-center gap-3">
        <a href="/sign-in" className="text-sm text-slate-400 hover:text-white transition-colors hidden sm:block">
          Sign in
        </a>
        <a
          href="/sign-up"
          className="flex items-center gap-1.5 text-sm px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-medium transition-all shadow-lg shadow-indigo-900/40 hover:shadow-indigo-900/60"
        >
          Get started <ArrowRight className="w-3.5 h-3.5" />
        </a>
      </div>
    </nav>
  );
}

function SearchBar() {
  const [mode, setMode] = useState<InputMode>('text');
  const [query, setQuery] = useState('');
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imageQuestion, setImageQuestion] = useState('');
  const [isDragging, setIsDragging] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const activeMode = MODES.find((m) => m.id === mode)!;

  const handleFileSelect = (file: File) => {
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setUploadError('Only JPG, PNG, and WEBP images are supported.');
      return;
    }
    if (file.size > 20 * 1024 * 1024) {
      setUploadError('File must be under 20 MB.');
      return;
    }
    setUploadError(null);
    setImageFile(file);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (mode === 'image') {
      if (!imageFile) return;
      setIsUploading(true);
      setUploadError(null);
      try {
        const formData = new FormData();
        formData.append('file', imageFile);
        if (imageQuestion.trim()) formData.append('question', imageQuestion.trim());
        const res = await fetch('/api/image', { method: 'POST', body: formData });
        const json = await res.json();
        if (!json.ok) {
          setUploadError(json.error?.message ?? 'Analysis failed.');
          return;
        }
        sessionStorage.setItem('imageAnalysisResult', JSON.stringify(json));
        window.location.href = '/verify/image';
      } catch {
        setUploadError('Network error. Try again.');
      } finally {
        setIsUploading(false);
      }
      return;
    }

    if (!query.trim()) return;
    window.location.href = `/verify?q=${encodeURIComponent(query)}&type=${API_INPUT_TYPE[mode]}`;
  };

  const canSubmit = mode === 'image' ? !!imageFile && !isUploading : !!query.trim();

  return (
    <div className="w-full max-w-2xl mx-auto">
      {/* Mode tabs */}
      <div className="flex items-center gap-1 mb-2 px-1">
        {MODES.map(({ id, label, Icon }) => (
          <button
            key={id}
            type="button"
            onClick={() => { setMode(id); setImageFile(null); setUploadError(null); }}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${
              mode === id
                ? 'bg-white/10 text-white border border-white/10'
                : 'text-slate-500 hover:text-slate-300'
            }`}
          >
            <Icon className="w-3 h-3" />
            {label}
          </button>
        ))}
      </div>

      {/* Input */}
      <form onSubmit={handleSubmit}>
        <div className="gradient-border rounded-2xl">
          <div className="glass rounded-2xl p-1.5">
            {mode === 'image' ? (
              <>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="hidden"
                  onChange={(e) => { const f = e.target.files?.[0]; if (f) handleFileSelect(f); }}
                />
                <div
                  className={`flex items-center gap-3 px-4 py-4 cursor-pointer transition-all rounded-xl ${
                    isDragging ? 'bg-indigo-500/10 border border-indigo-500/30' : ''
                  }`}
                  onClick={() => fileInputRef.current?.click()}
                  onDragOver={(e) => { e.preventDefault(); setIsDragging(true); }}
                  onDragLeave={() => setIsDragging(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setIsDragging(false);
                    const f = e.dataTransfer.files[0];
                    if (f) handleFileSelect(f);
                  }}
                >
                  <Upload className="w-4 h-4 text-slate-500 shrink-0" />
                  {imageFile ? (
                    <div className="flex items-center gap-2 flex-1 min-w-0">
                      <span className="text-sm text-white truncate">{imageFile.name}</span>
                      <span className="text-xs text-slate-500 shrink-0">({(imageFile.size / 1024).toFixed(0)} KB)</span>
                    </div>
                  ) : (
                    <span className="flex-1 text-sm text-slate-600">
                      Drop image here or <span className="text-indigo-400">browse</span> — JPG, PNG, WEBP
                    </span>
                  )}
                  {imageFile && (
                    <button
                      type="button"
                      className="shrink-0 text-slate-600 hover:text-slate-300 transition-colors"
                      onClick={(e) => { e.stopPropagation(); setImageFile(null); setUploadError(null); }}
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}
                </div>
                {imageFile && (
                  <div className="flex items-center gap-2 px-4 pb-2 border-t border-white/5 mt-1 pt-2">
                    <FileText className="w-3.5 h-3.5 text-slate-600 shrink-0" />
                    <input
                      type="text"
                      value={imageQuestion}
                      onChange={(e) => setImageQuestion(e.target.value)}
                      placeholder="Ask a question about this image (optional)…"
                      className="flex-1 bg-transparent text-sm text-white placeholder-slate-600 outline-none py-1"
                    />
                  </div>
                )}
                <div className="flex justify-end px-2 pb-1 mt-1">
                  <button
                    type="submit"
                    disabled={!canSubmit}
                    className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 disabled:cursor-not-allowed text-white text-sm font-medium transition-all"
                  >
                    {isUploading ? 'Analysing…' : 'Analyse image'}
                    {!isUploading && <ArrowRight className="w-3.5 h-3.5" />}
                  </button>
                </div>
              </>
            ) : (
              <div className="flex items-center gap-2">
                <activeMode.Icon className="w-4 h-4 text-slate-500 ml-4 shrink-0" />
                <AnimatePresence mode="wait">
                  <motion.input
                    key={mode}
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.15 }}
                    type="text"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder={activeMode.placeholder}
                    className="flex-1 bg-transparent py-4 text-white placeholder-slate-600 outline-none text-sm min-w-0"
                  />
                </AnimatePresence>
                <button
                  type="submit"
                  disabled={!canSubmit}
                  className="shrink-0 flex items-center gap-2 px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 disabled:cursor-not-allowed text-white text-sm font-medium transition-all mr-1"
                >
                  Verify <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>
        </div>

        {uploadError && (
          <p className="mt-2 text-xs text-red-400 text-center">{uploadError}</p>
        )}
      </form>

      {/* Suggestions — only for non-image modes */}
      {mode !== 'image' && (
        <div className="flex flex-wrap items-center gap-2 mt-3 justify-center">
          <span className="text-xs text-slate-600">Try:</span>
          {SUGGESTIONS.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setQuery(s.replace(/"/g, ''))}
              className="text-xs text-slate-500 hover:text-indigo-400 transition-colors font-mono"
            >
              {s}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function DemoCard() {
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { once: true, margin: '-80px' });
  const style = VERDICT_STYLE[DEMO.verdict];

  return (
    <motion.div
      ref={ref}
      initial={{ opacity: 0, y: 40, scale: 0.97 }}
      animate={inView ? { opacity: 1, y: 0, scale: 1 } : {}}
      transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1], delay: 0.2 }}
      className="w-full max-w-2xl mx-auto mt-8"
    >
      <div className="glass rounded-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3 border-b border-white/5">
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <span className="pulse-dot w-1.5 h-1.5 rounded-full" style={{ background: style.dot }} />
            Live result preview
          </div>
          <span className="text-xs text-slate-600">{DEMO.processingMs.toLocaleString()}ms</span>
        </div>

        <div className="p-5 space-y-4">
          {/* Claim */}
          <p className="text-sm text-slate-400 font-mono leading-relaxed">{DEMO.claim}</p>

          {/* Verdict + confidence */}
          <div className="flex items-center gap-3">
            <span
              className="text-xs font-bold px-3 py-1.5 rounded-lg tracking-wide uppercase"
              style={{ color: style.color, background: style.bg, border: `1px solid ${style.color}22` }}
            >
              {style.label}
            </span>
            <div className="flex-1 flex items-center gap-3">
              <div className="flex-1 h-1.5 rounded-full bg-white/5 overflow-hidden">
                <motion.div
                  className="h-full rounded-full"
                  style={{ background: style.color }}
                  initial={{ width: 0 }}
                  animate={inView ? { width: `${DEMO.confidence}%` } : {}}
                  transition={{ duration: 1.2, ease: [0.22, 1, 0.36, 1], delay: 0.5 }}
                />
              </div>
              <span className="text-sm font-semibold text-white tabular-nums shrink-0">
                {DEMO.confidence}%
              </span>
            </div>
          </div>

          {/* Summary */}
          <p className="text-sm text-slate-400 leading-relaxed">{DEMO.summary}</p>

          {/* Sources */}
          <div className="space-y-1.5">
            <p className="text-xs text-slate-600 font-medium uppercase tracking-wider">Sources</p>
            <div className="grid grid-cols-2 gap-1.5">
              {DEMO.sources.map((src, i) => (
                <motion.div
                  key={src.name}
                  initial={{ opacity: 0, x: -8 }}
                  animate={inView ? { opacity: 1, x: 0 } : {}}
                  transition={{ delay: 0.7 + i * 0.08, duration: 0.4 }}
                  className="flex items-center gap-2 px-3 py-2 rounded-lg glass-light"
                >
                  <span className="w-1.5 h-1.5 rounded-full bg-red-400 shrink-0" />
                  <span className="text-xs text-slate-300 truncate">{src.name}</span>
                  <span className="text-xs text-slate-600 shrink-0 ml-auto">{src.tag}</span>
                </motion.div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </motion.div>
  );
}

function StatsBar() {
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { once: true });

  return (
    <motion.div
      ref={ref}
      initial={{ opacity: 0 }}
      animate={inView ? { opacity: 1 } : {}}
      transition={{ duration: 0.6 }}
      className="max-w-4xl mx-auto px-6 my-20"
    >
      <div className="glass rounded-2xl px-8 py-6 grid grid-cols-2 sm:grid-cols-4 gap-6 text-center">
        {STATS.map(({ value, label }, i) => (
          <motion.div
            key={label}
            custom={i}
            variants={fadeUp}
            initial="hidden"
            animate={inView ? 'show' : 'hidden'}
            className="space-y-1"
          >
            <p className="text-2xl font-black tracking-tight gradient-text">{value}</p>
            <p className="text-xs text-slate-500">{label}</p>
          </motion.div>
        ))}
      </div>
    </motion.div>
  );
}

function Features() {
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { once: true, margin: '-60px' });

  return (
    <section ref={ref} className="max-w-6xl mx-auto px-6 mb-24">
      <motion.div
        custom={0}
        variants={fadeUp}
        initial="hidden"
        animate={inView ? 'show' : 'hidden'}
        className="text-center mb-12"
      >
        <p className="text-xs text-indigo-400 font-semibold uppercase tracking-widest mb-3">Capabilities</p>
        <h2 className="text-3xl sm:text-4xl font-black tracking-tight text-balance">
          Built for every type of claim
        </h2>
      </motion.div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {FEATURES.map(({ Icon, title, desc, color }, i) => (
          <motion.div
            key={title}
            custom={i + 1}
            variants={fadeUp}
            initial="hidden"
            animate={inView ? 'show' : 'hidden'}
            whileHover={{ y: -4, transition: { duration: 0.2 } }}
            className="glass rounded-2xl p-6 group cursor-default"
          >
            <div
              className="w-10 h-10 rounded-xl flex items-center justify-center mb-4 transition-transform group-hover:scale-110"
              style={{ background: `${color}15`, border: `1px solid ${color}25` }}
            >
              <Icon className="w-4.5 h-4.5" style={{ color }} />
            </div>
            <h3 className="text-sm font-semibold text-white mb-2">{title}</h3>
            <p className="text-xs text-slate-500 leading-relaxed">{desc}</p>
          </motion.div>
        ))}
      </div>
    </section>
  );
}

function HowItWorks() {
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { once: true, margin: '-60px' });

  const steps = [
    { n: '01', title: 'Submit', desc: 'Paste a claim, URL, social post, or upload an image.' },
    { n: '02', title: 'Analyze', desc: 'Our AI pipeline extracts claims, queries 40+ source categories, and cross-references evidence.' },
    { n: '03', title: 'Verdict', desc: 'Receive a confidence-scored verdict with ranked, cited sources — in under 3 seconds.' },
  ];

  return (
    <section ref={ref} className="max-w-6xl mx-auto px-6 mb-24">
      <motion.div
        custom={0}
        variants={fadeUp}
        initial="hidden"
        animate={inView ? 'show' : 'hidden'}
        className="text-center mb-12"
      >
        <p className="text-xs text-indigo-400 font-semibold uppercase tracking-widest mb-3">Process</p>
        <h2 className="text-3xl sm:text-4xl font-black tracking-tight">How it works</h2>
      </motion.div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-px bg-white/5 rounded-2xl overflow-hidden">
        {steps.map(({ n, title, desc }, i) => (
          <motion.div
            key={n}
            custom={i + 1}
            variants={fadeUp}
            initial="hidden"
            animate={inView ? 'show' : 'hidden'}
            className="bg-[#07070f] p-8 relative"
          >
            <span className="text-5xl font-black text-white/[0.04] absolute top-6 right-6 select-none">
              {n}
            </span>
            <div className="w-8 h-8 rounded-lg bg-indigo-600/20 border border-indigo-500/20 flex items-center justify-center mb-5">
              <span className="text-xs font-bold text-indigo-400">{n}</span>
            </div>
            <h3 className="text-base font-semibold text-white mb-2">{title}</h3>
            <p className="text-sm text-slate-500 leading-relaxed">{desc}</p>
          </motion.div>
        ))}
      </div>
    </section>
  );
}

function CTA() {
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { once: true, margin: '-60px' });

  return (
    <section ref={ref} className="max-w-4xl mx-auto px-6 mb-24">
      <motion.div
        initial={{ opacity: 0, y: 32 }}
        animate={inView ? { opacity: 1, y: 0 } : {}}
        transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
        className="glass rounded-3xl p-12 text-center relative overflow-hidden"
      >
        {/* Background glow */}
        <div
          className="absolute inset-0 opacity-20 pointer-events-none"
          style={{ background: 'radial-gradient(ellipse at 50% 100%, #6366f1, transparent 70%)' }}
        />

        <div className="relative z-10">
          <div className="inline-flex items-center gap-2 px-3 py-1.5 glass-light rounded-full text-xs text-indigo-300 font-medium mb-6">
            <Sparkles className="w-3 h-3" />
            Free to start — no credit card
          </div>
          <h2 className="text-4xl sm:text-5xl font-black tracking-tight mb-4 text-balance">
            Stop guessing.<br />
            <span className="gradient-text">Start knowing.</span>
          </h2>
          <p className="text-slate-400 mb-8 max-w-md mx-auto leading-relaxed">
            Join thousands who fact-check with confidence. 50 free verifications a month, forever.
          </p>
          <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
            <a
              href="/sign-up"
              className="flex items-center gap-2 px-6 py-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-semibold transition-all shadow-xl shadow-indigo-900/50 hover:shadow-indigo-900/70 text-sm"
            >
              Get started free <ArrowRight className="w-4 h-4" />
            </a>
            <a
              href="#"
              className="flex items-center gap-2 px-6 py-3 rounded-xl glass-light hover:bg-white/5 text-slate-300 font-medium transition-all text-sm"
            >
              See demo <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>
        </div>
      </motion.div>
    </section>
  );
}

function Footer() {
  return (
    <footer className="border-t border-white/5 py-8 px-6">
      <div className="max-w-6xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-4">
        <div className="flex items-center gap-2">
          <div className="flex items-center justify-center w-6 h-6 rounded-md bg-indigo-600/80">
            <Shield className="w-3 h-3 text-white" />
          </div>
          <span className="text-sm text-slate-500 font-medium">TRUTH.AI</span>
        </div>
        <div className="flex items-center gap-6 text-xs text-slate-600">
          {['Privacy', 'Terms', 'API', 'Status'].map((item) => (
            <a key={item} href="#" className="hover:text-slate-400 transition-colors">{item}</a>
          ))}
        </div>
        <p className="text-xs text-slate-700">© 2025 TRUTH.AI. All rights reserved.</p>
      </div>
    </footer>
  );
}

// ─── Page ─────────────────────────────────────────────────────
export default function HomePage() {
  return (
    <div className="min-h-screen bg-[#07070f] text-[#f1f5f9] overflow-x-hidden">
      <Aurora />

      <div className="relative z-10">
        <Nav />

        {/* Hero */}
        <main className="max-w-6xl mx-auto px-6 pt-16 pb-8">
          <div className="flex flex-col items-center text-center">

            {/* Badge */}
            <motion.div
              variants={fadeUp}
              initial="hidden"
              animate="show"
              custom={0}
              className="inline-flex items-center gap-2 px-3.5 py-1.5 glass rounded-full text-xs font-medium mb-8 text-slate-300"
            >
              <span className="pulse-dot w-1.5 h-1.5 rounded-full bg-emerald-400" />
              Powered by GPT-4o · Gemini 2.5 · Real-time web search
            </motion.div>

            {/* Headline */}
            <motion.h1
              initial={{ opacity: 0, y: 32 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1], delay: 0.1 }}
              className="text-6xl sm:text-7xl lg:text-8xl font-black tracking-[-0.03em] leading-[0.95] mb-6 relative"
            >
              {/* Glow behind the text */}
              <motion.span
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ duration: 1.4, delay: 0.6 }}
                className="absolute inset-0 blur-[60px] opacity-30 pointer-events-none select-none"
                aria-hidden
                style={{
                  background: 'linear-gradient(135deg, #6366f1, #a78bfa, #22d3ee)',
                  WebkitBackgroundClip: 'text',
                  WebkitTextFillColor: 'transparent',
                  backgroundClip: 'text',
                }}
              >
                TRUTH.AI
              </motion.span>

              <span className="relative text-white">TRUTH</span>
              <motion.span
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ duration: 0.6, delay: 0.5 }}
                className="relative gradient-text"
              >
                .AI
              </motion.span>
            </motion.h1>

            <motion.p
              variants={fadeUp}
              initial="hidden"
              animate="show"
              custom={2}
              className="text-xl sm:text-2xl font-semibold tracking-tight text-slate-300 mb-3"
            >
              Every claim. Verified instantly.
            </motion.p>

            {/* Subheadline */}
            <motion.p
              variants={fadeUp}
              initial="hidden"
              animate="show"
              custom={2}
              className="text-base text-slate-500 max-w-md mx-auto mb-10 leading-relaxed"
            >
              Real-time verdicts with confidence scores and cited sources.
            </motion.p>

            {/* Search */}
            <motion.div
              variants={fadeUp}
              initial="hidden"
              animate="show"
              custom={3}
              className="w-full"
            >
              <SearchBar />
            </motion.div>

            {/* Demo card */}
            <DemoCard />
          </div>
        </main>

        {/* Stats */}
        <StatsBar />

        {/* Features */}
        <Features />

        {/* How it works */}
        <HowItWorks />

        {/* CTA */}
        <CTA />

        {/* Footer */}
        <Footer />
      </div>
    </div>
  );
}
