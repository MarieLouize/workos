import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowUpRight,
  CheckCircle2,
  Download,
  FileDiff,
  Plus,
  RefreshCw,
  Save,
  ShieldCheck,
  Trash2,
  XCircle,
} from 'lucide-react';
import {
  artifactContentSchema,
  auditArtifactContent,
  flattenArtifactBlocks,
  type ArtifactContent,
  type GroundingFact,
} from '@workos/core';
import type {
  ArtifactClaimRow,
  ArtifactRow,
  ContextFactRow,
  Json,
  OpportunityRow,
} from '@workos/db';
import { useCurrentOrg } from '@/app/use-current-org';
import { getSupabase } from '@/lib/supabase/client';
import { apiFetch } from '@/lib/api/client';
import { PageContainer } from '@/app/app-shell';
import { PageHeader } from '@/components/ui/page-header';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { FormField } from '@/components/ui/form-field';
import { InlineAlert } from '@/components/ui/inline-alert';
import { Progress } from '@/components/ui/progress';
import { Skeleton } from '@/components/ui/skeleton';
import { Stat } from '@/components/ui/stat';

const KIND_LABEL: Record<string, string> = {
  resume: 'Resume',
  cover_letter: 'Cover letter',
  form_answer: 'Form answer',
  outreach: 'Outreach',
};

function statusTone(status: string): 'success' | 'warning' | 'danger' | 'info' | 'neutral' {
  if (status === 'approved' || status === 'exported') return 'success';
  if (status === 'needs_evidence') return 'danger';
  if (status === 'draft') return 'info';
  return 'neutral';
}

function valueText(value: Json): string {
  if (typeof value === 'string') return value;
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    const text = (value as Record<string, Json | undefined>).text;
    if (typeof text === 'string') return text;
  }
  return JSON.stringify(value);
}

function supportTone(support: string): 'success' | 'warning' | 'danger' {
  if (support === 'supported') return 'success';
  if (support === 'weak') return 'warning';
  return 'danger';
}

interface ArtifactDiff {
  hasBase: boolean;
  baseArtifactId: string | null;
  added: string[];
  removed: string[];
  addedCount: number;
  removedCount: number;
}

