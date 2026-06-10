/**
 * lib/agents/domainAuthorityRegistry.ts
 *
 * In-memory IDomainAuthorityRegistry seeded with ~60 high-traffic domains.
 *
 * In production this is replaced by a Supabase-backed implementation
 * that queries the domain_authority table (refreshed weekly via cron).
 * The in-memory version is used for development and as a fast fallback.
 */

import type {
  IDomainAuthorityRegistry,
  DomainAuthorityRecord,
} from '../source-ranking/types';
import { toISODateString, toConfidenceScore } from '../types/domain';

// ─────────────────────────────────────────────────────────────
// SEED DATA
// ─────────────────────────────────────────────────────────────

const SEED_RECORDS: Omit<DomainAuthorityRecord, 'lastUpdated'>[] = [
  // ── Scientific journals ────────────────────────────────────
  { domain:'nature.com',                  sourceType:'scientific_journal', authorityScore:toConfidenceScore(98), hasEditorialPolicy:true,  isPeerReviewed:true,  biasRating:'center',       trafficTier:'high' },
  { domain:'science.org',                 sourceType:'scientific_journal', authorityScore:toConfidenceScore(97), hasEditorialPolicy:true,  isPeerReviewed:true,  biasRating:'center',       trafficTier:'high' },
  { domain:'pubmed.ncbi.nlm.nih.gov',     sourceType:'scientific_journal', authorityScore:toConfidenceScore(96), hasEditorialPolicy:true,  isPeerReviewed:true,  biasRating:'center',       trafficTier:'high' },
  { domain:'nejm.org',                    sourceType:'scientific_journal', authorityScore:toConfidenceScore(97), hasEditorialPolicy:true,  isPeerReviewed:true,  biasRating:'center',       trafficTier:'high' },
  { domain:'thelancet.com',               sourceType:'scientific_journal', authorityScore:toConfidenceScore(96), hasEditorialPolicy:true,  isPeerReviewed:true,  biasRating:'center',       trafficTier:'high' },
  { domain:'bmj.com',                     sourceType:'scientific_journal', authorityScore:toConfidenceScore(95), hasEditorialPolicy:true,  isPeerReviewed:true,  biasRating:'center',       trafficTier:'high' },
  { domain:'arxiv.org',                   sourceType:'scientific_journal', authorityScore:toConfidenceScore(82), hasEditorialPolicy:false, isPeerReviewed:false, biasRating:'center',       trafficTier:'high' },
  { domain:'cell.com',                    sourceType:'scientific_journal', authorityScore:toConfidenceScore(95), hasEditorialPolicy:true,  isPeerReviewed:true,  biasRating:'center',       trafficTier:'medium' },

  // ── Government / official ─────────────────────────────────
  { domain:'who.int',                     sourceType:'government',         authorityScore:toConfidenceScore(95), hasEditorialPolicy:true,  isPeerReviewed:false, biasRating:'center',       trafficTier:'high' },
  { domain:'cdc.gov',                     sourceType:'government',         authorityScore:toConfidenceScore(94), hasEditorialPolicy:true,  isPeerReviewed:false, biasRating:'center',       trafficTier:'high' },
  { domain:'nih.gov',                     sourceType:'government',         authorityScore:toConfidenceScore(94), hasEditorialPolicy:true,  isPeerReviewed:false, biasRating:'center',       trafficTier:'high' },
  { domain:'fda.gov',                     sourceType:'government',         authorityScore:toConfidenceScore(93), hasEditorialPolicy:true,  isPeerReviewed:false, biasRating:'center',       trafficTier:'high' },
  { domain:'europa.eu',                   sourceType:'government',         authorityScore:toConfidenceScore(90), hasEditorialPolicy:true,  isPeerReviewed:false, biasRating:'center',       trafficTier:'high' },
  { domain:'un.org',                      sourceType:'government',         authorityScore:toConfidenceScore(91), hasEditorialPolicy:true,  isPeerReviewed:false, biasRating:'center',       trafficTier:'high' },
  { domain:'imf.org',                     sourceType:'government',         authorityScore:toConfidenceScore(90), hasEditorialPolicy:true,  isPeerReviewed:false, biasRating:'center',       trafficTier:'high' },
  { domain:'worldbank.org',               sourceType:'government',         authorityScore:toConfidenceScore(90), hasEditorialPolicy:true,  isPeerReviewed:false, biasRating:'center',       trafficTier:'high' },

  // ── Major news ────────────────────────────────────────────
  { domain:'reuters.com',                 sourceType:'news_outlet',        authorityScore:toConfidenceScore(93), hasEditorialPolicy:true,  isPeerReviewed:false, biasRating:'center',       trafficTier:'high' },
  { domain:'apnews.com',                  sourceType:'news_outlet',        authorityScore:toConfidenceScore(93), hasEditorialPolicy:true,  isPeerReviewed:false, biasRating:'center',       trafficTier:'high' },
  { domain:'bbc.co.uk',                   sourceType:'news_outlet',        authorityScore:toConfidenceScore(91), hasEditorialPolicy:true,  isPeerReviewed:false, biasRating:'center',       trafficTier:'high' },
  { domain:'bbc.com',                     sourceType:'news_outlet',        authorityScore:toConfidenceScore(91), hasEditorialPolicy:true,  isPeerReviewed:false, biasRating:'center',       trafficTier:'high' },
  { domain:'nytimes.com',                 sourceType:'news_outlet',        authorityScore:toConfidenceScore(90), hasEditorialPolicy:true,  isPeerReviewed:false, biasRating:'center_left',  trafficTier:'high' },
  { domain:'theguardian.com',             sourceType:'news_outlet',        authorityScore:toConfidenceScore(88), hasEditorialPolicy:true,  isPeerReviewed:false, biasRating:'center_left',  trafficTier:'high' },
  { domain:'washingtonpost.com',          sourceType:'news_outlet',        authorityScore:toConfidenceScore(88), hasEditorialPolicy:true,  isPeerReviewed:false, biasRating:'center_left',  trafficTier:'high' },
  { domain:'wsj.com',                     sourceType:'news_outlet',        authorityScore:toConfidenceScore(89), hasEditorialPolicy:true,  isPeerReviewed:false, biasRating:'center_right', trafficTier:'high' },
  { domain:'economist.com',               sourceType:'news_outlet',        authorityScore:toConfidenceScore(90), hasEditorialPolicy:true,  isPeerReviewed:false, biasRating:'center',       trafficTier:'high' },
  { domain:'ft.com',                      sourceType:'news_outlet',        authorityScore:toConfidenceScore(90), hasEditorialPolicy:true,  isPeerReviewed:false, biasRating:'center',       trafficTier:'high' },
  { domain:'bloomberg.com',               sourceType:'news_outlet',        authorityScore:toConfidenceScore(89), hasEditorialPolicy:true,  isPeerReviewed:false, biasRating:'center',       trafficTier:'high' },
  { domain:'npr.org',                     sourceType:'news_outlet',        authorityScore:toConfidenceScore(88), hasEditorialPolicy:true,  isPeerReviewed:false, biasRating:'center_left',  trafficTier:'high' },
  { domain:'aljazeera.com',               sourceType:'news_outlet',        authorityScore:toConfidenceScore(82), hasEditorialPolicy:true,  isPeerReviewed:false, biasRating:'center',       trafficTier:'high' },
  { domain:'dw.com',                      sourceType:'news_outlet',        authorityScore:toConfidenceScore(85), hasEditorialPolicy:true,  isPeerReviewed:false, biasRating:'center',       trafficTier:'high' },
  { domain:'france24.com',                sourceType:'news_outlet',        authorityScore:toConfidenceScore(84), hasEditorialPolicy:true,  isPeerReviewed:false, biasRating:'center',       trafficTier:'high' },
  { domain:'cnbc.com',                    sourceType:'news_outlet',        authorityScore:toConfidenceScore(86), hasEditorialPolicy:true,  isPeerReviewed:false, biasRating:'center',       trafficTier:'high' },
  { domain:'cnn.com',                     sourceType:'news_outlet',        authorityScore:toConfidenceScore(85), hasEditorialPolicy:true,  isPeerReviewed:false, biasRating:'center_left',  trafficTier:'high' },
  { domain:'foxnews.com',                 sourceType:'news_outlet',        authorityScore:toConfidenceScore(75), hasEditorialPolicy:true,  isPeerReviewed:false, biasRating:'right',        trafficTier:'high' },
  { domain:'sky.com',                     sourceType:'news_outlet',        authorityScore:toConfidenceScore(85), hasEditorialPolicy:true,  isPeerReviewed:false, biasRating:'center',       trafficTier:'high' },
  { domain:'skysports.com',               sourceType:'news_outlet',        authorityScore:toConfidenceScore(82), hasEditorialPolicy:true,  isPeerReviewed:false, biasRating:'center',       trafficTier:'high' },
  { domain:'skynews.com',                 sourceType:'news_outlet',        authorityScore:toConfidenceScore(85), hasEditorialPolicy:true,  isPeerReviewed:false, biasRating:'center',       trafficTier:'high' },
  { domain:'sky.com.au',                  sourceType:'news_outlet',        authorityScore:toConfidenceScore(80), hasEditorialPolicy:true,  isPeerReviewed:false, biasRating:'center',       trafficTier:'medium' },
  { domain:'jpost.com',                   sourceType:'news_outlet',        authorityScore:toConfidenceScore(78), hasEditorialPolicy:true,  isPeerReviewed:false, biasRating:'center_right', trafficTier:'high' },
  { domain:'haaretz.com',                 sourceType:'news_outlet',        authorityScore:toConfidenceScore(80), hasEditorialPolicy:true,  isPeerReviewed:false, biasRating:'center_left',  trafficTier:'high' },
  { domain:'timesofisrael.com',           sourceType:'news_outlet',        authorityScore:toConfidenceScore(78), hasEditorialPolicy:true,  isPeerReviewed:false, biasRating:'center',       trafficTier:'high' },
  { domain:'axios.com',                   sourceType:'news_outlet',        authorityScore:toConfidenceScore(87), hasEditorialPolicy:true,  isPeerReviewed:false, biasRating:'center',       trafficTier:'high' },
  { domain:'politico.com',                sourceType:'news_outlet',        authorityScore:toConfidenceScore(86), hasEditorialPolicy:true,  isPeerReviewed:false, biasRating:'center',       trafficTier:'high' },
  { domain:'thehill.com',                 sourceType:'news_outlet',        authorityScore:toConfidenceScore(78), hasEditorialPolicy:true,  isPeerReviewed:false, biasRating:'center',       trafficTier:'high' },
  { domain:'nypost.com',                  sourceType:'news_outlet',        authorityScore:toConfidenceScore(74), hasEditorialPolicy:true,  isPeerReviewed:false, biasRating:'right',        trafficTier:'high' },
  { domain:'independent.co.uk',           sourceType:'news_outlet',        authorityScore:toConfidenceScore(82), hasEditorialPolicy:true,  isPeerReviewed:false, biasRating:'center_left',  trafficTier:'high' },
  { domain:'telegraph.co.uk',             sourceType:'news_outlet',        authorityScore:toConfidenceScore(83), hasEditorialPolicy:true,  isPeerReviewed:false, biasRating:'center_right', trafficTier:'high' },
  { domain:'thetimes.co.uk',              sourceType:'news_outlet',        authorityScore:toConfidenceScore(84), hasEditorialPolicy:true,  isPeerReviewed:false, biasRating:'center_right', trafficTier:'high' },
  { domain:'forbes.com',                  sourceType:'news_outlet',        authorityScore:toConfidenceScore(80), hasEditorialPolicy:true,  isPeerReviewed:false, biasRating:'center',       trafficTier:'high' },
  { domain:'businessinsider.com',         sourceType:'news_outlet',        authorityScore:toConfidenceScore(75), hasEditorialPolicy:true,  isPeerReviewed:false, biasRating:'center',       trafficTier:'high' },
  { domain:'techcrunch.com',              sourceType:'news_outlet',        authorityScore:toConfidenceScore(80), hasEditorialPolicy:true,  isPeerReviewed:false, biasRating:'center',       trafficTier:'high' },
  { domain:'wired.com',                   sourceType:'news_outlet',        authorityScore:toConfidenceScore(82), hasEditorialPolicy:true,  isPeerReviewed:false, biasRating:'center_left',  trafficTier:'high' },
  { domain:'ndtv.com',                    sourceType:'news_outlet',        authorityScore:toConfidenceScore(78), hasEditorialPolicy:true,  isPeerReviewed:false, biasRating:'center',       trafficTier:'high' },
  { domain:'timesofindia.indiatimes.com', sourceType:'news_outlet',        authorityScore:toConfidenceScore(78), hasEditorialPolicy:true,  isPeerReviewed:false, biasRating:'center',       trafficTier:'high' },
  { domain:'arabnews.com',                sourceType:'news_outlet',        authorityScore:toConfidenceScore(76), hasEditorialPolicy:true,  isPeerReviewed:false, biasRating:'center',       trafficTier:'high' },
  { domain:'middleeasteye.net',           sourceType:'news_outlet',        authorityScore:toConfidenceScore(74), hasEditorialPolicy:true,  isPeerReviewed:false, biasRating:'center',       trafficTier:'medium' },
  { domain:'trtworld.com',                sourceType:'news_outlet',        authorityScore:toConfidenceScore(74), hasEditorialPolicy:true,  isPeerReviewed:false, biasRating:'center',       trafficTier:'medium' },
  { domain:'dawn.com',                    sourceType:'news_outlet',        authorityScore:toConfidenceScore(76), hasEditorialPolicy:true,  isPeerReviewed:false, biasRating:'center',       trafficTier:'medium' },
  { domain:'irna.ir',                     sourceType:'news_outlet',        authorityScore:toConfidenceScore(55), hasEditorialPolicy:true,  isPeerReviewed:false, biasRating:'right',        trafficTier:'medium' },
  { domain:'presstv.ir',                  sourceType:'news_outlet',        authorityScore:toConfidenceScore(40), hasEditorialPolicy:false, isPeerReviewed:false, biasRating:'right',        trafficTier:'medium' },
  { domain:'rt.com',                      sourceType:'news_outlet',        authorityScore:toConfidenceScore(35), hasEditorialPolicy:false, isPeerReviewed:false, biasRating:'right',        trafficTier:'high' },
  { domain:'sputniknews.com',             sourceType:'news_outlet',        authorityScore:toConfidenceScore(30), hasEditorialPolicy:false, isPeerReviewed:false, biasRating:'right',        trafficTier:'medium' },
  { domain:'vice.com',                    sourceType:'news_outlet',        authorityScore:toConfidenceScore(72), hasEditorialPolicy:true,  isPeerReviewed:false, biasRating:'center_left',  trafficTier:'high' },
  { domain:'vox.com',                     sourceType:'news_outlet',        authorityScore:toConfidenceScore(76), hasEditorialPolicy:true,  isPeerReviewed:false, biasRating:'center_left',  trafficTier:'high' },
  { domain:'theatlantic.com',             sourceType:'news_outlet',        authorityScore:toConfidenceScore(84), hasEditorialPolicy:true,  isPeerReviewed:false, biasRating:'center_left',  trafficTier:'high' },
  { domain:'newyorker.com',               sourceType:'news_outlet',        authorityScore:toConfidenceScore(86), hasEditorialPolicy:true,  isPeerReviewed:false, biasRating:'center_left',  trafficTier:'high' },
  { domain:'time.com',                    sourceType:'news_outlet',        authorityScore:toConfidenceScore(83), hasEditorialPolicy:true,  isPeerReviewed:false, biasRating:'center',       trafficTier:'high' },
  { domain:'newsweek.com',                sourceType:'news_outlet',        authorityScore:toConfidenceScore(76), hasEditorialPolicy:true,  isPeerReviewed:false, biasRating:'center',       trafficTier:'high' },
  { domain:'cbsnews.com',                 sourceType:'news_outlet',        authorityScore:toConfidenceScore(84), hasEditorialPolicy:true,  isPeerReviewed:false, biasRating:'center_left',  trafficTier:'high' },
  { domain:'abcnews.go.com',              sourceType:'news_outlet',        authorityScore:toConfidenceScore(84), hasEditorialPolicy:true,  isPeerReviewed:false, biasRating:'center_left',  trafficTier:'high' },
  { domain:'nbcnews.com',                 sourceType:'news_outlet',        authorityScore:toConfidenceScore(83), hasEditorialPolicy:true,  isPeerReviewed:false, biasRating:'center_left',  trafficTier:'high' },
  { domain:'usatoday.com',                sourceType:'news_outlet',        authorityScore:toConfidenceScore(78), hasEditorialPolicy:true,  isPeerReviewed:false, biasRating:'center',       trafficTier:'high' },
  { domain:'latimes.com',                 sourceType:'news_outlet',        authorityScore:toConfidenceScore(85), hasEditorialPolicy:true,  isPeerReviewed:false, biasRating:'center_left',  trafficTier:'high' },
  { domain:'theverge.com',                sourceType:'news_outlet',        authorityScore:toConfidenceScore(80), hasEditorialPolicy:true,  isPeerReviewed:false, biasRating:'center',       trafficTier:'high' },
  { domain:'ars technica.com',            sourceType:'news_outlet',        authorityScore:toConfidenceScore(82), hasEditorialPolicy:true,  isPeerReviewed:false, biasRating:'center',       trafficTier:'high' },
  { domain:'arstechnica.com',             sourceType:'news_outlet',        authorityScore:toConfidenceScore(82), hasEditorialPolicy:true,  isPeerReviewed:false, biasRating:'center',       trafficTier:'high' },

  // ── Fact-checkers ─────────────────────────────────────────
  { domain:'snopes.com',                  sourceType:'ngo',                authorityScore:toConfidenceScore(82), hasEditorialPolicy:true,  isPeerReviewed:false, biasRating:'center',       trafficTier:'high' },
  { domain:'factcheck.org',               sourceType:'ngo',                authorityScore:toConfidenceScore(85), hasEditorialPolicy:true,  isPeerReviewed:false, biasRating:'center',       trafficTier:'medium' },
  { domain:'politifact.com',              sourceType:'ngo',                authorityScore:toConfidenceScore(84), hasEditorialPolicy:true,  isPeerReviewed:false, biasRating:'center_left',  trafficTier:'medium' },
  { domain:'fullfact.org',                sourceType:'ngo',                authorityScore:toConfidenceScore(84), hasEditorialPolicy:true,  isPeerReviewed:false, biasRating:'center',       trafficTier:'medium' },

  // ── Wiki ──────────────────────────────────────────────────
  { domain:'en.wikipedia.org',            sourceType:'wiki',               authorityScore:toConfidenceScore(75), hasEditorialPolicy:true,  isPeerReviewed:false, biasRating:'center',       trafficTier:'high' },
  { domain:'wikipedia.org',               sourceType:'wiki',               authorityScore:toConfidenceScore(75), hasEditorialPolicy:true,  isPeerReviewed:false, biasRating:'center',       trafficTier:'high' },

  // ── Low credibility / known misinformation ────────────────
  { domain:'naturalnews.com',             sourceType:'blog',               authorityScore:toConfidenceScore(5),  hasEditorialPolicy:false, isPeerReviewed:false, biasRating:'conspiracy',   trafficTier:'medium' },
  { domain:'infowars.com',                sourceType:'blog',               authorityScore:toConfidenceScore(2),  hasEditorialPolicy:false, isPeerReviewed:false, biasRating:'conspiracy',   trafficTier:'medium' },
  { domain:'beforeitsnews.com',           sourceType:'blog',               authorityScore:toConfidenceScore(3),  hasEditorialPolicy:false, isPeerReviewed:false, biasRating:'conspiracy',   trafficTier:'low' },
];

