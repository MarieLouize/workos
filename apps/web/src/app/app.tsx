import { lazy, Suspense, useEffect } from 'react';
import { Navigate, Route, Routes, useNavigate, useParams } from 'react-router-dom';
import { useAuth } from './auth';
import { AppShell } from './app-shell';
import { RequireAuth } from './require-auth';
import { RootRedirect } from './root-redirect';
import { ErrorBoundary } from './error-boundary';
import { LoginPage } from '@/features/auth/login-page';
import { AuthCallbackPage } from '@/features/auth/auth-callback-page';
import { OnboardingPage } from '@/features/onboarding/onboarding-page';
import { TodayPage } from '@/features/today/today-page';
import { PageSkeleton } from '@/components/ui/skeleton';

const lazyPage = <T extends Record<string, unknown>>(
  loader: () => Promise<T>,
  name: keyof T,
) => lazy(() => loader().then((module) => ({ default: module[name] as React.ComponentType })));

const InvitePage = lazyPage(() => import('@/features/auth/invite-page'), 'InvitePage');
const HuntPage = lazyPage(() => import('@/features/hunt/hunt-page'), 'HuntPage');
const SearchStudioPage = lazyPage(
  () => import('@/features/hunt/search-studio-page'),
  'SearchStudioPage',
);
const PlaygroundPage = lazyPage(() => import('@/features/playground/playground-page'), 'PlaygroundPage');
const OpportunitiesPage = lazyPage(() => import('@/features/opportunities/opportunities-page'), 'OpportunitiesPage');
const OpportunityDetailPage = lazyPage(() => import('@/features/opportunities/opportunity-detail-page'), 'OpportunityDetailPage');
const StudioListPage = lazyPage(() => import('@/features/studio/studio-list-page'), 'StudioListPage');
const StudioNewPage = lazyPage(() => import('@/features/studio/studio-new-page'), 'StudioNewPage');
const StudioDetailPage = lazyPage(
  () => import('@/features/studio/studio-detail-page'),
  'StudioDetailPage',
);
const PublishPage = lazyPage(() => import('@/features/publish/publish-page'), 'PublishPage');
const InsightsPage = lazyPage(() => import('@/features/insights/insights-page'), 'InsightsPage');
const SettingsPage = lazyPage(() => import('@/features/settings/settings-page'), 'SettingsPage');
const ContextPage = lazyPage(() => import('@/features/context/context-page'), 'ContextPage');
const SyncPage = lazyPage(() => import('@/features/sync/sync-page'), 'SyncPage');

function Suspended({ children }: { children: React.ReactNode }) {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-6xl p-6">
          <PageSkeleton />
        </div>
      }
    >
      {children}
    </Suspense>
  );
}

function OrgShell() {
  const { orgSlug } = useParams();
  const { orgs, loading, orgsLoading, setActiveOrg } = useAuth();
  const navigate = useNavigate();
  const org = orgs.find((candidate) => candidate.slug === orgSlug);

  useEffect(() => {
    if (org) setActiveOrg(org);
  }, [org, setActiveOrg]);

  if (loading || orgsLoading) {
    return (
      <div className="mx-auto max-w-6xl p-6">
        <PageSkeleton />
      </div>
    );
  }

  if (!org) {
    if (orgs.length === 0) return <Navigate to="/onboarding" replace />;
    return <Navigate to={`/${orgs[0]!.slug}/today`} replace />;
  }

  return <AppShell org={org} />;
}

function NotFound() {
  const { orgs } = useAuth();
  const navigate = useNavigate();
  useEffect(() => {
    const timeout = setTimeout(() => {
      navigate(orgs[0] ? `/${orgs[0].slug}/today` : '/', { replace: true });
    }, 1200);
    return () => clearTimeout(timeout);
  }, [navigate, orgs]);
  return (
    <div className="p-8 text-center">
      <p className="text-sm text-muted">Page not found. Redirecting…</p>
    </div>
  );
}

export function App() {
  return (
    <ErrorBoundary>
      <Suspended>
        <Routes>
          <Route path="/" element={<RootRedirect />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/auth/callback" element={<AuthCallbackPage />} />
          <Route path="/invite/:token" element={<InvitePage />} />
          <Route
            path="/onboarding"
            element={
              <RequireAuth>
                <OnboardingPage />
              </RequireAuth>
            }
          />
          <Route
            path="/:orgSlug"
            element={
              <RequireAuth>
                <OrgShell />
              </RequireAuth>
            }
          >
            <Route index element={<Navigate to="today" replace />} />
            <Route path="today" element={<TodayPage />} />
            <Route path="hunt" element={<HuntPage />} />
            <Route path="hunt/profiles/:profileId" element={<SearchStudioPage />} />
            <Route path="playground" element={<PlaygroundPage />} />
            <Route path="opportunities" element={<OpportunitiesPage />} />
            <Route path="pipeline" element={<OpportunitiesPage />} />
            <Route path="opportunities/:opportunityId" element={<OpportunityDetailPage />} />
            <Route path="pipeline/:opportunityId" element={<OpportunityDetailPage />} />
            <Route path="studio" element={<StudioListPage />} />
            <Route path="studio/new" element={<StudioNewPage />} />
            <Route path="studio/:artifactId" element={<StudioDetailPage />} />
            <Route path="publish" element={<PublishPage />} />
            <Route path="insights" element={<InsightsPage />} />
            <Route path="settings" element={<SettingsPage />} />
            <Route path="context" element={<ContextPage />} />
            <Route path="sync" element={<SyncPage />} />
            <Route path="settings/context" element={<ContextPage />} />
            <Route path="*" element={<NotFound />} />
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspended>
    </ErrorBoundary>
  );
}
