import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Trash2, Users } from 'lucide-react';
import type { OrgSummary } from '@/app/auth';
import type { TeamMemberRow, TeamRow } from '@workos/db';
import { useAuth } from '@/app/auth';
import { getSupabase } from '@/lib/supabase/client';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { FormField } from '@/components/ui/form-field';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { InlineAlert } from '@/components/ui/inline-alert';
import { Skeleton } from '@/components/ui/skeleton';
import { ConfirmDialog } from '@/components/ui/dialog';
import { useOrgMembers } from './use-org-members';

export function TeamsTab({ org }: { org: OrgSummary }) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const membersQuery = useOrgMembers(org.id, user?.id);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<TeamRow | null>(null);

  const canManage = org.role === 'owner' || org.role === 'admin';

  const teamsQuery = useQuery({
    queryKey: ['teams', org.id],
    queryFn: async () => {
      const { data, error: queryError } = await getSupabase()
        .from('teams')
        .select('*')
        .eq('org_id', org.id)
        .order('created_at', { ascending: true });
      if (queryError) throw queryError;
      return data ?? [];
    },
  });

  const teamMembersQuery = useQuery({
    queryKey: ['team-members', org.id],
    queryFn: async () => {
      const { data, error: queryError } = await getSupabase()
        .from('team_members')
        .select('*')
        .eq('org_id', org.id);
      if (queryError) throw queryError;
      return data ?? [];
    },
  });

  const invalidate = async () => {
    await queryClient.invalidateQueries({ queryKey: ['teams', org.id] });
    await queryClient.invalidateQueries({ queryKey: ['team-members', org.id] });
  };

  const createTeam = async () => {
    if (!name.trim()) return;
    setBusy(true);
    setError(null);
    try {
      const { error: insertError } = await getSupabase().from('teams').insert({
        org_id: org.id,
        name: name.trim(),
        description: description.trim() || null,
      });
      if (insertError) throw insertError;
      setName('');
      setDescription('');
      await invalidate();
    } catch (createError) {
      setError(createError instanceof Error ? createError.message : 'Could not create team');
    } finally {
      setBusy(false);
    }
  };

  const deleteMutation = useMutation({
    mutationFn: async (teamId: string) => {
      const { error: deleteError } = await getSupabase().from('teams').delete().eq('id', teamId).eq('org_id', org.id);
      if (deleteError) throw deleteError;
    },
    onSuccess: async () => {
      setDeleteTarget(null);
      setError(null);
      await invalidate();
    },
    onError: (mutationError) => {
      setDeleteTarget(null);
      setError(mutationError instanceof Error ? mutationError.message : 'Could not delete team');
    },
  });

  const addMember = async (teamId: string, userId: string) => {
    if (!userId) return;
    setError(null);
    try {
      const { error: insertError } = await getSupabase().from('team_members').insert({
        org_id: org.id,
        team_id: teamId,
        user_id: userId,
        role: 'member',
      });
      if (insertError) throw insertError;
      await invalidate();
    } catch (addError) {
      setError(addError instanceof Error ? addError.message : 'Could not add team member');
    }
  };

  const removeMember = async (membershipId: string) => {
    setError(null);
    const { error: deleteError } = await getSupabase()
      .from('team_members')
      .delete()
      .eq('id', membershipId)
      .eq('org_id', org.id);
    if (deleteError) setError(deleteError.message);
    else await invalidate();
  };

  const teams = teamsQuery.data ?? [];
  const allTeamMembers = teamMembersQuery.data ?? [];
  const members = membersQuery.data ?? [];
  const memberName = (userId: string) =>
    members.find((member) => member.user_id === userId)?.full_name ?? userId.slice(0, 8);

  return (
    <div className="space-y-4">
      <Card className="p-5">
        <div className="flex items-center gap-2">
          <Users className="h-4 w-4 text-accent" aria-hidden />
          <h2 className="text-sm font-semibold">Teams</h2>
          <Badge tone="neutral">{teams.length}</Badge>
        </div>
        <p className="mt-1 text-xs text-muted">
          Teams group people for organization and notification purposes. Tenant isolation remains at
          the organization level.
        </p>

        {canManage ? (
          <div className="mt-4 grid gap-2 sm:grid-cols-[1fr_1.2fr_auto]">
            <FormField label="Team name" htmlFor="team-name">
              <Input id="team-name" value={name} onChange={(event) => setName(event.target.value)} placeholder="Content ops" />
            </FormField>
            <FormField label="Description" htmlFor="team-description">
              <Input
                id="team-description"
                value={description}
                onChange={(event) => setDescription(event.target.value)}
                placeholder="Optional"
              />
            </FormField>
            <Button
              type="button"
              variant="secondary"
              className="self-end"
              onClick={() => void createTeam()}
              loading={busy}
              disabled={!name.trim()}
            >
              <Plus className="h-4 w-4" aria-hidden />
              Create
            </Button>
          </div>
        ) : null}

        {error ? (
          <InlineAlert tone="danger" title="Team action failed" className="mt-3">
            {error}
          </InlineAlert>
        ) : null}
      </Card>

      {teamsQuery.isLoading ? (
        <Skeleton className="h-40" />
      ) : teamsQuery.isError ? (
        <InlineAlert tone="danger" title="Could not load teams">
          {teamsQuery.error instanceof Error ? teamsQuery.error.message : 'Unknown error'}
        </InlineAlert>
      ) : teams.length === 0 ? (
        <p className="rounded-card border border-dashed border-border p-6 text-center text-sm text-muted">
          No teams yet. Teams are optional.
        </p>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          {teams.map((team) => {
            const memberships = allTeamMembers.filter((membership) => membership.team_id === team.id);
            const available = members.filter(
              (member) => !memberships.some((membership) => membership.user_id === member.user_id),
            );
            return (
              <Card key={team.id} className="p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className="truncate text-sm font-semibold">{team.name}</h3>
                    <p className="line-clamp-2 text-xs text-muted">{team.description ?? 'No description'}</p>
                  </div>
                  {canManage ? (
                    <Button
                      variant="ghost"
                      size="sm"
                      aria-label={`Delete ${team.name}`}
                      onClick={() => setDeleteTarget(team)}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  ) : null}
                </div>

                <div className="mt-3 space-y-1.5">
                  {memberships.length === 0 ? (
                    <p className="text-[11px] text-muted">No members.</p>
                  ) : (
                    memberships.map((membership: TeamMemberRow) => (
                      <div key={membership.id} className="flex items-center justify-between gap-2 rounded-card border border-border px-2 py-1 text-[11px]">
                        <span className="truncate">{memberName(membership.user_id)}</span>
                        <div className="flex items-center gap-1">
                          <Badge tone="neutral">{membership.role}</Badge>
                          {canManage ? (
                            <Button
                              variant="ghost"
                              size="sm"
                              aria-label="Remove from team"
                              onClick={() => void removeMember(membership.id)}
                            >
                              <Trash2 className="h-3 w-3" />
                            </Button>
                          ) : null}
                        </div>
                      </div>
                    ))
                  )}
                </div>

                {canManage ? (
                  <Select
                    className="mt-2 h-8 text-xs"
                    value=""
                    onChange={(event) => void addMember(team.id, event.target.value)}
                    aria-label={`Add member to ${team.name}`}
                  >
                    <option value="">Add member…</option>
                    {available.map((member) => (
                      <option key={member.user_id} value={member.user_id}>
                        {member.full_name ?? member.user_id.slice(0, 8)}
                      </option>
                    ))}
                  </Select>
                ) : null}
              </Card>
            );
          })}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
        title="Delete team"
        description={deleteTarget ? `Delete ${deleteTarget.name}? Members keep org access.` : undefined}
        confirmLabel="Delete"
        destructive
        loading={deleteMutation.isPending}
        onConfirm={() => {
          if (deleteTarget) deleteMutation.mutate(deleteTarget.id);
        }}
      />
    </div>
  );
}
