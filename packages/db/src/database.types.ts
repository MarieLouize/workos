/**
 * Hand-written until `pnpm db:types` runs against a live local Supabase.
 * Regenerate with: supabase gen types typescript --local > packages/db/src/database.types.ts
 */
export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type OrganizationRow = {
  id: string;
  name: string;
  slug: string;
  plan: 'free' | 'pro' | 'team';
  created_by: string;
  settings: Json;
  created_at: string;
  updated_at: string;
};

export type ProfileRow = {
  id: string;
  full_name: string | null;
  avatar_url: string | null;
  timezone: string;
  locale: string;
  created_at: string;
  updated_at: string;
};

export type OrgMemberRow = {
  id: string;
  org_id: string;
  user_id: string;
  role: 'owner' | 'admin' | 'member' | 'viewer';
  status: 'active' | 'suspended';
  invited_by: string | null;
  joined_at: string;
  created_at: string;
};

export type TeamRow = {
  id: string;
  org_id: string;
  name: string;
  description: string | null;
  created_at: string;
  updated_at: string;
};

export type TeamMemberRow = {
  id: string;
  org_id: string;
  team_id: string;
  user_id: string;
  role: 'lead' | 'member' | 'viewer';
  created_at: string;
};

export type CareerProfileRow = {
  id: string;
  org_id: string;
  name: string;
  kind: 'personal' | 'brand' | 'client';
  headline: string | null;
  location: string | null;
  timezone: string;
  work_authorization: string | null;
  constraints: Json;
  is_shared: boolean;
  owner_user_id: string | null;
  created_at: string;
  updated_at: string;
};

export type ContextFactRow = {
  id: string;
  org_id: string;
  career_profile_id: string;
  kind:
    | 'skill'
    | 'experience'
    | 'metric'
    | 'constraint'
    | 'voice'
    | 'preference'
    | 'education'
    | 'project';
  key: string;
  value: Json;
  evidence: string | null;
  source_url: string | null;
  proof_id: string | null;
  verified: boolean;
  verified_by: string | null;
  last_used_at: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
};

export type DirectionPresetRow = {
  id: string;
  org_id: string | null;
  key: string;
  label: string;
  config: Json;
  is_system: boolean;
  created_at: string;
  updated_at: string;
};

export type SearchProfileRow = {
  id: string;
  org_id: string;
  career_profile_id: string;
  name: string;
  description: string | null;
  config: Json;
  version: number;
  active: boolean;
  created_by: string | null;
  last_run_at: string | null;
  created_at: string;
  updated_at: string;
};

export type SearchProfileVersionRow = {
  id: string;
  org_id: string;
  search_profile_id: string;
  version: number;
  config: Json;
  created_by: string | null;
  created_at: string;
};


export type ScrapeRunItemRow = {
  id: string;
  org_id: string;
  run_id: string;
  opportunity_id: string;
  fit_score: number | null;
  direction: string | null;
  created_at: string;
};

export type ScrapeRunRow = {
  id: string;
  org_id: string;
  search_profile_id: string | null;
  config_snapshot: Json;
  trigger: 'manual' | 'schedule' | 'retry';
  status: 'queued' | 'running' | 'completed' | 'failed' | 'cancelled';
  stats: Json;
  error: string | null;
  started_by: string | null;
  started_at: string | null;
  finished_at: string | null;
  created_at: string;
  updated_at: string;
};

export type OpportunityRow = {
  id: string;
  org_id: string;
  career_profile_id: string;
  scrape_run_id: string | null;
  source: string;
  external_id: string | null;
  url: string | null;
  title: string;
  company: string;
  location: string | null;
  description: string | null;
  geo_eligibility: string | null;
  salary_min: number | null;
  salary_max: number | null;
  currency: string | null;
  seniority: string | null;
  direction: string | null;
  direction_confidence: number | null;
  explanation: Json;
  fit_score: number | null;
  fit_rationale: string | null;
  status: 'new' | 'shortlisted' | 'rejected' | 'applied' | 'archived';
  dedupe_hash: string;
  raw: Json;
  date_posted: string | null;
  discovered_at: string;
  updated_at: string;
};

export type ApplicationRow = {
  id: string;
  org_id: string;
  opportunity_id: string;
  owner_user_id: string | null;
  stage: 'draft' | 'applied' | 'followed_up' | 'interviewing' | 'offer' | 'rejected' | 'withdrawn';
  applied_at: string | null;
  next_action_at: string | null;
  notes: string | null;
  outcome: string | null;
  created_at: string;
  updated_at: string;
};

export type ArtifactRow = {
  id: string;
  org_id: string;
  career_profile_id: string;
  opportunity_id: string | null;
  kind: 'resume' | 'cover_letter' | 'form_answer' | 'outreach' | 'content_draft' | 'content_angle';
  status: 'draft' | 'needs_evidence' | 'approved' | 'exported' | 'archived';
  title: string;
  content: Json;
  content_markdown: string | null;
  storage_path: string | null;
  model: string | null;
  prompt_version: string | null;
  base_artifact_id: string | null;
  created_by: string | null;
  approved_by: string | null;
  approved_at: string | null;
  created_at: string;
  updated_at: string;
};

export type ArtifactClaimRow = {
  id: string;
  org_id: string;
  artifact_id: string;
  claim_text: string;
  fact_id: string | null;
  support: 'supported' | 'weak' | 'unsupported';
  audit_note: string | null;
  created_at: string;
};

