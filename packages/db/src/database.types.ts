import type {
  Database as GeneratedDatabase,
  Json as GeneratedJson,
} from './database.generated.js';

export type { Json } from './database.generated.js';
export type { Database as GeneratedDatabase } from './database.generated.js';

type PublicSchema = GeneratedDatabase['public'];
type PublicTables = PublicSchema['Tables'];

/**
 * Generated Supabase types describe CHECK-constrained text columns as `string`.
 * The app benefits from the actual unions, so we narrow those columns here in
 * one place instead of casting at every query site.
 */
type OverrideTable<T extends { Row: object; Insert: object; Update: object }, O> = Omit<T, 'Row' | 'Insert' | 'Update'> & {
  Row: Omit<T['Row'], keyof O> & O;
  Insert: Omit<T['Insert'], keyof O> & Partial<O>;
  Update: Omit<T['Update'], keyof O> & Partial<O>;
};

type Plan = 'free' | 'pro' | 'team';
type OrgRole = 'owner' | 'admin' | 'member' | 'viewer';
type OrgStatus = 'active' | 'suspended';
type InviteRole = 'admin' | 'member' | 'viewer';
type InviteStatus = 'pending' | 'accepted' | 'revoked' | 'expired';
type TeamMemberRole = 'lead' | 'member' | 'viewer';
type CareerKind = 'personal' | 'brand' | 'client';
type ContextKind =
  | 'skill'
  | 'experience'
  | 'metric'
  | 'constraint'
  | 'voice'
  | 'preference'
  | 'education'
  | 'project';
type RunTrigger = 'manual' | 'schedule' | 'retry';
type RunStatus = 'queued' | 'running' | 'completed' | 'failed' | 'cancelled';
type OpportunityStatus = 'new' | 'shortlisted' | 'rejected' | 'applied' | 'archived';
type ApplicationStage =
  | 'draft'
  | 'applied'
  | 'followed_up'
  | 'interviewing'
  | 'offer'
  | 'rejected'
  | 'withdrawn';
type ArtifactKind = 'resume' | 'cover_letter' | 'form_answer' | 'outreach' | 'content_draft' | 'content_angle';
type ArtifactStatus = 'draft' | 'needs_evidence' | 'approved' | 'exported' | 'archived';
type ClaimSupport = 'supported' | 'weak' | 'unsupported';
type LlmStatus = 'succeeded' | 'failed' | 'fallback';
type ContentFormat = 'single' | 'thread' | 'card' | 'reply' | 'article';
type ContentPlatform = 'linkedin' | 'x' | 'instagram' | 'threads' | 'blog' | 'other';
type ContentStatus =
  | 'idea'
  | 'draft'
  | 'needs_review'
  | 'approved'
  | 'scheduled'
  | 'posted'
  | 'measured'
  | 'rejected';
type SignalStatus = 'new' | 'saved' | 'used' | 'rejected';
type JobStatus = 'queued' | 'running' | 'completed' | 'failed' | 'cancelled';

type NarrowTables = Omit<
  PublicTables,
  | 'organizations'
  | 'org_members'
  | 'invitations'
  | 'team_members'
  | 'career_profiles'
  | 'context_facts'
  | 'scrape_runs'
  | 'opportunities'
  | 'applications'
  | 'artifacts'
  | 'artifact_claims'
  | 'llm_runs'
  | 'content_pieces'
  | 'signals'
  | 'jobs'
> & {
  organizations: OverrideTable<PublicTables['organizations'], { plan: Plan }>;
  org_members: OverrideTable<PublicTables['org_members'], { role: OrgRole; status: OrgStatus }>;
  invitations: OverrideTable<PublicTables['invitations'], { role: InviteRole; status: InviteStatus }>;
  team_members: OverrideTable<PublicTables['team_members'], { role: TeamMemberRole }>;
  career_profiles: OverrideTable<PublicTables['career_profiles'], { kind: CareerKind }>;
  context_facts: OverrideTable<PublicTables['context_facts'], { kind: ContextKind }>;
  scrape_runs: OverrideTable<PublicTables['scrape_runs'], { trigger: RunTrigger; status: RunStatus }>;
  opportunities: OverrideTable<PublicTables['opportunities'], { status: OpportunityStatus }>;
  applications: OverrideTable<PublicTables['applications'], { stage: ApplicationStage }>;
  artifacts: OverrideTable<PublicTables['artifacts'], { kind: ArtifactKind; status: ArtifactStatus }>;
  artifact_claims: OverrideTable<PublicTables['artifact_claims'], { support: ClaimSupport }>;
  llm_runs: OverrideTable<PublicTables['llm_runs'], { status: LlmStatus }>;
  content_pieces: OverrideTable<
    PublicTables['content_pieces'],
    { format: ContentFormat; platform: ContentPlatform; status: ContentStatus }
  >;
  signals: OverrideTable<PublicTables['signals'], { status: SignalStatus }>;
  jobs: OverrideTable<PublicTables['jobs'], { status: JobStatus }>;
};

type AppTableName =
  | 'career_profiles'
  | 'context_facts'
  | 'context_documents'
  | 'direction_presets'
  | 'search_profiles'
  | 'search_profile_versions'
  | 'target_companies'
  | 'scrape_runs'
  | 'scrape_run_items'
  | 'opportunities'
  | 'applications'
  | 'jobs'
  | 'artifacts'
  | 'artifact_claims'
  | 'llm_runs'
  | 'usage_counters'
  | 'audit_log'
  | 'notifications'
  | 'signals'
  | 'content_pieces'
  | 'post_metrics';

