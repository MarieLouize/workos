import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { CheckCircle2, Mail, ShieldAlert } from 'lucide-react';
import { useAuth } from '@/app/auth';
import { getSupabase } from '@/lib/supabase/client';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { InlineAlert } from '@/components/ui/inline-alert';
import { PageSkeleton } from '@/components/ui/skeleton';

interface InvitePreview {
  org_id: string;
  org_name: string;
  email: string;
  role: string;
  expires_at: string;
}

export function InvitePage() {
  const { token } = useParams();
  const { session, loading, refreshOrgs } = useAuth();
  const navigate = useNavigate();
  const [accepting, setAccepting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const previewQuery = useQuery({
    queryKey: ['invite-preview', token],
    enabled: Boolean(token),
    queryFn: async () => {
      const { data, error: rpcError } = await getSupabase().rpc('preview_invitation', {
        p_token: token!,
      });
      if (rpcError) throw rpcError;
      return (Array.isArray(data) ? data[0] : data) as InvitePreview | undefined;
    },
    retry: false,
  });

  const accept = async () => {
    if (!token) return;
    setAccepting(true);
    setError(null);
    const { error: rpcError } = await getSupabase().rpc('accept_invitation', { p_token: token });
    setAccepting(false);
    if (rpcError) {
      setError(rpcError.message);
      return;
    }
    refreshOrgs();
    navigate('/', { replace: true });
  };

  if (loading || previewQuery.isLoading) {
    return (
      <div className="mx-auto max-w-xl p-6">
        <PageSkeleton />
      </div>
    );
  }

  const invite = previewQuery.data;

  return (
    <div className="flex min-h-[100dvh] items-center justify-center bg-bg p-5">
      <Card className="w-full max-w-md p-6">
        <div className="flex items-center gap-2">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-accent text-sm font-bold text-[var(--accent-contrast)]">
            W
          </span>
          <span className="text-sm font-semibold">WorkOS</span>
        </div>

        {previewQuery.isError || !invite ? (
          <>
            <div className="mt-5 flex items-center gap-2 text-danger">
              <ShieldAlert className="h-5 w-5" aria-hidden />
              <h1 className="text-lg font-semibold">Invitation unavailable</h1>
            </div>
            <p className="mt-2 text-sm text-muted">
              This invitation is invalid, expired, or has already been accepted.
            </p>
            <Button asChild variant="secondary" className="mt-5 w-full">
              <Link to="/">Go to WorkOS</Link>
            </Button>
          </>
        ) : (
          <>
            <div className="mt-5 flex items-center gap-2 text-accent">
              <Mail className="h-5 w-5" aria-hidden />
              <h1 className="text-lg font-semibold">You are invited</h1>
            </div>
            <p className="mt-2 text-sm text-muted">
              Join <span className="font-medium text-fg">{invite.org_name}</span> as a{' '}
              <span className="font-medium text-fg">{invite.role}</span>.
            </p>
            <p className="mt-1 text-xs text-muted">Invitation for {invite.email}</p>

            {error ? (
              <InlineAlert tone="danger" title="Could not accept" className="mt-4">
                {error}
              </InlineAlert>
            ) : null}

            {!session ? (
              <>
                <InlineAlert tone="info" title="Sign in first" className="mt-4">
                  Use the invited email address so the invitation can be matched.
                </InlineAlert>
                <Button asChild variant="primary" className="mt-4 w-full">
                  <Link to={`/login?next=${encodeURIComponent(`/invite/${token}`)}`}>Sign in to accept</Link>
                </Button>
              </>
            ) : (
              <Button
                variant="primary"
                className="mt-4 w-full"
                loading={accepting}
                onClick={() => void accept()}
              >
                <CheckCircle2 className="h-4 w-4" aria-hidden />
                Accept invitation
              </Button>
            )}
          </>
        )}
      </Card>
    </div>
  );
}