export type LlmRunRow = {
  id: string;
  org_id: string;
  task: string;
  provider: string;
  model: string;
  prompt_version: string | null;
  input_tokens: number | null;
  output_tokens: number | null;
  cost_usd: number | null;
  latency_ms: number | null;
  status: 'succeeded' | 'failed' | 'fallback';
  error: string | null;
  trace: Json;
  created_by: string | null;
  created_at: string;
};

export type SignalRow = {
  id: string;
  org_id: string;
  career_profile_id: string;
  source: string;
  url: string | null;
  title: string;
  body: string | null;
  tags: string[];
  status: 'new' | 'saved' | 'used' | 'rejected';
  captured_at: string;
  created_at: string;
  updated_at: string;
};

export type PostMetricRow = {
  id: string;
  org_id: string;
  content_piece_id: string;
  metric: string;
  value: number;
  captured_at: string;
};

export type ContentPieceRow = {
  id: string;
  org_id: string;
  career_profile_id: string;
  signal_id: string | null;
  format: 'single' | 'thread' | 'card' | 'reply' | 'article';
  platform: 'linkedin' | 'x' | 'instagram' | 'threads' | 'blog' | 'other';
  body: string;
  status: 'idea' | 'draft' | 'needs_review' | 'approved' | 'scheduled' | 'posted' | 'measured' | 'rejected';
  expected_outcome: Json;
  decision_note: string | null;
  fact_ids: string[];
  model: string | null;
  prompt_version: string | null;
  angle: string | null;
  scheduled_for: string | null;
  posted_url: string | null;
  posted_at: string | null;
  created_by: string | null;
  approved_by: string | null;
  approved_at: string | null;
  created_at: string;
  updated_at: string;
};


export type InvitationRow = {
  id: string;
  org_id: string;
  email: string;
  role: 'admin' | 'member' | 'viewer';
  token_hash: string;
  status: 'pending' | 'accepted' | 'revoked' | 'expired';
  invited_by: string | null;
  expires_at: string;
  accepted_at: string | null;
  created_at: string;
};

export type AuditLogRow = {
  id: string;
  org_id: string;
  actor_id: string | null;
  action: string;
  entity_type: string;
  entity_id: string | null;
  before: Json | null;
  after: Json | null;
  ip: string | null;
  created_at: string;
};

export type UsageCounterRow = {
  id: string;
  org_id: string;
  period_start: string;
  scrapes: number;
  generations: number;
  tokens: number;
  storage_bytes: number;
  created_at: string;
  updated_at: string;
};

export type NotificationRow = {
  id: string;
  org_id: string;
  user_id: string;
  kind: string;
  payload: Json;
  read_at: string | null;
  created_at: string;
};

export type JobRow = {
  id: string;
  org_id: string | null;
  type: string;
  payload: Json;
  status: 'queued' | 'running' | 'completed' | 'failed' | 'cancelled';
  attempts: number;
  max_attempts: number;
  run_after: string;
  locked_by: string | null;
  locked_at: string | null;
  last_error: string | null;
  created_at: string;
  updated_at: string;
};

type Table<Row> = {
  Row: Row;
  Insert: Partial<Row>;
  Update: Partial<Row>;
  Relationships: [];
};

export interface Database {
  public: {
    Tables: {
      profiles: Table<ProfileRow>;
      organizations: Table<OrganizationRow>;
      org_members: Table<OrgMemberRow>;
      teams: Table<TeamRow>;
      team_members: Table<TeamMemberRow>;
      career_profiles: Table<CareerProfileRow>;
      context_facts: Table<ContextFactRow>;
      direction_presets: Table<DirectionPresetRow>;
      search_profiles: Table<SearchProfileRow>;
      search_profile_versions: Table<SearchProfileVersionRow>;
      scrape_runs: Table<ScrapeRunRow>;
      scrape_run_items: Table<ScrapeRunItemRow>;
      opportunities: Table<OpportunityRow>;
      applications: Table<ApplicationRow>;
      artifacts: Table<ArtifactRow>;
      artifact_claims: Table<ArtifactClaimRow>;
      llm_runs: Table<LlmRunRow>;
      content_pieces: Table<ContentPieceRow>;
      signals: Table<SignalRow>;
      post_metrics: Table<PostMetricRow>;
      jobs: Table<JobRow>;
      invitations: Table<InvitationRow>;
      audit_log: Table<AuditLogRow>;
      usage_counters: Table<UsageCounterRow>;
      notifications: Table<NotificationRow>;
    };
    Views: Record<string, never>;
    Functions: {
      create_organization: {
        Args: { p_name: string; p_slug: string };
        Returns: string;
      };
      accept_invitation: {
        Args: { p_token: string };
        Returns: string;
      };
      preview_invitation: {
        Args: { p_token: string };
        Returns: { org_id: string; org_name: string; email: string; role: string; expires_at: string }[];
      };
      claim_job: {
        Args: { p_worker: string; p_types?: string[] | null };
        Returns: JobRow[];
      };
      finish_job: {
        Args: { p_id: string; p_status: string; p_error?: string | null };
        Returns: void;
      };
      reap_stale_jobs: {
        Args: { p_stale_after?: string };
        Returns: number;
      };
      increment_usage: {
        Args: { p_org: string; p_scrapes?: number; p_generations?: number; p_tokens?: number };
        Returns: UsageCounterRow;
      };
    };
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
}