function ArtifactEditor({
  artifact,
  opportunity,
  facts,
  claims,
  orgSlug,
  orgId,
}: {
  artifact: ArtifactRow;
  opportunity: OpportunityRow | null;
  facts: ContextFactRow[];
  claims: ArtifactClaimRow[];
  orgSlug: string;
  orgId: string;
}) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const parsed = artifactContentSchema.safeParse(artifact.content);
  const [content, setContent] = useState<ArtifactContent | null>(() =>
    parsed.success ? structuredClone(parsed.data) : null,
  );
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [approving, setApproving] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [regenerating, setRegenerating] = useState(false);
  const [diffLoading, setDiffLoading] = useState(false);
  const [diff, setDiff] = useState<ArtifactDiff | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const groundingFacts: GroundingFact[] = useMemo(
    () =>
      facts.map((fact) => ({
        id: fact.id,
        kind: fact.kind,
        key: fact.key,
        value: fact.value,
        verified: fact.verified,
        evidence: fact.evidence,
      })),
    [facts],
  );
  const factMap = useMemo(() => new Map(facts.map((fact) => [fact.id, fact])), [facts]);

  const validation = content ? artifactContentSchema.safeParse(content) : null;
  const audit = useMemo(
    () => (content ? auditArtifactContent(content, groundingFacts) : null),
    [content, groundingFacts],
  );
  const flatBlocks = useMemo(() => (content ? flattenArtifactBlocks(content) : []), [content]);
  const auditByKey = useMemo(() => {
    const map = new Map<string, { support: string; note: string }>();
    if (!audit) return map;
    flatBlocks.forEach((block, index) => {
      const claim = audit.claims[index];
      if (claim) map.set(`${block.sectionIndex}:${block.blockIndex}`, claim);
    });
    return map;
  }, [audit, flatBlocks]);

  const update = (mutate: (next: ArtifactContent) => void) => {
    if (!content) return;
    const next = structuredClone(content);
    mutate(next);
    setContent(next);
    setDirty(true);
    setSuccess(null);
    setDiff(null);
  };

  const save = async () => {
    if (!validation?.success) return;
    setSaving(true);
    setError(null);
    setSuccess(null);
    try {
      await apiFetch(
        `/v1/orgs/${orgId}/artifacts/${artifact.id}`,
        { method: 'PATCH', body: JSON.stringify({ content: validation.data }) },
        orgId,
      );
      await queryClient.invalidateQueries({ queryKey: ['artifact', orgId, artifact.id] });
      await queryClient.invalidateQueries({ queryKey: ['artifact-claims', artifact.id] });
      await queryClient.invalidateQueries({ queryKey: ['artifact-claims', orgId] });
      await queryClient.invalidateQueries({ queryKey: ['artifacts', orgId] });
      setDirty(false);
      setSuccess('Saved and re-audited.');
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Could not save artifact');
    } finally {
      setSaving(false);
    }
  };

  const approve = async () => {
    setApproving(true);
    setError(null);
    try {
      await apiFetch(`/v1/orgs/${orgId}/artifacts/${artifact.id}/approve`, { method: 'POST' }, orgId);
      await queryClient.invalidateQueries({ queryKey: ['artifact', orgId, artifact.id] });
      await queryClient.invalidateQueries({ queryKey: ['artifacts', orgId] });
      setSuccess('Artifact approved.');
    } catch (approveError) {
      setError(approveError instanceof Error ? approveError.message : 'Could not approve');
    } finally {
      setApproving(false);
    }
  };

  const exportPdf = async () => {
    setExporting(true);
    setError(null);
    const pendingWindow = window.open('', '_blank');
    try {
      const result = await apiFetch<{ downloadUrl: string }>(
        `/v1/orgs/${orgId}/artifacts/${artifact.id}/export`,
        {},
        orgId,
      );
      if (pendingWindow) pendingWindow.location.href = result.downloadUrl;
      else window.open(result.downloadUrl, '_blank', 'noopener,noreferrer');
      await queryClient.invalidateQueries({ queryKey: ['artifact', orgId, artifact.id] });
      await queryClient.invalidateQueries({ queryKey: ['artifacts', orgId] });
    } catch (exportError) {
      pendingWindow?.close();
      setError(exportError instanceof Error ? exportError.message : 'Could not export');
    } finally {
      setExporting(false);
    }
  };

  const regenerate = async () => {
    setRegenerating(true);
    setError(null);
    try {
      const result = await apiFetch<{ artifact: ArtifactRow }>(
        `/v1/orgs/${orgId}/artifacts/${artifact.id}/regenerate`,
        { method: 'POST' },
        orgId,
      );
      navigate(`/${orgSlug}/studio/${result.artifact.id}`);
    } catch (regenerateError) {
      setError(regenerateError instanceof Error ? regenerateError.message : 'Could not regenerate');
    } finally {
      setRegenerating(false);
    }
  };

  const loadDiff = async () => {
    setDiffLoading(true);
    setError(null);
    try {
      const result = await apiFetch<ArtifactDiff>(
        `/v1/orgs/${orgId}/artifacts/${artifact.id}/diff`,
        {},
        orgId,
      );
      setDiff(result);
    } catch (diffError) {
      setError(diffError instanceof Error ? diffError.message : 'Could not load diff');
    } finally {
      setDiffLoading(false);
    }
  };

  if (!parsed.success || !content) {
    return (
      <PageContainer>
        <InlineAlert tone="danger" title="Stored artifact content is invalid">
          {!parsed.success ? parsed.error.issues.map((issue) => issue.message).join(' · ') : 'Could not read content.'}
        </InlineAlert>
        <Button asChild variant="secondary">
          <Link to={`/${orgSlug}/studio`}>Back to Studio</Link>
        </Button>
      </PageContainer>
    );
  }

  const canApprove =
    !dirty &&
    Boolean(audit) &&
    audit!.unsupported === 0 &&
    audit!.total > 0 &&
    artifact.status !== 'approved';
  const canExport =
    !dirty &&
    Boolean(audit) &&
    audit!.unsupported === 0 &&
    (artifact.status === 'approved' || artifact.status === 'exported');

  return (
    <PageContainer>
      <PageHeader
        title={content.title || artifact.title}
        description={opportunity ? `${opportunity.title} · ${opportunity.company}` : KIND_LABEL[artifact.kind] ?? artifact.kind}
        meta={
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone="info">{KIND_LABEL[artifact.kind] ?? artifact.kind}</Badge>
            <Badge tone={statusTone(artifact.status)}>{artifact.status.replace('_', ' ')}</Badge>
            {audit ? <Badge tone={audit.unsupported > 0 ? 'danger' : 'success'}>{Math.round(audit.passRate * 100)}% grounded</Badge> : null}
            {dirty ? <Badge tone="warning">unsaved</Badge> : null}
          </div>
        }
        actions={
          <>
            <Button asChild variant="ghost" size="sm">
              <Link to={`/${orgSlug}/studio`}>
                <ArrowLeft className="h-4 w-4" aria-hidden />
                Studio
              </Link>
            </Button>
            <Button variant="ghost" size="sm" onClick={() => void loadDiff()} loading={diffLoading}>
              <FileDiff className="h-4 w-4" aria-hidden />
              Diff
            </Button>
            <Button variant="secondary" size="sm" onClick={() => void regenerate()} loading={regenerating}>
              <RefreshCw className="h-4 w-4" aria-hidden />
              Regenerate
            </Button>
          </>
        }
      />

      {error ? (
        <InlineAlert tone="danger" title="Action failed">
          {error}
        </InlineAlert>
      ) : null}
      {success ? (
        <InlineAlert tone="success" title="Updated">
          {success}
        </InlineAlert>
      ) : null}
      {validation && !validation.success ? (
        <InlineAlert tone="danger" title="Fix content before saving">
          <ul className="list-disc pl-4">
            {validation.error.issues.slice(0, 5).map((issue) => (
              <li key={`${issue.path.join('.')}-${issue.message}`}>
                {issue.path.join('.')}: {issue.message}
              </li>
            ))}
          </ul>
        </InlineAlert>
      ) : null}

      {diff ? (
        <Card className="p-4">
          <div className="flex items-center gap-2">
            <FileDiff className="h-4 w-4 text-accent" aria-hidden />
            <h2 className="text-sm font-semibold">Diff vs base</h2>
            <Badge tone="neutral">{diff.hasBase ? 'base found' : 'no base'}</Badge>
          </div>
          {!diff.hasBase ? (
            <p className="mt-2 text-xs text-muted">This is the first artifact for this job/kind.</p>
          ) : (
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <div>
                <div className="text-[11px] font-medium uppercase tracking-wider text-success">Added {diff.addedCount}</div>
                <ul className="mt-1 space-y-1 text-[11px] text-muted">
                  {diff.added.slice(0, 8).map((line) => <li key={line}>+ {line}</li>)}
                  {diff.added.length === 0 ? <li>None</li> : null}
                </ul>
              </div>
              <div>
                <div className="text-[11px] font-medium uppercase tracking-wider text-danger">Removed {diff.removedCount}</div>
                <ul className="mt-1 space-y-1 text-[11px] text-muted">
                  {diff.removed.slice(0, 8).map((line) => <li key={line}>− {line}</li>)}
                  {diff.removed.length === 0 ? <li>None</li> : null}
                </ul>
              </div>
            </div>
          )}
        </Card>
      ) : null}

      <div className="grid gap-4 xl:grid-cols-[0.85fr_1.35fr_0.9fr]">
        <div className="space-y-3">
          <Card className="p-4">
            <h2 className="text-sm font-semibold">Job</h2>
            {opportunity ? (
              <>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  <Badge tone="neutral">{opportunity.company}</Badge>
                  {opportunity.direction ? <Badge tone="info">{opportunity.direction}</Badge> : null}
                  <Badge tone="neutral">fit {opportunity.fit_score ?? '—'}</Badge>
                </div>
                <p className="mt-2 text-xs text-muted">{opportunity.location ?? 'Location unknown'}</p>
                {opportunity.description ? (
                  <p className="mt-2 line-clamp-8 text-xs text-muted">{opportunity.description}</p>
                ) : null}
                {opportunity.url ? (
                  <Button asChild variant="ghost" size="sm" className="mt-2">
                    <a href={opportunity.url} target="_blank" rel="noreferrer">
                      <ArrowUpRight className="h-3.5 w-3.5" aria-hidden />
                      Open listing
                    </a>
                  </Button>
                ) : null}
              </>
            ) : (
              <p className="mt-2 text-xs text-muted">No linked opportunity.</p>
            )}
          </Card>

          <Card className="p-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold">Context facts</h2>
              <Badge tone="neutral">{facts.length}</Badge>
            </div>
            <div className="mt-2 max-h-80 space-y-1.5 overflow-y-auto pr-1">
              {facts.map((fact) => (
                <div key={fact.id} className="rounded-card border border-border px-2.5 py-1.5 text-[11px]">
                  <div className="flex items-center gap-1.5">
                    <Badge tone={fact.verified ? 'success' : 'warning'}>
                      {fact.verified ? 'verified' : 'unverified'}
                    </Badge>
                    <span className="font-medium">{fact.key}</span>
                  </div>
                  <p className="mt-0.5 line-clamp-2 text-muted">{valueText(fact.value)}</p>
                </div>
              ))}
              {facts.length === 0 ? <p className="text-xs text-muted">No facts available.</p> : null}
            </div>
            <Button asChild variant="ghost" size="sm" className="mt-2">
              <Link to={`/${orgSlug}/settings/context`}>Manage context</Link>
            </Button>
          </Card>
        </div>

        <Card className="p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold">Artifact</h2>
            <div className="flex items-center gap-1">
              <Button variant="secondary" size="sm" onClick={() => void save()} loading={saving} disabled={!dirty || !validation?.success}>
                <Save className="h-3.5 w-3.5" aria-hidden />
                Save
              </Button>
            </div>
          </div>

          {content.contact ? (
            <p className="mt-2 rounded-card border border-border bg-surface-2/40 p-2 text-[11px] text-muted">
              {[content.contact.name, content.contact.email, content.contact.phone, content.contact.location, ...(content.contact.links ?? [])]
                .filter(Boolean)
                .join(' · ')}
            </p>
          ) : null}
          {content.question ? (
            <p className="mt-2 rounded-card border border-border bg-surface-2/40 p-2 text-[11px] text-muted">
              Question: {content.question}
            </p>
          ) : null}

          <div className="mt-3 space-y-3">
            <FormField label="Title" htmlFor="artifact-title">
              <Input
                id="artifact-title"
                value={content.title}
                onChange={(event) => update((next) => { next.title = event.target.value; })}
              />
            </FormField>
            <FormField label="Summary / greeting" htmlFor="artifact-summary" hint="Not audited. Keep it structural, not a factual claim.">
              <Textarea
                id="artifact-summary"
                value={content.summary ?? ''}
                onChange={(event) => update((next) => { next.summary = event.target.value || undefined; })}
                rows={2}
              />
            </FormField>

            {content.sections.map((section, sectionIndex) => (
              <div key={sectionIndex} className="rounded-card border border-border p-3">
                <div className="flex items-center gap-2">
                  <Input
                    value={section.title}
                    onChange={(event) =>
                      update((next) => {
                        const target = next.sections[sectionIndex];
                        if (target) target.title = event.target.value;
                      })
                    }
                    aria-label={`Section ${sectionIndex + 1} title`}
                  />
                  <Button
                    variant="ghost"
                    size="sm"
                    aria-label={`Remove section ${section.title}`}
                    disabled={content.sections.length <= 1}
                    onClick={() =>
                      update((next) => {
                        next.sections.splice(sectionIndex, 1);
                      })
                    }
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>

                <div className="mt-2 space-y-2">
                  {section.blocks.map((block, blockIndex) => {
                    const auditItem = auditByKey.get(`${sectionIndex}:${blockIndex}`);
                    const support = auditItem?.support ?? 'unsupported';
                    return (
                      <div key={blockIndex} className="rounded-card border border-border p-2.5">
                        <div className="flex items-start gap-2">
                          <Textarea
                            value={block.text}
                            rows={2}
                            onChange={(event) =>
                              update((next) => {
                                const target = next.sections[sectionIndex]?.blocks[blockIndex];
                                if (target) target.text = event.target.value;
                              })
                            }
                            aria-label={`Section ${sectionIndex + 1} block ${blockIndex + 1}`}
                          />
                          <Button
                            variant="ghost"
                            size="sm"
                            aria-label="Remove block"
                            disabled={section.blocks.length <= 1}
                            onClick={() =>
                              update((next) => {
                                next.sections[sectionIndex]?.blocks.splice(blockIndex, 1);
                              })
                            }
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </div>

                        <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                          <Badge tone={supportTone(support)}>{support}</Badge>
                          {auditItem?.note ? (
                            <span className="text-[10px] text-muted">{auditItem.note}</span>
                          ) : null}
                        </div>

                        <div className="mt-1.5 flex flex-wrap gap-1">
                          {block.factIds.map((factId) => {
                            const fact = factMap.get(factId);
                            return (
                              <span key={factId} className="rounded-full border border-accent/30 bg-accent/10 px-2 py-0.5 text-[10px]">
                                {fact?.key ?? 'unknown fact'}
                              </span>
                            );
                          })}
                          {block.factIds.length === 0 ? (
                            <span className="text-[10px] text-danger">No citations</span>
                          ) : null}
                        </div>

                        <details className="mt-1.5 rounded-md border border-border p-2 text-[10px]">
                          <summary className="cursor-pointer text-muted">Edit citations</summary>
                          <div className="mt-1.5 max-h-40 space-y-1 overflow-y-auto">
                            {facts.map((fact) => {
                              const checked = block.factIds.includes(fact.id);
                              return (
                                <label key={fact.id} className="flex items-start gap-1.5">
                                  <input
                                    type="checkbox"
                                    className="mt-0.5 h-3 w-3"
                                    checked={checked}
                                    onChange={(event) =>
                                      update((next) => {
                                        const target = next.sections[sectionIndex]?.blocks[blockIndex];
                                        if (!target) return;
                                        if (event.target.checked) {
                                          target.factIds = [...new Set([...target.factIds, fact.id])];
                                        } else {
                                          target.factIds = target.factIds.filter((id) => id !== fact.id);
                                        }
                                      })
                                    }
                                  />
                                  <span>
                                    {fact.verified ? '✓' : '!'} {fact.key}
                                  </span>
                                </label>
                              );
                            })}
                          </div>
                        </details>
                      </div>
                    );
                  })}
                </div>

                <Button
                  variant="ghost"
                  size="sm"
                  className="mt-2"
                  onClick={() =>
                    update((next) => {
                      next.sections[sectionIndex]?.blocks.push({
                        text: 'New claim — edit or remove.',
                        factIds: [],
                      });
                    })
                  }
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden />
                  Add block
                </Button>
              </div>
            ))}

            <Button
              variant="secondary"
              size="sm"
              onClick={() =>
                update((next) => {
                  next.sections.push({
                    title: 'New section',
                    blocks: [{ text: 'New claim — edit or remove.', factIds: [] }],
                  });
                })
              }
            >
              <Plus className="h-3.5 w-3.5" aria-hidden />
              Add section
            </Button>
          </div>
        </Card>

        <div className="space-y-3">
          <Card className="p-4">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-accent" aria-hidden />
              <h2 className="text-sm font-semibold">Grounding audit</h2>
            </div>
            {audit ? (
              <>
                <div className="mt-3 grid grid-cols-3 gap-2">
                  <Stat label="Supported" value={audit.supported} tone="success" />
                  <Stat label="Weak" value={audit.weak} tone="warning" />
                  <Stat label="Unsupported" value={audit.unsupported} tone="danger" />
                </div>
                <div className="mt-3">
                  <div className="flex items-center justify-between text-[11px] text-muted">
                    <span>Pass rate</span>
                    <span>{Math.round(audit.passRate * 100)}%</span>
                  </div>
                  <Progress value={audit.passRate * 100} className="mt-1" label="Grounding pass rate" />
                </div>
                <div className="mt-3 max-h-64 space-y-1.5 overflow-y-auto pr-1">
                  {audit.claims.map((claim, index) => (
                    <div key={`${claim.sectionTitle}-${index}`} className="rounded-card border border-border p-2 text-[11px]">
                      <div className="flex items-center gap-1.5">
                        <Badge tone={supportTone(claim.support)}>{claim.support}</Badge>
                        <span className="text-muted">{claim.sectionTitle}</span>
                      </div>
                      <p className="mt-1 line-clamp-2 text-muted">{claim.text}</p>
                      <p className="mt-0.5 text-[10px]">{claim.note}</p>
                    </div>
                  ))}
                </div>
              </>
            ) : null}
          </Card>

          <Card className="space-y-2 p-4">
            <h2 className="text-sm font-semibold">Actions</h2>
            <Button
              variant="primary"
              className="w-full"
              onClick={() => void approve()}
              loading={approving}
              disabled={!canApprove}
            >
              <CheckCircle2 className="h-4 w-4" aria-hidden />
              Approve
            </Button>
            <Button
              variant="secondary"
              className="w-full"
              onClick={() => void exportPdf()}
              loading={exporting}
              disabled={!canExport}
            >
              <Download className="h-4 w-4" aria-hidden />
              Export PDF
            </Button>
            {dirty ? (
              <p className="text-[11px] text-warning">Save changes before approving or exporting.</p>
            ) : null}
            {audit && audit.unsupported > 0 ? (
              <p className="flex items-start gap-1.5 text-[11px] text-danger">
                <XCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
                Resolve unsupported claims first.
              </p>
            ) : null}
            {audit && audit.weak > 0 ? (
              <p className="flex items-start gap-1.5 text-[11px] text-warning">
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
                Weak claims cite unverified facts. Export is allowed, but verify them.
              </p>
            ) : null}
            <div className="border-t border-border pt-2 text-[10px] text-muted">
              <div>Model: {artifact.model ?? 'deterministic'}</div>
              <div>Prompt: {artifact.prompt_version ?? 'n/a'}</div>
              <div>{claims.length} stored claim(s)</div>
            </div>
          </Card>
        </div>
      </div>
    </PageContainer>
  );
}

