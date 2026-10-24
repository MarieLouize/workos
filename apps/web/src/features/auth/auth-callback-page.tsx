import { useEffect } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '@/app/auth';
import { PageSkeleton } from '@/components/ui/skeleton';

export function AuthCallbackPage() {
  const { session, loading } = useAuth();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const next = params.get('next');
  const target = next && next.startsWith('/') && !next.startsWith('//') ? next : '/';

  useEffect(() => {
    if (!loading && session) navigate(target, { replace: true });
  }, [loading, session, navigate, target]);

  return (
    <div className="mx-auto max-w-6xl p-6">
      <PageSkeleton />
      {!loading && !session ? (
        <p className="mt-6 text-center text-sm text-muted">
          The link could not be verified. <Link className="underline" to="/login">Try signing in again</Link>.
        </p>
      ) : null}
    </div>
  );
}
