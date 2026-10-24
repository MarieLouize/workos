import { Navigate } from 'react-router-dom';
import { useAuth } from './auth';
import { PageSkeleton } from '@/components/ui/skeleton';

export function RootRedirect() {
  const { session, loading, orgs, orgsLoading } = useAuth();

  if (loading || (session && orgsLoading)) {
    return (
      <div className="mx-auto max-w-6xl p-6">
        <PageSkeleton />
      </div>
    );
  }

  if (!session) return <Navigate to="/login" replace />;
  if (orgs.length === 0) return <Navigate to="/onboarding" replace />;
  return <Navigate to={`/${orgs[0]!.slug}/today`} replace />;
}
