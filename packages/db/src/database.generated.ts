export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "12.2.0"
  }
  cadence: {
    Tables: {
      notes: {
        Row: {
          body: string | null
          created_at: string
          id: string
          org_id: string
          title: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          body?: string | null
          created_at?: string
          id?: string
          org_id: string
          title: string
          updated_at?: string
          user_id: string
        }
        Update: {
          body?: string | null
          created_at?: string
          id?: string
          org_id?: string
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      [_ in never]: never
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
  public: {
    Tables: {
      applications: {
        Row: {
          applied_at: string | null
          created_at: string
          id: string
          next_action_at: string | null
          notes: string | null
          opportunity_id: string
          org_id: string
          outcome: string | null
          owner_user_id: string | null
          stage: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          applied_at?: string | null
          created_at?: string
          id?: string
          next_action_at?: string | null
          notes?: string | null
          opportunity_id: string
          org_id: string
          outcome?: string | null
          owner_user_id?: string | null
          stage?: string
          updated_at?: string
        }
        Update: {
          applied_at?: string | null
          created_at?: string
          id?: string
          next_action_at?: string | null
          notes?: string | null
          opportunity_id?: string
          org_id?: string
          outcome?: string | null
          owner_user_id?: string | null
          stage?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "applications_opportunity_id_fkey"
            columns: ["opportunity_id"]
            isOneToOne: false
            referencedRelation: "opportunities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "applications_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      artifact_claims: {
        Row: {
          artifact_id: string
          audit_note: string | null
          claim_text: string
          created_at: string
          fact_id: string | null
          id: string
          org_id: string
          support: string
        }
        ComputedFields: never
        Insert: {
          artifact_id: string
          audit_note?: string | null
          claim_text: string
          created_at?: string
          fact_id?: string | null
          id?: string
          org_id: string
          support?: string
        }
        Update: {
          artifact_id?: string
          audit_note?: string | null
          claim_text?: string
          created_at?: string
          fact_id?: string | null
          id?: string
          org_id?: string
          support?: string
        }
        Relationships: [
          {
            foreignKeyName: "artifact_claims_artifact_id_fkey"
            columns: ["artifact_id"]
            isOneToOne: false
            referencedRelation: "artifacts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "artifact_claims_fact_id_fkey"
            columns: ["fact_id"]
            isOneToOne: false
            referencedRelation: "context_facts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "artifact_claims_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      artifacts: {
        Row: {
          approved_at: string | null
          approved_by: string | null
          base_artifact_id: string | null
          career_profile_id: string
          content: NonNullable<Json>
          content_markdown: string | null
          created_at: string
          created_by: string | null
          id: string
          kind: string
          model: string | null
          opportunity_id: string | null
          org_id: string
          prompt_version: string | null
          status: string
          storage_path: string | null
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          approved_at?: string | null
          approved_by?: string | null
          base_artifact_id?: string | null
          career_profile_id: string
          content?: NonNullable<Json>
          content_markdown?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          kind: string
          model?: string | null
          opportunity_id?: string | null
          org_id: string
          prompt_version?: string | null
          status?: string
          storage_path?: string | null
          title: string
          updated_at?: string
        }
        Update: {
          approved_at?: string | null
          approved_by?: string | null
          base_artifact_id?: string | null
          career_profile_id?: string
          content?: NonNullable<Json>
          content_markdown?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          kind?: string
          model?: string | null
          opportunity_id?: string | null
          org_id?: string
          prompt_version?: string | null
          status?: string
          storage_path?: string | null
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "artifacts_base_artifact_id_fkey"
            columns: ["base_artifact_id"]
            isOneToOne: false
            referencedRelation: "artifacts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "artifacts_career_profile_id_fkey"
            columns: ["career_profile_id"]
            isOneToOne: false
            referencedRelation: "career_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "artifacts_career_profile_id_org_id_fkey"
            columns: ["career_profile_id", "org_id"]
            isOneToOne: false
            referencedRelation: "career_profiles"
            referencedColumns: ["id", "org_id"]
          },
          {
            foreignKeyName: "artifacts_opportunity_id_fkey"
            columns: ["opportunity_id"]
            isOneToOne: false
            referencedRelation: "opportunities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "artifacts_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      audit_log: {
        Row: {
          action: string
          actor_id: string | null
          after: Json | null
          before: Json | null
          created_at: string
          entity_id: string | null
          entity_type: string
          id: string
          ip: unknown
          org_id: string
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_id?: string | null
          after?: Json | null
          before?: Json | null
          created_at?: string
          entity_id?: string | null
          entity_type: string
          id?: string
          ip?: unknown
          org_id: string
        }
        Update: {
          action?: string
          actor_id?: string | null
          after?: Json | null
          before?: Json | null
          created_at?: string
          entity_id?: string | null
          entity_type?: string
          id?: string
          ip?: unknown
          org_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "audit_log_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      career_profiles: {
        Row: {
          application_defaults: NonNullable<Json>
          availability: string | null
          base_resume_path: string | null
          constraints: NonNullable<Json>
          created_at: string
          email: string | null
          headline: string | null
          id: string
          is_shared: boolean
          kind: string
          links: NonNullable<Json>
          location: string | null
          name: string
          notice_period: string | null
          org_id: string
          owner_user_id: string | null
          phone: string | null
          pronouns: string | null
          publishing_context: NonNullable<Json>
          remote_preference: string | null
          salary_currency: string
          salary_min: number | null
          summary: string | null
          timezone: string
          updated_at: string
          work_authorization: string | null
        }
        ComputedFields: never
        Insert: {
          application_defaults?: NonNullable<Json>
          availability?: string | null
          base_resume_path?: string | null
          constraints?: NonNullable<Json>
          created_at?: string
          email?: string | null
          headline?: string | null
          id?: string
          is_shared?: boolean
          kind?: string
          links?: NonNullable<Json>
          location?: string | null
          name: string
          notice_period?: string | null
          org_id: string
          owner_user_id?: string | null
          phone?: string | null
          pronouns?: string | null
          publishing_context?: NonNullable<Json>
          remote_preference?: string | null
          salary_currency?: string
          salary_min?: number | null
          summary?: string | null
          timezone?: string
          updated_at?: string
          work_authorization?: string | null
        }
        Update: {
          application_defaults?: NonNullable<Json>
          availability?: string | null
          base_resume_path?: string | null
          constraints?: NonNullable<Json>
          created_at?: string
          email?: string | null
          headline?: string | null
          id?: string
          is_shared?: boolean
          kind?: string
          links?: NonNullable<Json>
          location?: string | null
          name?: string
          notice_period?: string | null
          org_id?: string
          owner_user_id?: string | null
          phone?: string | null
          pronouns?: string | null
          publishing_context?: NonNullable<Json>
          remote_preference?: string | null
          salary_currency?: string
          salary_min?: number | null
          summary?: string | null
          timezone?: string
          updated_at?: string
          work_authorization?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "career_profiles_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      content_pieces: {
        Row: {
          angle: string | null
          approved_at: string | null
          approved_by: string | null
          body: string
          career_profile_id: string
          created_at: string
          created_by: string | null
          decision_note: string | null
          expected_outcome: NonNullable<Json>
          fact_ids: string[]
          format: string
          id: string
          model: string | null
          org_id: string
          platform: string
          posted_at: string | null
          posted_url: string | null
          prompt_version: string | null
          scheduled_for: string | null
          signal_id: string | null
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          angle?: string | null
          approved_at?: string | null
          approved_by?: string | null
          body: string
          career_profile_id: string
          created_at?: string
          created_by?: string | null
          decision_note?: string | null
          expected_outcome?: NonNullable<Json>
          fact_ids?: string[]
          format: string
          id?: string
          model?: string | null
          org_id: string
          platform: string
          posted_at?: string | null
          posted_url?: string | null
          prompt_version?: string | null
          scheduled_for?: string | null
          signal_id?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          angle?: string | null
          approved_at?: string | null
          approved_by?: string | null
          body?: string
          career_profile_id?: string
          created_at?: string
          created_by?: string | null
          decision_note?: string | null
          expected_outcome?: NonNullable<Json>
          fact_ids?: string[]
          format?: string
          id?: string
          model?: string | null
          org_id?: string
          platform?: string
          posted_at?: string | null
          posted_url?: string | null
          prompt_version?: string | null
          scheduled_for?: string | null
          signal_id?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "content_pieces_career_profile_id_fkey"
            columns: ["career_profile_id"]
            isOneToOne: false
            referencedRelation: "career_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "content_pieces_career_profile_id_org_id_fkey"
            columns: ["career_profile_id", "org_id"]
            isOneToOne: false
            referencedRelation: "career_profiles"
            referencedColumns: ["id", "org_id"]
          },
          {
            foreignKeyName: "content_pieces_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "content_pieces_signal_id_fkey"
            columns: ["signal_id"]
            isOneToOne: false
            referencedRelation: "signals"
            referencedColumns: ["id"]
          },
        ]
      }
      context_documents: {
        Row: {
          career_profile_id: string
          created_at: string
          created_by: string | null
          extracted: NonNullable<Json>
          id: string
          kind: string
          org_id: string
          storage_path: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          career_profile_id: string
          created_at?: string
          created_by?: string | null
          extracted?: NonNullable<Json>
          id?: string
          kind: string
          org_id: string
          storage_path: string
          updated_at?: string
        }
        Update: {
          career_profile_id?: string
          created_at?: string
          created_by?: string | null
          extracted?: NonNullable<Json>
          id?: string
          kind?: string
          org_id?: string
          storage_path?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "context_documents_career_profile_id_fkey"
            columns: ["career_profile_id"]
            isOneToOne: false
            referencedRelation: "career_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "context_documents_career_profile_id_org_id_fkey"
            columns: ["career_profile_id", "org_id"]
            isOneToOne: false
            referencedRelation: "career_profiles"
            referencedColumns: ["id", "org_id"]
          },
          {
            foreignKeyName: "context_documents_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      context_facts: {
        Row: {
          career_profile_id: string
          created_at: string
          created_by: string | null
          evidence: string | null
          id: string
          key: string
          kind: string
          last_used_at: string | null
          org_id: string
          proof_id: string | null
          source_url: string | null
          updated_at: string
          value: NonNullable<Json>
          verified: boolean
          verified_at: string | null
          verified_by: string | null
        }
        ComputedFields: never
        Insert: {
          career_profile_id: string
          created_at?: string
          created_by?: string | null
          evidence?: string | null
          id?: string
          key: string
          kind: string
          last_used_at?: string | null
          org_id: string
          proof_id?: string | null
          source_url?: string | null
          updated_at?: string
          value: NonNullable<Json>
          verified?: boolean
          verified_at?: string | null
          verified_by?: string | null
        }
        Update: {
          career_profile_id?: string
          created_at?: string
          created_by?: string | null
          evidence?: string | null
          id?: string
          key?: string
          kind?: string
          last_used_at?: string | null
          org_id?: string
          proof_id?: string | null
          source_url?: string | null
          updated_at?: string
          value?: NonNullable<Json>
          verified?: boolean
          verified_at?: string | null
          verified_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "context_facts_career_profile_id_fkey"
            columns: ["career_profile_id"]
            isOneToOne: false
            referencedRelation: "career_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "context_facts_career_profile_id_org_id_fkey"
            columns: ["career_profile_id", "org_id"]
            isOneToOne: false
            referencedRelation: "career_profiles"
            referencedColumns: ["id", "org_id"]
          },
          {
            foreignKeyName: "context_facts_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      direction_presets: {
        Row: {
          config: NonNullable<Json>
          created_at: string
          id: string
          is_system: boolean
          key: string
          label: string
          org_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          config: NonNullable<Json>
          created_at?: string
          id?: string
          is_system?: boolean
          key: string
          label: string
          org_id?: string | null
          updated_at?: string
        }
        Update: {
          config?: NonNullable<Json>
          created_at?: string
          id?: string
          is_system?: boolean
          key?: string
          label?: string
          org_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "direction_presets_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      invitations: {
        Row: {
          accepted_at: string | null
          created_at: string
          email: string
          expires_at: string
          id: string
          invited_by: string | null
          org_id: string
          role: string
          status: string
          token_hash: string
        }
        ComputedFields: never
        Insert: {
          accepted_at?: string | null
          created_at?: string
          email: string
          expires_at: string
          id?: string
          invited_by?: string | null
          org_id: string
          role?: string
          status?: string
          token_hash: string
        }
        Update: {
          accepted_at?: string | null
          created_at?: string
          email?: string
          expires_at?: string
          id?: string
          invited_by?: string | null
          org_id?: string
          role?: string
          status?: string
          token_hash?: string
        }
        Relationships: [
          {
            foreignKeyName: "invitations_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      jobs: {
        Row: {
          attempts: number
          created_at: string
          id: string
          last_error: string | null
          locked_at: string | null
          locked_by: string | null
          max_attempts: number
          org_id: string | null
          payload: NonNullable<Json>
          run_after: string
          status: string
          type: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          created_at?: string
          id?: string
          last_error?: string | null
          locked_at?: string | null
          locked_by?: string | null
          max_attempts?: number
          org_id?: string | null
          payload?: NonNullable<Json>
          run_after?: string
          status?: string
          type: string
          updated_at?: string
        }
        Update: {
          attempts?: number
          created_at?: string
          id?: string
          last_error?: string | null
          locked_at?: string | null
          locked_by?: string | null
          max_attempts?: number
          org_id?: string | null
          payload?: NonNullable<Json>
          run_after?: string
          status?: string
          type?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "jobs_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      llm_runs: {
        Row: {
          cost_usd: number | null
          created_at: string
          created_by: string | null
          error: string | null
          id: string
          input_tokens: number | null
          latency_ms: number | null
          model: string
          org_id: string
          output_tokens: number | null
          prompt_version: string | null
          provider: string
          status: string
          task: string
          trace: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          cost_usd?: number | null
          created_at?: string
          created_by?: string | null
          error?: string | null
          id?: string
          input_tokens?: number | null
          latency_ms?: number | null
          model: string
          org_id: string
          output_tokens?: number | null
          prompt_version?: string | null
          provider: string
          status?: string
          task: string
          trace?: NonNullable<Json>
        }
        Update: {
          cost_usd?: number | null
          created_at?: string
          created_by?: string | null
          error?: string | null
          id?: string
          input_tokens?: number | null
          latency_ms?: number | null
          model?: string
          org_id?: string
          output_tokens?: number | null
          prompt_version?: string | null
          provider?: string
          status?: string
          task?: string
          trace?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "llm_runs_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      notifications: {
        Row: {
          created_at: string
          id: string
          kind: string
          org_id: string
          payload: NonNullable<Json>
          read_at: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          kind: string
          org_id: string
          payload?: NonNullable<Json>
          read_at?: string | null
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          kind?: string
          org_id?: string
          payload?: NonNullable<Json>
          read_at?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "notifications_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      opportunities: {
        Row: {
          career_profile_id: string
          company: string
          currency: string | null
          date_posted: string | null
          dedupe_hash: string
          description: string | null
          direction: string | null
          direction_confidence: number | null
          discovered_at: string
          explanation: NonNullable<Json>
          external_id: string | null
          fit_rationale: string | null
          fit_score: number | null
          geo_eligibility: string | null
          id: string
          location: string | null
          org_id: string
          raw: NonNullable<Json>
          salary_max: number | null
          salary_min: number | null
          scrape_run_id: string | null
          seniority: string | null
          source: string
          status: string
          title: string
          updated_at: string
          url: string | null
        }
        ComputedFields: never
        Insert: {
          career_profile_id: string
          company: string
          currency?: string | null
          date_posted?: string | null
          dedupe_hash: string
          description?: string | null
          direction?: string | null
          direction_confidence?: number | null
          discovered_at?: string
          explanation?: NonNullable<Json>
          external_id?: string | null
          fit_rationale?: string | null
          fit_score?: number | null
          geo_eligibility?: string | null
          id?: string
          location?: string | null
          org_id: string
          raw?: NonNullable<Json>
          salary_max?: number | null
          salary_min?: number | null
          scrape_run_id?: string | null
          seniority?: string | null
          source: string
          status?: string
          title: string
          updated_at?: string
          url?: string | null
        }
        Update: {
          career_profile_id?: string
          company?: string
          currency?: string | null
          date_posted?: string | null
          dedupe_hash?: string
          description?: string | null
          direction?: string | null
          direction_confidence?: number | null
          discovered_at?: string
          explanation?: NonNullable<Json>
          external_id?: string | null
          fit_rationale?: string | null
          fit_score?: number | null
          geo_eligibility?: string | null
          id?: string
          location?: string | null
          org_id?: string
          raw?: NonNullable<Json>
          salary_max?: number | null
          salary_min?: number | null
          scrape_run_id?: string | null
          seniority?: string | null
          source?: string
          status?: string
          title?: string
          updated_at?: string
          url?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "opportunities_career_profile_id_fkey"
            columns: ["career_profile_id"]
            isOneToOne: false
            referencedRelation: "career_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "opportunities_career_profile_id_org_id_fkey"
            columns: ["career_profile_id", "org_id"]
            isOneToOne: false
            referencedRelation: "career_profiles"
            referencedColumns: ["id", "org_id"]
          },
          {
            foreignKeyName: "opportunities_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "opportunities_scrape_run_id_fkey"
            columns: ["scrape_run_id"]
            isOneToOne: false
            referencedRelation: "scrape_runs"
            referencedColumns: ["id"]
          },
        ]
      }
      org_members: {
        Row: {
          created_at: string
          id: string
          invited_by: string | null
          joined_at: string
          org_id: string
          role: string
          status: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          invited_by?: string | null
          joined_at?: string
          org_id: string
          role?: string
          status?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          invited_by?: string | null
          joined_at?: string
          org_id?: string
          role?: string
          status?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "org_members_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      organizations: {
        Row: {
          created_at: string
          created_by: string
          id: string
          name: string
          plan: string
          settings: NonNullable<Json>
          slug: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by: string
          id?: string
          name: string
          plan?: string
          settings?: NonNullable<Json>
          slug: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string
          id?: string
          name?: string
          plan?: string
          settings?: NonNullable<Json>
          slug?: string
          updated_at?: string
        }
        Relationships: []
      }
      post_metrics: {
        Row: {
          captured_at: string
          content_piece_id: string
          id: string
          metric: string
          org_id: string
          value: number
        }
        ComputedFields: never
        Insert: {
          captured_at?: string
          content_piece_id: string
          id?: string
          metric: string
          org_id: string
          value: number
        }
        Update: {
          captured_at?: string
          content_piece_id?: string
          id?: string
          metric?: string
          org_id?: string
          value?: number
        }
        Relationships: [
          {
            foreignKeyName: "post_metrics_content_piece_id_fkey"
            columns: ["content_piece_id"]
            isOneToOne: false
            referencedRelation: "content_pieces"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "post_metrics_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          avatar_url: string | null
          created_at: string
          full_name: string | null
          id: string
          locale: string
          timezone: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          avatar_url?: string | null
          created_at?: string
          full_name?: string | null
          id: string
          locale?: string
          timezone?: string
          updated_at?: string
        }
        Update: {
          avatar_url?: string | null
          created_at?: string
          full_name?: string | null
          id?: string
          locale?: string
          timezone?: string
          updated_at?: string
        }
        Relationships: []
      }
      scrape_run_items: {
        Row: {
          created_at: string
          direction: string | null
          fit_score: number | null
          id: string
          opportunity_id: string
          org_id: string
          run_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          direction?: string | null
          fit_score?: number | null
          id?: string
          opportunity_id: string
          org_id: string
          run_id: string
        }
        Update: {
          created_at?: string
          direction?: string | null
          fit_score?: number | null
          id?: string
          opportunity_id?: string
          org_id?: string
          run_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "scrape_run_items_opportunity_id_fkey"
            columns: ["opportunity_id"]
            isOneToOne: false
            referencedRelation: "opportunities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "scrape_run_items_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "scrape_run_items_run_id_fkey"
            columns: ["run_id"]
            isOneToOne: false
            referencedRelation: "scrape_runs"
            referencedColumns: ["id"]
          },
        ]
      }
      scrape_runs: {
        Row: {
          config_snapshot: NonNullable<Json>
          created_at: string
          error: string | null
          finished_at: string | null
          id: string
          org_id: string
          search_profile_id: string | null
          started_at: string | null
          started_by: string | null
          stats: NonNullable<Json>
          status: string
          trigger: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          config_snapshot: NonNullable<Json>
          created_at?: string
          error?: string | null
          finished_at?: string | null
          id?: string
          org_id: string
          search_profile_id?: string | null
          started_at?: string | null
          started_by?: string | null
          stats?: NonNullable<Json>
          status?: string
          trigger?: string
          updated_at?: string
        }
        Update: {
          config_snapshot?: NonNullable<Json>
          created_at?: string
          error?: string | null
          finished_at?: string | null
          id?: string
          org_id?: string
          search_profile_id?: string | null
          started_at?: string | null
          started_by?: string | null
          stats?: NonNullable<Json>
          status?: string
          trigger?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "scrape_runs_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "scrape_runs_search_profile_id_fkey"
            columns: ["search_profile_id"]
            isOneToOne: false
            referencedRelation: "search_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      search_profile_versions: {
        Row: {
          config: NonNullable<Json>
          created_at: string
          created_by: string | null
          id: string
          org_id: string
          search_profile_id: string
          version: number
        }
        ComputedFields: never
        Insert: {
          config: NonNullable<Json>
          created_at?: string
          created_by?: string | null
          id?: string
          org_id: string
          search_profile_id: string
          version: number
        }
        Update: {
          config?: NonNullable<Json>
          created_at?: string
          created_by?: string | null
          id?: string
          org_id?: string
          search_profile_id?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "search_profile_versions_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "search_profile_versions_search_profile_id_fkey"
            columns: ["search_profile_id"]
            isOneToOne: false
            referencedRelation: "search_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      search_profiles: {
        Row: {
          active: boolean
          career_profile_id: string
          config: NonNullable<Json>
          created_at: string
          created_by: string | null
          description: string | null
          id: string
          last_run_at: string | null
          name: string
          org_id: string
          updated_at: string
          version: number
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          career_profile_id: string
          config: NonNullable<Json>
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          last_run_at?: string | null
          name: string
          org_id: string
          updated_at?: string
          version?: number
        }
        Update: {
          active?: boolean
          career_profile_id?: string
          config?: NonNullable<Json>
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          last_run_at?: string | null
          name?: string
          org_id?: string
          updated_at?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "search_profiles_career_profile_id_fkey"
            columns: ["career_profile_id"]
            isOneToOne: false
            referencedRelation: "career_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "search_profiles_career_profile_id_org_id_fkey"
            columns: ["career_profile_id", "org_id"]
            isOneToOne: false
            referencedRelation: "career_profiles"
            referencedColumns: ["id", "org_id"]
          },
          {
            foreignKeyName: "search_profiles_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      signals: {
        Row: {
          body: string | null
          captured_at: string
          career_profile_id: string
          created_at: string
          id: string
          org_id: string
          source: string
          status: string
          tags: string[]
          title: string
          updated_at: string
          url: string | null
        }
        ComputedFields: never
        Insert: {
          body?: string | null
          captured_at?: string
          career_profile_id: string
          created_at?: string
          id?: string
          org_id: string
          source: string
          status?: string
          tags?: string[]
          title: string
          updated_at?: string
          url?: string | null
        }
        Update: {
          body?: string | null
          captured_at?: string
          career_profile_id?: string
          created_at?: string
          id?: string
          org_id?: string
          source?: string
          status?: string
          tags?: string[]
          title?: string
          updated_at?: string
          url?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "signals_career_profile_id_fkey"
            columns: ["career_profile_id"]
            isOneToOne: false
            referencedRelation: "career_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "signals_career_profile_id_org_id_fkey"
            columns: ["career_profile_id", "org_id"]
            isOneToOne: false
            referencedRelation: "career_profiles"
            referencedColumns: ["id", "org_id"]
          },
          {
            foreignKeyName: "signals_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      target_companies: {
        Row: {
          active: boolean
          ats_type: string | null
          board_slug: string
          created_at: string
          id: string
          last_scraped_at: string | null
          name: string
          org_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          ats_type?: string | null
          board_slug: string
          created_at?: string
          id?: string
          last_scraped_at?: string | null
          name: string
          org_id: string
          updated_at?: string
        }
        Update: {
          active?: boolean
          ats_type?: string | null
          board_slug?: string
          created_at?: string
          id?: string
          last_scraped_at?: string | null
          name?: string
          org_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "target_companies_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      team_members: {
        Row: {
          created_at: string
          id: string
          org_id: string
          role: string
          team_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          org_id: string
          role?: string
          team_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          org_id?: string
          role?: string
          team_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "team_members_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_members_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
        ]
      }
      teams: {
        Row: {
          created_at: string
          description: string | null
          id: string
          name: string
          org_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string | null
          id?: string
          name: string
          org_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          description?: string | null
          id?: string
          name?: string
          org_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "teams_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      usage_counters: {
        Row: {
          created_at: string
          generations: number
          id: string
          org_id: string
          period_start: string
          scrapes: number
          storage_bytes: number
          tokens: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          generations?: number
          id?: string
          org_id: string
          period_start: string
          scrapes?: number
          storage_bytes?: number
          tokens?: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          generations?: number
          id?: string
          org_id?: string
          period_start?: string
          scrapes?: number
          storage_bytes?: number
          tokens?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "usage_counters_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      accept_invitation: { Args: { p_token: string }; Returns: string }
      claim_job: {
        Args: { p_types?: string[]; p_worker: string }
        Returns: {
          attempts: number
          created_at: string
          id: string
          last_error: string | null
          locked_at: string | null
          locked_by: string | null
          max_attempts: number
          org_id: string | null
          payload: NonNullable<Json>
          run_after: string
          status: string
          type: string
          updated_at: string
        }[]
        SetofOptions: {
          from: "*"
          to: "jobs"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      create_organization: {
        Args: { p_name: string; p_slug: string }
        Returns: string
      }
      finish_job: {
        Args: { p_error?: string; p_id: string; p_status: string }
        Returns: undefined
      }
      has_org_role: {
        Args: { roles: string[]; target_org: string }
        Returns: boolean
      }
      increment_usage: {
        Args: {
          p_generations?: number
          p_org: string
          p_scrapes?: number
          p_tokens?: number
        }
        Returns: {
          created_at: string
          generations: number
          id: string
          org_id: string
          period_start: string
          scrapes: number
          storage_bytes: number
          tokens: number
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "usage_counters"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      is_org_member: { Args: { target_org: string }; Returns: boolean }
      org_role: { Args: { target_org: string }; Returns: string }
      plan_profile_limit: { Args: { p_plan: string }; Returns: number }
      preview_invitation: {
        Args: { p_token: string }
        Returns: {
          email: string
          expires_at: string
          org_id: string
          org_name: string
          role: string
        }[]
      }
      reap_stale_jobs: { Args: { p_stale_after?: string }; Returns: number }
      shares_org_with: { Args: { target_user: string }; Returns: boolean }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  cadence: {
    Enums: {},
  },
  public: {
    Enums: {},
  },
} as const