const LAST_UPDATED = toISODateString(new Date().toISOString());

const SEEDED_MAP = new Map<string, DomainAuthorityRecord>(
  SEED_RECORDS.map((r) => [r.domain, { ...r, lastUpdated: LAST_UPDATED }]),
);

// ─────────────────────────────────────────────────────────────
// REGISTRY
// ─────────────────────────────────────────────────────────────

export class InMemoryDomainAuthorityRegistry implements IDomainAuthorityRegistry {
  async get(domain: string): Promise<DomainAuthorityRecord | null> {
    return SEEDED_MAP.get(domain) ?? null;
  }

  async getMany(domains: string[]): Promise<Map<string, DomainAuthorityRecord>> {
    const result = new Map<string, DomainAuthorityRecord>();
    for (const d of domains) {
      const record = SEEDED_MAP.get(d);
      if (record) result.set(d, record);
    }
    return result;
  }

  getDefault(): DomainAuthorityRecord {
    return {
      domain:             'unknown',
      sourceType:         'unknown',
      authorityScore:     toConfidenceScore(40),
      hasEditorialPolicy: false,
      isPeerReviewed:     false,
      biasRating:         'unknown',
      trafficTier:        'unknown',
      lastUpdated:        LAST_UPDATED,
    };
  }
}
