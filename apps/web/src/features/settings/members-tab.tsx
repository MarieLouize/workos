import { useState, type FormEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Check, Copy, Mail, Trash2, UserPlus, Users } from 'lucide-react';
import type { OrgSummary } from '@/app/auth';
import { useAuth } from '@/app/auth';
import { apiFetch } from '@/lib/api/client';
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

interface InviteResponse {
  id: string;
  inviteUrl: string;
  expiresAt: string;
}

export function MembersTab({ org }: { org: OrgSummary }) {
  const { user, refreshOrgs } = useAuth();
  const queryClient = useQueryClient();
  const membersQuery = useOrgMembers(org.id, user?.id);
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<'admin' | 'member' | 'viewer'>('member');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [invite, setInvite] = useState<InviteResponse | null>(null);
  const [copied, setCopied] = useState(false);
  const [removeTarget, setRemoveTarget] = useState<{ userId: string; name: string } | null>(null);

  const canManage = org.role === 'owner' || org.role === 'admin';
  const isOwner = org.role === 'owner';

  const invalidate = async () => {
    await queryClient.invalidateQueries({ queryKey: ['org-members', org.id] });
    await refreshOrgs();
  };

  const roleMutation = useMutation({
    mutationFn: async (input: { userId: string; role: string }) =>
      apiFetch(
        `/v1/orgs/${org.id}/members/${input.userId}`,
        { method: 'PATCH', body: JSON.stringify({ role: input.role }) },
        org.id,
      ),
    onSuccess: async () => {
      setError(null);
      await invalidate();
    },
    onError: (mutationError) =>
      setError(mutationError instanceof Error ? mutationError.message : 'Could not change role'),
  });

  const removeMutation = useMutation({
    mutationFn: async (userId: string) =>
      apiFetch(`/v1/orgs/${org.id}/members/${userId}`, { method: 'DELETE' }, org.id),
    onSuccess: async () => {
      setError(null);
      setRemoveTarget(null);
      await invalidate();
    },
    onError: (mutationError) => {
      setRemoveTarget(null);
      setError(mutationError instanceof Error ? mutationError.message : 'Could not remove member');
    },
  });

  const sendInvite = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    setInvite(null);
    try {
      const response = await apiFetch<InviteResponse>(
        `/v1/orgs/${org.id}/invitations`,
        { method: 'POST', body: JSON.stringify({ email, role }) },
        org.id,
      );
      setInvite(response);
      setEmail('');
      await invalidate();
    } catch (inviteError) {
      setError(inviteError instanceof Error ? inviteError.message : 'Could not create invitation');
    } finally {
      setBusy(false);
    }
  };

  const copyInvite = async () => {
    if (!invite) return;
    await navigator.clipboard.writeText(invite.inviteUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <div className="space-y-4">
      <Card className="p-5">
        <div className="flex items-center gap-2">
          <Users className="h-4 w-4 text-accent" aria-hidden />
          <h2 className="text-sm font-semibold">Members</h2>
          <Badge tone="neutral">{membersQuery.data?.length ?? 0}</Badge>
        </div>

        {membersQuery.isLoading ? (
          <div className="mt-4 space-y-2">
            <Skeleton className="h-14" />
            <Skeleton className="h-14" />
          </div>
        ) : membersQuery.isError ? (
          <InlineAlert tone="danger" title="Could not load members" className="mt-4">
            {membersQuery.error instanceof Error ? membersQuery.error.message : 'Unknown error'}
          </InlineAlert>
        ) : (
          <ul className="mt-4 divide-y divide-border">
            {(membersQuery.data ?? []).map((member) => {
              const targetIsOwner = member.role === 'owner';
              const locked = !canManage || (org.role === 'admin' && targetIsOwner);
              return (
                <li key={member.user_id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="truncate text-sm font-medium">
                        {member.full_name ?? 'Unnamed user'}
                      </span>
                      {member.is_you ? <Badge tone="info">you</Badge> : null}
                    </div>
                    <div className="text-[11px] text-muted">
                      Joined {new Date(member.joined_at).toLocaleDateString()}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge tone={member.status === 'active' ? 'success' : 'warning'}>{member.status}</Badge>
                    {locked ? (
                      <Badge tone={targetIsOwner ? 'success' : 'neutral'}>{member.role}</Badge>
                    ) : (
                      <Select
                        value={member.role}
                        className="h-8 w-28 text-xs"
                        aria-label={`Role for ${member.full_name ?? member.user_id}`}
                        onChange={(event) =>
                          roleMutation.mutate({ userId: member.user_id, role: event.target.value })
                        }
                        disabled={roleMutation.isPending}
                      >
                        {isOwner ? <option value="owner">Owner</option> : null}
                        <option value="admin">Admin</option>
                        <option value="member">Member</option>
                        <option value="viewer">Viewer</option>
                      </Select>
                    )}
                    {canManage && !(targetIsOwner && !isOwner) ? (
                      <Button
                        variant="ghost"
                        size="sm"
                        aria-label={`Remove ${member.full_name ?? member.user_id}`}
                        disabled={member.is_you && targetIsOwner}
                        onClick={() =>
                          setRemoveTarget({
                            userId: member.user_id,
                            name: member.full_name ?? member.user_id,
                          })
                        }
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    ) : null}
                  </div>
                </li>
              );
            })}
          </ul>
        )}

        <div className="mt-4 border-t border-border pt-4">
          <div className="flex items-center gap-2">
            <UserPlus className="h-4 w-4 text-accent" aria-hidden />
            <h3 className="text-sm font-semibold">Invite a teammate</h3>
          </div>

          {!canManage ? (
            <InlineAlert tone="info" title="Admins only" className="mt-3">
              Your role is {org.role}. Ask an owner or admin to invite people.
            </InlineAlert>
          ) : (
            <form className="mt-3 space-y-3" onSubmit={sendInvite}>
              <div className="grid gap-3 sm:grid-cols-[1fr_140px]">
                <FormField label="Email" htmlFor="invite-email" required>
                  <Input
                    id="invite-email"
                    type="email"
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    placeholder="teammate@example.com"
                    required
                  />
                </FormField>
                <FormField label="Role" htmlFor="invite-role" required>
                  <Select id="invite-role" value={role} onChange={(event) => setRole(event.target.value as typeof role)}>
                    <option value="member">Member</option>
                    <option value="admin">Admin</option>
                    <option value="viewer">Viewer</option>
                  </Select>
                </FormField>
              </div>
              <Button type="submit" variant="secondary" loading={busy} disabled={!email}>
                <Mail className="h-4 w-4" aria-hidden />
                Create invite link
              </Button>
            </form>
          )}
        </div>
      </Card>

      {error ? (
        <InlineAlert tone="danger" title="Member action failed">
          {error}
        </InlineAlert>
      ) : null}

      {invite ? (
        <InlineAlert tone="success" title="Invite created">
          <p className="mb-2">
            Share this link. It expires {new Date(invite.expiresAt).toLocaleString()}. The invited
            person must sign in with this email.
          </p>
          <div className="flex items-center gap-2">
            <code className="min-w-0 flex-1 truncate rounded-md bg-surface-2 px-2 py-1 text-[11px]">
              {invite.inviteUrl}
            </code>
            <Button type="button" variant="secondary" size="sm" onClick={() => void copyInvite()}>
              {copied ? <Check className="h-3.5 w-3.5" aria-hidden /> : <Copy className="h-3.5 w-3.5" aria-hidden />}
              {copied ? 'Copied' : 'Copy'}
            </Button>
          </div>
        </InlineAlert>
      ) : null}

      <ConfirmDialog
        open={Boolean(removeTarget)}
        onOpenChange={(open) => {
          if (!open) setRemoveTarget(null);
        }}
        title="Remove member"
        description={
          removeTarget
            ? `Remove ${removeTarget.name} from ${org.name}? They lose access immediately.`
            : undefined
        }
        confirmLabel="Remove"
        destructive
        loading={removeMutation.isPending}
        onConfirm={() => {
          if (removeTarget) removeMutation.mutate(removeTarget.userId);
        }}
      />
    </div>
  );
}
