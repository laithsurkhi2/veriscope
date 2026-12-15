'use client';

import { useState, useRef, useEffect } from 'react';
import { motion, useInView, AnimatePresence } from 'framer-motion';
import {
  Shield, ArrowRight, Zap, Globe, Image as ImageIcon,
  FileText, Share2, CheckCircle, ExternalLink,
  TrendingUp, Lock, Sparkles, Upload, X, Video,
  Eye, Cpu,
} from 'lucide-react';
import { SignInButton, SignUpButton, SignedIn, SignedOut, UserButton } from '@clerk/nextjs';

// ─── Types ────────────────────────────────────────────────────
type InputMode = 'text' | 'url' | 'social' | 'image' | 'video';
const API_INPUT_TYPE: Record<InputMode, string> = {
  text: 'text', url: 'url', social: 'social_post', image: 'image', video: 'video',
};
type Verdict = 'TRUE' | 'LIKELY_TRUE' | 'MIXED' | 'LIKELY_FALSE' | 'FALSE' | 'UNVERIFIABLE';

interface UsageStats {
  allowed: boolean;
  used: number;
  limit: number;
  remaining: number;
  isUnlimited: boolean;
  plan: 'free' | 'pro' | 'enterprise';
}
interface UsageData {
  authenticated: boolean;
  plan?: string;
  usage?: UsageStats | null;
}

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
  { id: 'video',  label: 'Video',       Icon: Video,      placeholder: 'Drop a video file to analyse…' },
];

const SUGGESTIONS = [
  '"The Great Wall is visible from space"',
  '"mRNA vaccines alter DNA permanently"',
  '"NASA faked the moon landing"',
];

// ─── Image analysis pipeline steps ───────────────────────────
const PIPELINE_STEPS = [
  { label: 'Uploading image',              Icon: Upload   },
  { label: 'Analyzing visual content',     Icon: Eye      },
  { label: 'Detecting AI generation',      Icon: Cpu      },
  { label: 'Checking for manipulation',    Icon: Zap      },
  { label: 'Searching trusted sources',    Icon: Globe    },
  { label: 'Verifying the depicted event', Icon: FileText },
  { label: 'Preparing final verdict',      Icon: Shield   },
];
const STEP_DELAYS_MS = [0, 2200, 5000, 7800, 11000, 15000, 19000];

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
  { Icon: Zap,         title: 'Breaking news',       desc: 'Verify claims the moment they surface — before they go viral.',             color: '#fbbf24' },
  { Icon: Share2,      title: 'Viral social posts',  desc: 'Paste any tweet, caption, or link and get a verdict in seconds.',           color: '#a78bfa' },
  { Icon: ImageIcon,   title: 'AI image detection',  desc: 'Detect AI-generated or manipulated media with Gemini 2.5 vision.',          color: '#38bdf8' },
  { Icon: CheckCircle, title: 'Cited sources',        desc: 'Every verdict is backed by ranked, credibility-scored evidence.',           color: '#4ade80' },
];

const STATS = [
  { value: '128K+', label: 'Claims verified' },
  { value: '99.2%', label: 'Accuracy rate' },
  { value: '<3s',   label: 'Average response' },
  { value: '40+',   label: 'Source categories' },
];

const FREE_FEATURES = [
  'Text fact checking',
  'URL verification',
  'Image verification',
  'Source citations',
  'Confidence scores',
];

const PRO_FEATURES = [
  'Everything in Free',
  'Advanced image analysis',
  'AI-generated image detection',
  'Saved investigations',
  'Investigation history',
  'Priority processing',
  'Enhanced confidence analysis',
  'Faster responses',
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
      <div className="absolute rounded-full opacity-[0.09] blur-[140px]"
        style={{ width: 900, height: 900, background: 'radial-gradient(circle, #6366f1, transparent 70%)', top: '-25%', left: '-15%' }} />
      <div className="absolute rounded-full opacity-[0.06] blur-[120px]"
        style={{ width: 700, height: 700, background: 'radial-gradient(circle, #22d3ee, transparent 70%)', top: '5%', right: '-10%' }} />
      <div className="absolute rounded-full opacity-[0.05] blur-[100px]"
        style={{ width: 600, height: 600, background: 'radial-gradient(circle, #a78bfa, transparent 70%)', bottom: '-10%', left: '35%' }} />
      <div className="absolute inset-0 opacity-[0.025]" style={{
        backgroundImage: 'linear-gradient(rgba(255,255,255,0.05) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.05) 1px, transparent 1px)',
        backgroundSize: '64px 64px',
      }} />
    </div>
  );
}

const NAV_LINKS = [
  { label: 'Home',         target: 'top' },
  { label: 'How it works', target: 'how-it-works' },
  { label: 'Pricing',      target: 'pricing' },
];

