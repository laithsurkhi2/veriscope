/**
 * lib/db/schema.ts
 *
 * TypeScript types for the Veriscope Supabase database.
 * These mirror the SQL schema exactly so the Supabase client
 * is fully typed — no `any` on query results.
 *
 * Regenerate after schema changes:
 *   npx supabase gen types typescript --project-id hzzxmnhovuepxypfegkq > lib/db/schema.ts
 */

export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type Database = {
  public: {
    Tables: {

      // ── verifications ────────────────────────────────────────
      verifications: {
        Row: {
          id: string;                          // uuid, PK
          user_id: string;                     // FK → auth.users
          request_id: string;                  // uuid, unique per API call
          raw_input: string;                   // original text/URL submitted
          input_type: 'text' | 'url' | 'social_post' | 'image';
          status: 'pending' | 'processing' | 'completed' | 'error';
          verdict_label: VerdictLabel | null;
          confidence_score: number | null;     // 0–100
          short_summary: string | null;
          long_summary: string | null;
          nuances: string[] | null;
          processing_ms: number | null;
          created_at: string;                  // timestamptz
          updated_at: string;                  // timestamptz
        };
        Insert: {
          id?: string;
          user_id: string;
          request_id: string;
          raw_input: string;
          input_type: 'text' | 'url' | 'social_post' | 'image';
          status?: 'pending' | 'processing' | 'completed' | 'error';
          verdict_label?: VerdictLabel | null;
          confidence_score?: number | null;
          short_summary?: string | null;
          long_summary?: string | null;
          nuances?: string[] | null;
          processing_ms?: number | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          status?: 'pending' | 'processing' | 'completed' | 'error';
          verdict_label?: VerdictLabel | null;
          confidence_score?: number | null;
          short_summary?: string | null;
          long_summary?: string | null;
          nuances?: string[] | null;
          processing_ms?: number | null;
          updated_at?: string;
        };
        Relationships: [];
      };

      // ── claims ───────────────────────────────────────────────
      claims: {
        Row: {
          id: string;                          // uuid, PK
          verification_id: string;             // FK → verifications
          raw_text: string;
          normalized_text: string;
          type: 'factual' | 'statistical' | 'quote' | 'predictive' | 'image' | 'unclassified';
          language: string;                    // BCP-47
          entities: Json;                      // NamedEntity[]
          keywords: string[];
          created_at: string;
        };
        Insert: {
          id?: string;
          verification_id: string;
          raw_text: string;
          normalized_text: string;
          type: 'factual' | 'statistical' | 'quote' | 'predictive' | 'image' | 'unclassified';
          language?: string;
          entities?: Json;
          keywords?: string[];
          created_at?: string;
        };
        Update: never; // claims are immutable once written
        Relationships: [];
      };

      // ── sources ──────────────────────────────────────────────
      sources: {
        Row: {
          id: string;                          // uuid, PK
          verification_id: string;             // FK → verifications
          url: string;
          domain: string;
          title: string;
          snippet: string;
          full_text: string | null;
          published_at: string | null;
          fetched_at: string;
          source_type: SourceType;
          language: string;
          authors: string[];
          stance: 'supports' | 'contradicts' | 'neutral' | 'unrelated';
          relevance_score: number;             // 0–100
          credibility_score: number;           // 0–100
          composite_score: number;             // 0–100
          rank_position: number;
          ranking_factors: Json;               // RankingFactorBreakdown
          created_at: string;
        };
        Insert: {
          id?: string;
          verification_id: string;
          url: string;
          domain: string;
          title: string;
          snippet: string;
          full_text?: string | null;
          published_at?: string | null;
          fetched_at?: string;
          source_type: SourceType;
          language?: string;
          authors?: string[];
          stance: 'supports' | 'contradicts' | 'neutral' | 'unrelated';
          relevance_score: number;
          credibility_score: number;
          composite_score: number;
          rank_position: number;
          ranking_factors?: Json;
          created_at?: string;
        };
        Update: {
          stance?: 'supports' | 'contradicts' | 'neutral' | 'unrelated';
          rank_position?: number;
        };
        Relationships: [];
      };

      // ── image_analyses ───────────────────────────────────────
      image_analyses: {
        Row: {
          id: string;                          // uuid, PK
          verification_id: string;             // FK → verifications
          storage_path: string;                // path in Supabase Storage bucket
          width_px: number;
          height_px: number;
          format: 'jpeg' | 'png' | 'webp' | 'gif' | 'avif';
          size_bytes: number;
          has_exif: boolean;
          exif_data: Json | null;
          ai_generated: boolean | null;
          ai_confidence: number | null;        // 0–100
          manipulated: boolean | null;
          manipulation_confidence: number | null;
          assessment_verdict: ImageFinalVerdict | null;
          assessment_confidence: number | null;
          reverse_search_results: Json | null; // ReverseImageSearchResult
          processing_ms: number | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          verification_id: string;
          storage_path: string;
          width_px: number;
          height_px: number;
          format: 'jpeg' | 'png' | 'webp' | 'gif' | 'avif';
          size_bytes: number;
          has_exif?: boolean;
          exif_data?: Json | null;
          ai_generated?: boolean | null;
          ai_confidence?: number | null;
          manipulated?: boolean | null;
          manipulation_confidence?: number | null;
          assessment_verdict?: ImageAssessmentVerdict | null;
          assessment_confidence?: number | null;
          reverse_search_results?: Json | null;
          processing_ms?: number | null;
          created_at?: string;
        };
        Update: {
          ai_generated?: boolean | null;
          ai_confidence?: number | null;
          manipulated?: boolean | null;
          manipulation_confidence?: number | null;
          assessment_verdict?: ImageAssessmentVerdict | null;
          assessment_confidence?: number | null;
          reverse_search_results?: Json | null;
          processing_ms?: number | null;
        };
        Relationships: [];
      };

      // ── usage_events ─────────────────────────────────────────
      usage_events: {
        Row: {
          id: string;
          user_id: string;
          event_type: UsageEventType;
          verification_id: string | null;
          metadata: Json | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          event_type: UsageEventType;
          verification_id?: string | null;
          metadata?: Json | null;
          created_at?: string;
        };
        Update: never;
        Relationships: [];
      };

      // ── user_profiles ────────────────────────────────────────
      user_profiles: {
        Row: {
          id: string;                          // = auth.users.id
          clerk_user_id: string;               // Clerk's user ID
          plan: 'free' | 'pro' | 'team' | 'enterprise';
          verifications_used_this_month: number;
          verifications_limit: number;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id: string;
          clerk_user_id: string;
          plan?: 'free' | 'pro' | 'team' | 'enterprise';
          verifications_used_this_month?: number;
          verifications_limit?: number;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          plan?: 'free' | 'pro' | 'team' | 'enterprise';
          verifications_used_this_month?: number;
          verifications_limit?: number;
          updated_at?: string;
        };
        Relationships: [];
      };

    };

    Views: {
      verification_summaries: {
        Row: {
          id: string;
          user_id: string;
          raw_input: string;
          input_type: string;
          verdict_label: VerdictLabel | null;
          confidence_score: number | null;
          short_summary: string | null;
          source_count: number;
          created_at: string;
        };
        Relationships: [];
      };
    };

    Functions: {
      increment_usage: {
        Args: { p_user_id: string };
        Returns: { allowed: boolean; remaining: number };
      };
      get_user_stats: {
        Args: { p_user_id: string };
        Returns: {
          total_verifications: number;
          this_month: number;
          plan: string;
          remaining: number;
        };
      };
    };

    Enums: {
      verdict_label: VerdictLabel;
      source_type: SourceType;
      image_assessment_verdict: ImageAssessmentVerdict;
    };

    CompositeTypes: Record<string, never>;
  };
};