export function StudioDetailPage() {
  const org = useCurrentOrg();
  const { artifactId } = useParams();

  const artifactQuery = useQuery({
    queryKey: ['artifact', org.id, artifactId],
    enabled: Boolean(artifactId),
    queryFn: async () => {
      const { data, error } = await getSupabase()
        .schema('workos').from('artifacts')
        .select('*')
        .eq('id', artifactId!)
        .eq('org_id', org.id)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
  });

  const artifact = artifactQuery.data;

  const claimsQuery = useQuery({
    queryKey: ['artifact-claims', artifact?.id],
    enabled: Boolean(artifact),
    queryFn: async () => {
      const { data, error } = await getSupabase()
        .schema('workos').from('artifact_claims')
        .select('*')
        .eq('artifact_id', artifact!.id);
      if (error) throw error;
      return data ?? [];
    },
  });

  const opportunityQuery = useQuery({
    queryKey: ['artifact-opportunity', artifact?.opportunity_id],
    enabled: Boolean(artifact?.opportunity_id),
    queryFn: async () => {
      const { data, error } = await getSupabase()
        .schema('workos').from('opportunities')
        .select('*')
        .eq('id', artifact!.opportunity_id!)
        .eq('org_id', org.id)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
  });

  const factsQuery = useQuery({
    queryKey: ['artifact-facts', org.id, artifact?.career_profile_id],
    enabled: Boolean(artifact),
    queryFn: async () => {
      const { data, error } = await getSupabase()
        .schema('workos').from('context_facts')
        .select('*')
        .eq('org_id', org.id)
        .eq('career_profile_id', artifact!.career_profile_id)
        .limit(300);
      if (error) throw error;
      return data ?? [];
    },
  });

  if (artifactQuery.isLoading) {
    return (
      <PageContainer>
        <Skeleton className="h-10 w-64" />
        <Skeleton className="h-96" />
      </PageContainer>
    );
  }

  if (artifactQuery.isError || !artifact) {
    return (
      <PageContainer>
        <InlineAlert tone="danger" title="Artifact not found">
          This artifact does not exist in your organization.
        </InlineAlert>
        <Button asChild variant="secondary">
          <Link to={`/${org.slug}/studio`}>Back to Studio</Link>
        </Button>
      </PageContainer>
    );
  }

  if (claimsQuery.isLoading || factsQuery.isLoading) {
    return (
      <PageContainer>
        <Skeleton className="h-96" />
      </PageContainer>
    );
  }

  return (
    <ArtifactEditor
      key={artifact.id}
      artifact={artifact}
      opportunity={opportunityQuery.data ?? null}
      facts={factsQuery.data ?? []}
      claims={claimsQuery.data ?? []}
      orgSlug={org.slug}
      orgId={org.id}
    />
  );
}
