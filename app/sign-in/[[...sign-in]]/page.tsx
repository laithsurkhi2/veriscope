import { SignIn } from '@clerk/nextjs';
import { Shield } from 'lucide-react';
import Link from 'next/link';
import clerkAppearance from '@/lib/clerk-appearance';

export default function SignInPage() {
  return (
    <div className="min-h-screen flex flex-col" style={{ background: '#07070f' }}>

      {/* Aurora background */}
      <div className="fixed inset-0 z-0 pointer-events-none overflow-hidden">
        <div style={{
          position: 'absolute', width: 900, height: 900, borderRadius: '50%',
          background: 'radial-gradient(circle, #6366f1, transparent 70%)',
          top: '-25%', left: '-15%', opacity: 0.09, filter: 'blur(140px)',
        }} />
        <div style={{
          position: 'absolute', width: 700, height: 700, borderRadius: '50%',
          background: 'radial-gradient(circle, #22d3ee, transparent 70%)',
          top: '5%', right: '-10%', opacity: 0.06, filter: 'blur(120px)',
        }} />
        <div style={{
          position: 'absolute', width: 600, height: 600, borderRadius: '50%',
          background: 'radial-gradient(circle, #a78bfa, transparent 70%)',
          bottom: '-10%', left: '35%', opacity: 0.05, filter: 'blur(100px)',
        }} />
        <div className="absolute inset-0 opacity-[0.025]" style={{
          backgroundImage: 'linear-gradient(rgba(255,255,255,0.05) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.05) 1px, transparent 1px)',
          backgroundSize: '64px 64px',
        }} />
      </div>

      {/* Nav */}
      <nav className="relative z-20 flex items-center px-6 py-5 max-w-6xl mx-auto w-full">
        <Link href="/" className="flex items-center gap-2.5">
          <div className="flex items-center justify-center w-7 h-7 rounded-lg bg-indigo-600 shadow-lg shadow-indigo-900/50">
            <Shield className="w-3.5 h-3.5 text-white" />
          </div>
          <span className="font-semibold tracking-tight text-white text-sm">
            Veri<span className="text-indigo-400">scope</span>
          </span>
        </Link>
      </nav>

      {/* Form */}
      <div className="relative z-10 flex flex-1 items-center justify-center px-4 py-12">
        <SignIn appearance={clerkAppearance} />
      </div>

    </div>
  );
}