function Nav() {
  const scrollTo = (e: React.MouseEvent<HTMLAnchorElement>, target: string) => {
    e.preventDefault();
    if (target === 'top') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } else {
      document.getElementById(target)?.scrollIntoView({ behavior: 'smooth' });
    }
  };

  return (
    <nav className="relative z-20 flex items-center justify-between px-6 py-5 max-w-6xl mx-auto">
      <div className="flex items-center gap-2.5">
        <div className="flex items-center justify-center w-7 h-7 rounded-lg bg-indigo-600 shadow-lg shadow-indigo-900/50">
          <Shield className="w-3.5 h-3.5 text-white" />
        </div>
        <span className="font-semibold tracking-tight text-white text-sm">
          Veri<span className="text-indigo-400">scope</span>
        </span>
      </div>

      <div className="hidden sm:flex items-center gap-1 px-1 py-1 glass rounded-xl text-sm">
        {NAV_LINKS.map(({ label, target }) => (
          <a
            key={label}
            href={`#${target}`}
            onClick={(e) => scrollTo(e, target)}
            className="px-3 py-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/5 transition-all"
          >
            {label}
          </a>
        ))}
      </div>

      <div className="flex items-center gap-3">
        <SignedOut>
          <SignInButton mode="redirect">
            <button className="text-sm text-slate-400 hover:text-white transition-colors hidden sm:block">
              Sign in
            </button>
          </SignInButton>
          <SignUpButton mode="redirect">
            <button className="flex items-center gap-1.5 text-sm px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-medium transition-all shadow-lg shadow-indigo-900/40 hover:shadow-indigo-900/60">
              Get started <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </SignUpButton>
        </SignedOut>
        <SignedIn>
          <UserButton appearance={{ elements: { avatarBox: 'w-8 h-8' } }} />
        </SignedIn>
      </div>
    </nav>
  );
}

function UpgradeModal({ plan, onClose }: { plan?: string; onClose: () => void }) {
  const isFree = !plan || plan === 'free';

  // Close on Escape
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      {/* Clickable backdrop */}
      <div
        className="absolute inset-0 bg-black/70 backdrop-blur-sm cursor-pointer"
        onClick={onClose}
        aria-hidden
      />
      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 16 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95, y: 16 }}
        transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
        className="relative glass rounded-3xl p-8 max-w-md w-full text-center overflow-hidden"
        style={{ border: '1px solid rgba(99,102,241,0.25)' }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Close button */}
        <button
          onClick={onClose}
          aria-label="Close"
          className="absolute top-4 right-4 p-1.5 rounded-lg text-slate-600 hover:text-slate-300 hover:bg-white/8 transition-all"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="absolute inset-0 pointer-events-none opacity-20"
          style={{ background: 'radial-gradient(ellipse at 50% 110%, #6366f1, transparent 70%)' }} />
        <div className="relative z-10">
          <div className="w-14 h-14 rounded-2xl bg-indigo-600/20 border border-indigo-500/20 flex items-center justify-center mx-auto mb-5">
            <Lock className="w-6 h-6 text-indigo-400" />
          </div>
          <h2 className="text-2xl font-black tracking-tight mb-2">Free plan limit reached.</h2>
          <p className="text-slate-400 text-sm mb-1">
            {isFree
              ? 'You have used all 3 free investigations.'
              : 'You have used all 100 Pro investigations.'}
          </p>
          <p className="text-slate-400 text-sm mb-8">Upgrade to Pro to continue investigating.</p>

          <div className="glass rounded-2xl p-5 mb-6 text-left space-y-2.5">
            {['100 investigations total', 'All input types (text, URL, image, social)', 'Advanced image forensics', 'Priority processing', 'Saved investigation history'].map((f) => (
              <div key={f} className="flex items-center gap-2.5 text-sm text-slate-300">
                <CheckCircle className="w-4 h-4 text-indigo-400 shrink-0" />
                {f}
              </div>
            ))}
          </div>

          <button className="w-full flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-semibold transition-all text-sm shadow-lg shadow-indigo-900/40">
            Upgrade to Pro — $15.99/month <ArrowRight className="w-3.5 h-3.5" />
          </button>

          <p className="text-xs text-slate-600 mt-4">
            Press Esc or click outside to close
          </p>
        </div>
      </motion.div>
    </div>
  );
}

