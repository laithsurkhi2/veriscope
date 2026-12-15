import {ClerkProvider} from '@clerk/nextjs';
import type { Metadata } from 'next';
import { Inter, Inter_Tight } from 'next/font/google';
import './globals.css';

const inter = Inter({ subsets: ['latin'], variable: '--font-inter' });
const interTight = Inter_Tight({ subsets: ['latin'], variable: '--font-inter-tight', weight: ['800', '900'] });

export const metadata: Metadata = {
  title: 'Veriscope — Separate Facts From Fiction',
  description: 'The world\'s most trustworthy AI fact-checking platform. Verify breaking news, viral posts, and images in real time.',
  openGraph: {
    title: 'Veriscope',
    description: 'AI-powered fact-checking. Real-time. Trustworthy.',
    type: 'website',
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className={`${inter.variable} ${interTight.variable}`}>
      <body>
        <ClerkProvider>
          {children}
        </ClerkProvider>
      </body>
    </html>
  );
}