type SyncTrigger = 'manual' | 'schedule' | 'retry';
type SyncStatus = 'queued' | 'running' | 'completed' | 'failed' | 'cancelled';

type OpportunityWithNotes = Omit<NarrowTables['opportunities'], 'Row' | 'Insert' | 'Update'> & {
  Row: NarrowTables['opportunities']['Row'] & { notes: string | null };
  Insert: NarrowTables['opportunities']['Insert'] & { notes?: string | null };
  Update: NarrowTables['opportunities']['Update'] & { notes?: string | null };
};

type ScrapeRunWithSync = Omit<NarrowTables['scrape_runs'], 'Row' | 'Insert' | 'Update'> & {
  Row: NarrowTables['scrape_runs']['Row'] & { sync_run_id: string | null };
  Insert: NarrowTables['scrape_runs']['Insert'] & { sync_run_id?: string | null };
  Update: NarrowTables['scrape_runs']['Update'] & { sync_run_id?: string | null };
};

type SyncScheduleTable = {
  Row: {
    org_id: string;
    enabled: boolean;
    cron: string;
    timezone: string;
    max_results: number;
    last_enqueued_at: string | null;
    created_at: string;
    updated_at: string;
  };
  Insert: {
    org_id: string;
    enabled?: boolean;
    cron?: string;
    timezone?: string;
    max_results?: number;
    last_enqueued_at?: string | null;
    created_at?: string;
    updated_at?: string;
  };
  Update: {
    org_id?: string;
    enabled?: boolean;
    cron?: string;
    timezone?: string;
    max_results?: number;
    last_enqueued_at?: string | null;
    created_at?: string;
    updated_at?: string;
  };
  Relationships: [];
  ComputedFields: never;
};

type SyncRunTable = {
  Row: {
    id: string;
    org_id: string;
    trigger: SyncTrigger;
    status: SyncStatus;
    error: string | null;
    started_by: string | null;
    started_at: string | null;
    finished_at: string | null;
    created_at: string;
    updated_at: string;
  };
  Insert: {
    id?: string;
    org_id: string;
    trigger?: SyncTrigger;
    status?: SyncStatus;
    error?: string | null;
    started_by?: string | null;
    started_at?: string | null;
    finished_at?: string | null;
    created_at?: string;
    updated_at?: string;
  };
  Update: {
    id?: string;
    org_id?: string;
    trigger?: SyncTrigger;
    status?: SyncStatus;
    error?: string | null;
    started_by?: string | null;
    started_at?: string | null;
    finished_at?: string | null;
    created_at?: string;
    updated_at?: string;
  };
  Relationships: [];
  ComputedFields: never;
};

type BaseAppTables = Pick<NarrowTables, AppTableName>;
type AppTables = Omit<BaseAppTables, 'scrape_runs' | 'opportunities'> & {
  scrape_runs: ScrapeRunWithSync;
  opportunities: OpportunityWithNotes;
  sync_schedule: SyncScheduleTable;
  sync_runs: SyncRunTable;
};
type IdentityTables = Omit<NarrowTables, AppTableName>;

export type Database = Omit<GeneratedDatabase, 'public'> & {
  public: Omit<PublicSchema, 'Tables'> & { Tables: IdentityTables };
  workos: {
    Tables: AppTables;
    Views: Record<string, never>;
    Functions: Record<string, never>;
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
};

type RowOf<K extends keyof NarrowTables> = NarrowTables[K]['Row'];

export type ProfileRow = RowOf<'profiles'>;
export type OrganizationRow = RowOf<'organizations'>;
export type OrgMemberRow = RowOf<'org_members'>;
export type TeamRow = RowOf<'teams'>;
export type TeamMemberRow = RowOf<'team_members'>;
export type InvitationRow = RowOf<'invitations'>;
export type CareerProfileRow = RowOf<'career_profiles'>;
export type ContextFactRow = RowOf<'context_facts'>;
export type ContextDocumentRow = RowOf<'context_documents'>;
export type DirectionPresetRow = RowOf<'direction_presets'>;
export type SearchProfileRow = RowOf<'search_profiles'>;
export type SearchProfileVersionRow = RowOf<'search_profile_versions'>;
export type TargetCompanyRow = RowOf<'target_companies'>;
export type ScrapeRunRow = RowOf<'scrape_runs'>;
export type ScrapeRunItemRow = RowOf<'scrape_run_items'>;
export type OpportunityRow = AppTables['opportunities']['Row'];
export type ApplicationRow = RowOf<'applications'>;
export type ArtifactRow = RowOf<'artifacts'>;
export type ArtifactClaimRow = RowOf<'artifact_claims'>;
export type LlmRunRow = RowOf<'llm_runs'>;
export type SignalRow = RowOf<'signals'>;
export type ContentPieceRow = RowOf<'content_pieces'>;
export type PostMetricRow = RowOf<'post_metrics'>;
export type JobRow = RowOf<'jobs'>;
export type UsageCounterRow = RowOf<'usage_counters'>;
export type AuditLogRow = RowOf<'audit_log'>;
export type NotificationRow = RowOf<'notifications'>;
export type SyncScheduleRow = SyncScheduleTable['Row'];
export type SyncRunRow = SyncRunTable['Row'];

// Keep the generated JSON type available without importing the generated file directly.
export type AppJson = GeneratedJson;