// ─────────────────────────────────────────────────────────────
// SHARED ENUM TYPES
// ─────────────────────────────────────────────────────────────

export type VerdictLabel =
  | 'TRUE'
  | 'LIKELY_TRUE'
  | 'MIXED'
  | 'LIKELY_FALSE'
  | 'FALSE'
  | 'UNVERIFIABLE';

export type SourceType =
  | 'news_outlet'
  | 'scientific_journal'
  | 'government'
  | 'ngo'
  | 'social_media'
  | 'blog'
  | 'wiki'
  | 'official_statement'
  | 'unknown';

export type ImageFinalVerdict =
  | 'real'
  | 'misleading'
  | 'ai_generated'
  | 'manipulated'
  | 'uncertain';

/** @deprecated use ImageFinalVerdict */
export type ImageAssessmentVerdict = ImageFinalVerdict;

export type UsageEventType =
  | 'verification_started'
  | 'verification_completed'
  | 'image_uploaded'
  | 'export_downloaded';

// ─────────────────────────────────────────────────────────────
// CONVENIENCE ROW TYPES
// ─────────────────────────────────────────────────────────────

export type VerificationRow = Database['public']['Tables']['verifications']['Row'];
export type VerificationInsert = Database['public']['Tables']['verifications']['Insert'];
export type VerificationUpdate = Database['public']['Tables']['verifications']['Update'];

export type SourceRow = Database['public']['Tables']['sources']['Row'];
export type SourceInsert = Database['public']['Tables']['sources']['Insert'];

export type ClaimRow = Database['public']['Tables']['claims']['Row'];
export type ClaimInsert = Database['public']['Tables']['claims']['Insert'];

export type ImageAnalysisRow = Database['public']['Tables']['image_analyses']['Row'];
export type ImageAnalysisInsert = Database['public']['Tables']['image_analyses']['Insert'];

export type UserProfileRow = Database['public']['Tables']['user_profiles']['Row'];
export type UsageEventInsert = Database['public']['Tables']['usage_events']['Insert'];