function ImageAnalysisOverlay({ thumbnail }: { thumbnail: string | null }) {
  const [step, setStep] = useState(0);

  useEffect(() => {
    const timers = STEP_DELAYS_MS.slice(1).map((ms, i) =>
      window.setTimeout(() => setStep(i + 1), ms)
    );
    return () => timers.forEach(clearTimeout);
  }, []);

  const progress = Math.round(((step + 1) / PIPELINE_STEPS.length) * 100);

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.35 }}
      className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#07070f]/96 backdrop-blur-xl overflow-y-auto py-10"
    >
      {/* Ambient glows */}
      <div className="fixed inset-0 pointer-events-none overflow-hidden">
        <div className="absolute rounded-full opacity-[0.14] blur-[140px]"
          style={{ width: 700, height: 700, background: 'radial-gradient(circle, #6366f1, transparent 70%)', top: '-20%', left: '-15%' }} />
        <div className="absolute rounded-full opacity-[0.07] blur-[120px]"
          style={{ width: 500, height: 500, background: 'radial-gradient(circle, #22d3ee, transparent 70%)', bottom: '0%', right: '-5%' }} />
      </div>

      {/* Top progress rail */}
      <div className="fixed top-0 left-0 right-0 h-[2px] bg-white/[0.04]">
        <motion.div
          className="h-full"
          style={{ background: 'linear-gradient(90deg, #6366f1, #a78bfa 60%, #22d3ee)' }}
          initial={{ width: '4%' }}
          animate={{ width: `${Math.max(6, progress)}%` }}
          transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1] }}
        />
      </div>

      <div className="relative z-10 w-full max-w-sm mx-auto px-5">
        {/* Logo */}
        <motion.div
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1, duration: 0.4 }}
          className="flex items-center justify-center gap-2 mb-7"
        >
          <div className="flex items-center justify-center w-7 h-7 rounded-lg bg-indigo-600 shadow-lg shadow-indigo-900/50">
            <Shield className="w-3.5 h-3.5 text-white" />
          </div>
          <span className="font-semibold tracking-tight text-white text-sm">
            Veri<span className="text-indigo-400">scope</span>
          </span>
        </motion.div>

        {/* Main investigation card */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.15, duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
          className="glass rounded-2xl overflow-hidden"
          style={{ border: '1px solid rgba(99,102,241,0.22)' }}
        >
          {/* Card header */}
          <div
            className="px-5 py-3.5 flex items-center gap-3 border-b border-white/[0.05]"
            style={{ background: 'rgba(99,102,241,0.07)' }}
          >
            <motion.div
              className="w-2 h-2 rounded-full bg-indigo-400 shrink-0"
              animate={{ opacity: [1, 0.3, 1] }}
              transition={{ repeat: Infinity, duration: 1.5, ease: 'easeInOut' }}
            />
            <span className="text-xs font-semibold text-white uppercase tracking-widest">Investigating</span>
            <span className="ml-auto text-[10px] text-slate-500 font-mono tabular-nums">{progress}%</span>
          </div>

          {/* Steps list */}
          <div className="p-5 space-y-3">
            {PIPELINE_STEPS.map(({ label, Icon: StepIcon }, i) => {
              const isDone   = i < step;
              const isActive = i === step;
              return (
                <motion.div
                  key={label}
                  initial={{ opacity: 0, x: -8 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: i * 0.04, duration: 0.3 }}
                  className={`flex items-center gap-3 transition-opacity ${
                    isDone ? 'opacity-40' : isActive ? 'opacity-100' : 'opacity-15'
                  }`}
                >
                  <div className={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 transition-all ${
                    isDone   ? 'bg-emerald-500/15 border border-emerald-500/35' :
                    isActive ? 'bg-indigo-500/20 border border-indigo-500/40' :
                               'bg-white/[0.04] border border-white/[0.08]'
                  }`}>
                    {isDone ? (
                      <CheckCircle className="w-3.5 h-3.5 text-emerald-400" />
                    ) : isActive ? (
                      <motion.div
                        className="w-2 h-2 rounded-full bg-indigo-400"
                        animate={{ scale: [1, 1.5, 1] }}
                        transition={{ repeat: Infinity, duration: 1, ease: 'easeInOut' }}
                      />
                    ) : (
                      <StepIcon className="w-3 h-3 text-slate-700" />
                    )}
                  </div>

                  <span className={`text-sm transition-all ${
                    isDone   ? 'text-slate-600' :
                    isActive ? 'text-white font-medium' :
                               'text-slate-700'
                  }`}>
                    {label}
                  </span>

                  {isDone && (
                    <motion.span
                      initial={{ opacity: 0, scale: 0.7 }}
                      animate={{ opacity: 1, scale: 1 }}
                      className="ml-auto text-[10px] font-semibold text-emerald-500"
                    >
                      ✓
                    </motion.span>
                  )}
                </motion.div>
              );
            })}
          </div>

          {/* Progress bar */}
          <div className="px-5 pb-5">
            <div className="h-[3px] rounded-full overflow-hidden" style={{ background: 'rgba(255,255,255,0.05)' }}>
              <motion.div
                className="h-full rounded-full"
                style={{ background: 'linear-gradient(90deg, #6366f1, #a78bfa)' }}
                initial={{ width: '4%' }}
                animate={{ width: `${Math.max(6, progress)}%` }}
                transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1] }}
              />
            </div>
          </div>
        </motion.div>

        {/* Thumbnail preview */}
        {thumbnail && (
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.3, duration: 0.5 }}
            className="relative mt-3 glass rounded-xl overflow-hidden"
            style={{ border: '1px solid rgba(255,255,255,0.06)' }}
          >
            <img
              src={thumbnail}
              alt="Image being analyzed"
              className="w-full object-cover max-h-44"
              style={{ filter: 'brightness(0.5) saturate(0.65)' }}
            />
            <div
              className="absolute inset-0"
              style={{ background: 'linear-gradient(to bottom, transparent 35%, rgba(7,7,15,0.85))' }}
            />
            <div className="absolute bottom-2.5 left-3.5 flex items-center gap-1.5">
              <motion.div
                className="w-1.5 h-1.5 rounded-full bg-indigo-400"
                animate={{ opacity: [1, 0.3, 1] }}
                transition={{ repeat: Infinity, duration: 1.2 }}
              />
              <span className="text-[10px] text-slate-400 font-medium">Scanning image</span>
            </div>
          </motion.div>
        )}

        {/* Skeleton result placeholders */}
        <div className="mt-3 space-y-3">
          {[0, 1].map((i) => (
            <motion.div
              key={i}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: 0.45 + i * 0.12, duration: 0.4 }}
              className="glass rounded-2xl p-5"
              style={{ border: '1px solid rgba(255,255,255,0.04)' }}
            >
              <div className="space-y-3">
                <div className="h-2 rounded-full bg-white/[0.06] animate-pulse w-1/3" />
                <div className="h-2 rounded-full bg-white/[0.04] animate-pulse w-full" />
                <div className="h-2 rounded-full bg-white/[0.04] animate-pulse" style={{ width: '78%' }} />
                {i === 0 && (
                  <div className="flex gap-2 pt-0.5">
                    <div className="h-6 w-24 rounded-lg bg-white/[0.04] animate-pulse" />
                    <div className="h-6 w-16 rounded-lg bg-white/[0.04] animate-pulse" />
                  </div>
                )}
              </div>
            </motion.div>
          ))}
        </div>

        <motion.p
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.8 }}
          className="text-center text-[10px] text-slate-700 mt-4 font-medium"
        >
          Analysis may take up to 30 seconds
        </motion.p>
      </div>
    </motion.div>
  );
}

function SearchBar({ usageData, onUpgradeClick }: { usageData: UsageData | null; onUpgradeClick?: () => void }) {
  const [mode, setMode] = useState<InputMode>('text');
  const [query, setQuery] = useState('');
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imageQuestion, setImageQuestion] = useState('');
  /** Image mode: analyse the picture itself, or read the claim written in it and check that like text. */
  const [imageAction, setImageAction] = useState<'analyse' | 'text'>('analyse');
  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [currentThumbnail, setCurrentThumbnail] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const videoInputRef = useRef<HTMLInputElement>(null);
  const activeMode = MODES.find((m) => m.id === mode)!;

  const isLimitExceeded = usageData?.authenticated
    && usageData.usage != null
    && !usageData.usage.isUnlimited
    && !usageData.usage.allowed;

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

  const handleVideoSelect = (file: File) => {
    const allowed = ['video/mp4', 'video/quicktime', 'video/webm', 'video/x-msvideo', 'video/mpeg'];
    if (!allowed.includes(file.type) && !file.name.match(/\.(mp4|mov|webm|avi|mpeg|mpg)$/i)) {
      setUploadError('Supported formats: MP4, MOV, WEBM, AVI.');
      return;
    }
    if (file.size > 200 * 1024 * 1024) {
      setUploadError('Video must be under 200 MB.');
      return;
    }
    setUploadError(null);
    setVideoFile(file);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (isLimitExceeded) return;

    if (mode === 'image' && imageAction === 'text') {
      if (!imageFile || isUploading) return;
      setUploadError(null);
      setIsUploading(true);
      try {
        const formData = new FormData();
        formData.append('file', imageFile);
        const res = await fetch('/api/extract-text', { method: 'POST', body: formData });
        const json = await res.json();
        if (!json.ok) {
          setUploadError(json.error?.message ?? 'Could not read the text in this image.');
          setIsUploading(false);
          return;
        }
        // The claim from the image is checked exactly like typed text
        window.location.href = `/verify?q=${encodeURIComponent(json.claim)}&type=text&source=image`;
      } catch {
        setUploadError('Network error. Try again.');
        setIsUploading(false);
      }
      return;
    }

    if (mode === 'image') {
      if (!imageFile || isUploading) return;
      setUploadError(null);

      // Generate thumbnail first (fast, client-side) so it's ready for the overlay immediately
      const thumb = await createThumbnail(imageFile).catch(() => null);
      setCurrentThumbnail(thumb);
      setIsUploading(true);

      try {
        const formData = new FormData();
        formData.append('file', imageFile);
        if (imageQuestion.trim()) formData.append('question', imageQuestion.trim());

        const res = await fetch('/api/image', { method: 'POST', body: formData });
        const json = await res.json();

        if (!json.ok) {
          setUploadError(json.error?.message ?? 'Analysis failed.');
          setIsUploading(false);
          return;
        }
        if (thumb) sessionStorage.setItem('imagePreview', thumb);
        sessionStorage.setItem('imageAnalysisResult', JSON.stringify(json));
        window.location.href = '/verify/image';
      } catch {
        setUploadError('Network error. Try again.');
        setIsUploading(false);
      }
      return;
    }

    if (mode === 'video') {
      if (!videoFile) return;
      sessionStorage.setItem('videoPending', JSON.stringify({ name: videoFile.name, size: videoFile.size }));
      window.location.href = '/verify/video';
      return;
    }

    if (!query.trim()) return;
    window.location.href = `/verify?q=${encodeURIComponent(query)}&type=${API_INPUT_TYPE[mode]}`;
  };

  const canSubmit = !isLimitExceeded && (
    mode === 'image' ? !!imageFile && !isUploading
    : mode === 'video' ? !!videoFile
    : !!query.trim()
  );

  const usage = usageData?.usage;
  const showUsage = usageData?.authenticated && usage;
  const isFree = !usage?.plan || usage.plan === 'free';

  // ── Locked state — render a read-only placeholder instead of the input form
  if (isLimitExceeded) {
    return (
      <div className="w-full max-w-2xl mx-auto">
        {/* Mode tabs — visible but non-interactive to show context */}
        <div className="flex items-center gap-1 mb-2 px-1 opacity-35 pointer-events-none select-none">
          {MODES.map(({ id, label, Icon }) => (
            <div
              key={id}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium ${
                mode === id ? 'bg-white/10 text-white border border-white/10' : 'text-slate-500'
              }`}
            >
              <Icon className="w-3 h-3" />
              {label}
            </div>
          ))}
        </div>

        {/* Locked input area */}
        <div className="gradient-border rounded-2xl">
          <div className="glass rounded-2xl px-6 py-7 text-center">
            <div className="flex items-center justify-center w-11 h-11 rounded-xl bg-slate-800/80 border border-white/8 mx-auto mb-4">
              <Lock className="w-4.5 h-4.5 text-slate-400" />
            </div>
            <p className="text-sm font-semibold text-white mb-1">Free plan limit reached.</p>
            <p className="text-xs text-slate-400 mb-0.5">
              {isFree ? 'You have used all 3 free investigations.' : 'You have used all 100 Pro investigations.'}
            </p>
            <p className="text-xs text-slate-500 mb-6">Upgrade to Pro to continue investigating.</p>
            <button
              type="button"
              onClick={onUpgradeClick}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-semibold transition-all shadow-lg shadow-indigo-900/40"
            >
              Upgrade to Pro <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Credits counter */}
        <div className="flex justify-center mt-3">
          <div className="flex items-center gap-2 text-xs px-3.5 py-1.5 glass rounded-full border border-red-500/20">
            <span className="w-1.5 h-1.5 rounded-full bg-red-400 shrink-0" />
            <span className="text-red-400">0 credits left</span>
          </div>
        </div>
      </div>
    );
  }

  return (
    <>
      <AnimatePresence>
        {isUploading && <ImageAnalysisOverlay thumbnail={currentThumbnail} />}
      </AnimatePresence>

      <div className="w-full max-w-2xl mx-auto">
      {/* Mode tabs */}
      <div className="flex items-center gap-1 mb-2 px-1">
        {MODES.map(({ id, label, Icon }) => (
          <button
            key={id}
            type="button"
            onClick={() => { setMode(id); setImageFile(null); setVideoFile(null); setUploadError(null); }}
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
            {mode === 'video' ? (
              <>
                <input
                  ref={videoInputRef}
                  type="file"
                  accept="video/mp4,video/quicktime,video/webm,video/x-msvideo,.mp4,.mov,.webm,.avi"
                  className="hidden"
                  onChange={(e) => { const f = e.target.files?.[0]; if (f) handleVideoSelect(f); }}
                />
                <div
                  className={`flex items-center gap-3 px-4 py-4 cursor-pointer transition-all rounded-xl ${
                    isDragging ? 'bg-indigo-500/10 border border-indigo-500/30' : ''
                  }`}
                  onClick={() => videoInputRef.current?.click()}
                  onDragOver={(e) => { e.preventDefault(); setIsDragging(true); }}
                  onDragLeave={() => setIsDragging(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setIsDragging(false);
                    const f = e.dataTransfer.files[0];
                    if (f) handleVideoSelect(f);
                  }}
                >
                  <Video className="w-4 h-4 text-slate-500 shrink-0" />
                  {videoFile ? (
                    <div className="flex items-center gap-2 flex-1 min-w-0">
                      <span className="text-sm text-white truncate">{videoFile.name}</span>
                      <span className="text-xs text-slate-500 shrink-0">({(videoFile.size / (1024 * 1024)).toFixed(1)} MB)</span>
                    </div>
                  ) : (
                    <span className="flex-1 text-sm text-slate-600">
                      Drop video here or <span className="text-indigo-400">browse</span> — MP4, MOV, WEBM, AVI
                    </span>
                  )}
                  {videoFile && (
                    <button
                      type="button"
                      className="shrink-0 text-slate-600 hover:text-slate-300 transition-colors"
                      onClick={(e) => { e.stopPropagation(); setVideoFile(null); setUploadError(null); }}
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}
                </div>
                <div className="flex justify-end px-2 pb-1 mt-1">
                  <button
                    type="submit"
                    disabled={!canSubmit}
                    className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 disabled:cursor-not-allowed text-white text-sm font-medium transition-all"
                  >
                    Analyse video <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </>
            ) : mode === 'image' ? (
              <>
                <div className="flex gap-1 px-3 pt-3" role="radiogroup" aria-label="What to do with the image">
                  {([['analyse', 'Analyse the image'], ['text', 'Check the text in it']] as const).map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      role="radio"
                      aria-checked={imageAction === id}
                      onClick={() => setImageAction(id)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${
                        imageAction === id ? 'bg-white/10 text-white border border-white/10' : 'text-slate-500 hover:text-slate-300'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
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
                {imageFile && imageAction === 'analyse' && (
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
                    {imageAction === 'text'
                      ? (isUploading ? 'Reading text…' : 'Read text & verify')
                      : 'Analyse image'} <ArrowRight className="w-3.5 h-3.5" />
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

      {/* Suggestions */}
      {mode !== 'image' && mode !== 'video' && (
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

      {/* Credits counter */}
      {showUsage && !usage!.isUnlimited && (
        <div className="flex justify-center mt-3">
          <div className={`flex items-center gap-2 text-xs px-3.5 py-1.5 glass rounded-full ${usage!.remaining === 0 ? 'border border-red-500/20' : ''}`}>
            {usage!.remaining > 0 ? (
              <>
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 shrink-0" />
                <span className="text-slate-400">
                  {usage!.remaining} credit{usage!.remaining !== 1 ? 's' : ''} left
                </span>
              </>
            ) : (
              <>
                <span className="w-1.5 h-1.5 rounded-full bg-red-400 shrink-0" />
                <span className="text-red-400">0 credits left</span>
              </>
            )}
          </div>
        </div>
      )}
      </div>
    </>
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
        <div className="flex items-center justify-between px-5 py-3 border-b border-white/5">
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <span className="pulse-dot w-1.5 h-1.5 rounded-full" style={{ background: style.dot }} />
            Live result preview
          </div>
          <span className="text-xs text-slate-600">{DEMO.processingMs.toLocaleString()}ms</span>
        </div>
        <div className="p-5 space-y-4">
          <p className="text-sm text-slate-400 font-mono leading-relaxed">{DEMO.claim}</p>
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
              <span className="text-sm font-semibold text-white tabular-nums shrink-0">{DEMO.confidence}%</span>
            </div>
          </div>
          <p className="text-sm text-slate-400 leading-relaxed">{DEMO.summary}</p>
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
      <motion.div custom={0} variants={fadeUp} initial="hidden" animate={inView ? 'show' : 'hidden'} className="text-center mb-12">
        <p className="text-xs text-indigo-400 font-semibold uppercase tracking-widest mb-3">Capabilities</p>
        <h2 className="text-3xl sm:text-4xl font-black tracking-tight text-balance">Built for every type of claim</h2>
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
            <div className="w-10 h-10 rounded-xl flex items-center justify-center mb-4 transition-transform group-hover:scale-110"
              style={{ background: `${color}15`, border: `1px solid ${color}25` }}>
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
    { n: '01', title: 'Submit',  desc: 'Paste a claim, URL, social post, or upload an image.' },
    { n: '02', title: 'Analyze', desc: 'Our AI pipeline extracts claims, queries 40+ source categories, and cross-references evidence.' },
    { n: '03', title: 'Verdict', desc: 'Receive a confidence-scored verdict with ranked, cited sources — in under 3 seconds.' },
  ];

  return (
    <section id="how-it-works" ref={ref} className="max-w-6xl mx-auto px-6 mb-24">
      <motion.div custom={0} variants={fadeUp} initial="hidden" animate={inView ? 'show' : 'hidden'} className="text-center mb-12">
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
            <span className="text-5xl font-black text-white/[0.04] absolute top-6 right-6 select-none">{n}</span>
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

function Pricing() {
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { once: true, margin: '-60px' });

  return (
    <section id="pricing" ref={ref} className="max-w-4xl mx-auto px-6 mb-24">
      <motion.div custom={0} variants={fadeUp} initial="hidden" animate={inView ? 'show' : 'hidden'} className="text-center mb-12">
        <p className="text-xs text-indigo-400 font-semibold uppercase tracking-widest mb-3">Pricing</p>
        <h2 className="text-3xl sm:text-4xl font-black tracking-tight">Simple, transparent pricing</h2>
        <p className="text-slate-500 text-sm mt-3">Start free. Upgrade when you need more.</p>
      </motion.div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-start">
        {/* Free */}
        <motion.div custom={1} variants={fadeUp} initial="hidden" animate={inView ? 'show' : 'hidden'}>
          <div className="glass rounded-2xl p-7 flex flex-col h-full">
            <div className="mb-6">
              <p className="text-xs font-semibold text-slate-400 uppercase tracking-widest mb-3">Free</p>
              <div className="flex items-baseline gap-1 mb-1">
                <span className="text-4xl font-black text-white">$0</span>
                <span className="text-slate-500 text-sm">/month</span>
              </div>
              <p className="text-xs text-slate-500">5 investigations per month</p>
            </div>
            <ul className="space-y-3 mb-8 flex-1">
              {FREE_FEATURES.map((f) => (
                <li key={f} className="flex items-center gap-2.5 text-sm text-slate-300">
                  <CheckCircle className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  {f}
                </li>
              ))}
            </ul>
            <a
              href="/sign-up"
              className="block text-center px-5 py-2.5 rounded-xl glass-light hover:bg-white/5 text-slate-300 font-medium transition-all text-sm border border-white/5"
            >
              Get started free
            </a>
          </div>
        </motion.div>

        {/* Pro */}
        <motion.div custom={2} variants={fadeUp} initial="hidden" animate={inView ? 'show' : 'hidden'}>
          <div className="glass rounded-2xl p-7 flex flex-col h-full border border-indigo-500/25 relative overflow-hidden">
            {/* Glow */}
            <div className="absolute inset-0 pointer-events-none opacity-10"
              style={{ background: 'radial-gradient(ellipse at 50% 0%, #6366f1, transparent 70%)' }} />
            {/* Badge */}
            <div className="absolute top-5 right-5 flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold text-indigo-300 bg-indigo-500/15 border border-indigo-500/20">
              <Sparkles className="w-2.5 h-2.5" />
              Most popular
            </div>
            <div className="relative z-10 mb-6">
              <p className="text-xs font-semibold text-indigo-400 uppercase tracking-widest mb-3">Pro</p>
              <div className="flex items-baseline gap-1 mb-1">
                <span className="text-4xl font-black text-white">$15.99</span>
                <span className="text-slate-500 text-sm">/month</span>
              </div>
              <p className="text-xs text-slate-500">100 investigations per month</p>
            </div>
            <ul className="relative z-10 space-y-3 mb-8 flex-1">
              {PRO_FEATURES.map((f) => (
                <li key={f} className="flex items-center gap-2.5 text-sm text-slate-300">
                  <CheckCircle className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
                  {f}
                </li>
              ))}
            </ul>
            <button className="relative z-10 w-full flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-semibold transition-all text-sm shadow-lg shadow-indigo-900/40">
              Upgrade to Pro <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </motion.div>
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
        <div className="absolute inset-0 opacity-20 pointer-events-none"
          style={{ background: 'radial-gradient(ellipse at 50% 100%, #6366f1, transparent 70%)' }} />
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
            Join thousands who fact-check with confidence. 5 free investigations a month, forever.
          </p>
          <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
            <a
              href="/sign-up"
              className="flex items-center gap-2 px-6 py-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-semibold transition-all shadow-xl shadow-indigo-900/50 hover:shadow-indigo-900/70 text-sm"
            >
              Get started free <ArrowRight className="w-4 h-4" />
            </a>
            <a
              href="#how-it-works"
              onClick={(e) => { e.preventDefault(); document.getElementById('how-it-works')?.scrollIntoView({ behavior: 'smooth' }); }}
              className="flex items-center gap-2 px-6 py-3 rounded-xl glass-light hover:bg-white/5 text-slate-300 font-medium transition-all text-sm"
            >
              See how it works <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>
        </div>
      </motion.div>
    </section>
  );
}

// Resize image to a 700px-wide thumbnail and encode as JPEG for sessionStorage
function createThumbnail(file: File, maxPx = 700): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, maxPx / Math.max(img.width, img.height));
        const canvas = document.createElement('canvas');
        canvas.width  = Math.round(img.width  * scale);
        canvas.height = Math.round(img.height * scale);
        canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', 0.82));
      };
      img.onerror = reject;
      img.src = e.target?.result as string;
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

function Footer() {
  return (
    <footer className="border-t border-white/5 py-8 px-6">
      <div className="max-w-6xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-4">
        <div className="flex items-center gap-2">
          <div className="flex items-center justify-center w-6 h-6 rounded-md bg-indigo-600/80">
            <Shield className="w-3 h-3 text-white" />
          </div>
          <span className="text-sm text-slate-500 font-medium">Veriscope</span>
        </div>
        <div className="flex items-center gap-6 text-xs text-slate-600">
          {['Privacy', 'Terms', 'API', 'Status'].map((item) => (
            <a key={item} href="#" className="hover:text-slate-400 transition-colors">{item}</a>
          ))}
        </div>
        <p className="text-xs text-slate-700">© 2025 Veriscope. All rights reserved.</p>
      </div>
    </footer>
  );
}

// ─── Page ─────────────────────────────────────────────────────
export default function HomePage() {
  const [usageData, setUsageData] = useState<UsageData | null>(null);
  const [showUpgradeModal, setShowUpgradeModal] = useState(false);

  useEffect(() => {
    fetch('/api/usage')
      .then((r) => r.json())
      .then((data: UsageData) => {
        setUsageData(data);
        // Auto-open the modal the first time we detect the limit is hit
        if (data.authenticated && data.usage && !data.usage.isUnlimited && !data.usage.allowed) {
          setShowUpgradeModal(true);
        }
      })
      .catch(() => {});
  }, []);

  const isLimitExceeded =
    usageData?.authenticated === true &&
    usageData.usage != null &&
    !usageData.usage.isUnlimited &&
    !usageData.usage.allowed;

  return (
    <div className="min-h-screen bg-[#07070f] text-[#f1f5f9] overflow-x-hidden">
      <Aurora />

      {/* Modal — dismissible. Closing returns user to locked read-only state. */}
      <AnimatePresence>
        {showUpgradeModal && isLimitExceeded && (
          <UpgradeModal
            plan={usageData?.usage?.plan}
            onClose={() => setShowUpgradeModal(false)}
          />
        )}
      </AnimatePresence>

      <div className="relative z-10">
        <Nav />

        {/* Hero */}
        <main className="max-w-6xl mx-auto px-6 pt-16 pb-8">
          <div className="flex flex-col items-center text-center">

            <motion.div variants={fadeUp} initial="hidden" animate="show" custom={0}
              className="inline-flex items-center gap-2 px-3.5 py-1.5 glass rounded-full text-xs font-medium mb-8 text-slate-300">
              <span className="pulse-dot w-1.5 h-1.5 rounded-full bg-emerald-400" />
              Powered by GPT-4o · Gemini 2.5 · Real-time web search
            </motion.div>

            <motion.h1
              initial={{ opacity: 0, y: 32 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1], delay: 0.1 }}
              className="text-6xl sm:text-7xl lg:text-8xl font-black tracking-[-0.03em] leading-[0.95] mb-6 relative"
            >
              <motion.span
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ duration: 1.4, delay: 0.6 }}
                className="absolute inset-0 blur-[60px] opacity-30 pointer-events-none select-none"
                aria-hidden
                style={{ background: 'linear-gradient(135deg, #6366f1, #a78bfa, #22d3ee)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent', backgroundClip: 'text' }}
              >
                Veriscope
              </motion.span>
              <span className="relative text-white">Veri</span>
              <motion.span
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ duration: 0.6, delay: 0.5 }}
                className="relative gradient-text"
              >
                scope
              </motion.span>
            </motion.h1>

            <motion.p variants={fadeUp} initial="hidden" animate="show" custom={2}
              className="text-xl sm:text-2xl font-semibold tracking-tight text-slate-300 mb-3">
              Every claim. Verified instantly.
            </motion.p>

            <motion.p variants={fadeUp} initial="hidden" animate="show" custom={2}
              className="text-base text-slate-500 max-w-md mx-auto mb-10 leading-relaxed">
              Real-time verdicts with confidence scores and cited sources.
            </motion.p>

            <motion.div variants={fadeUp} initial="hidden" animate="show" custom={3} className="w-full">
              <SearchBar
                usageData={usageData}
                onUpgradeClick={() => setShowUpgradeModal(true)}
              />
            </motion.div>

            <DemoCard />
          </div>
        </main>

        <StatsBar />
        <Features />
        <HowItWorks />
        <Pricing />
        <CTA />
        <Footer />
      </div>
    </div>
  );
}
