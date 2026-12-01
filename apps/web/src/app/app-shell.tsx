import { useState, type ReactNode } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  BarChart3,
  Briefcase,
  FileText,
  LayoutDashboard,
  Layers,
  LogOut,
  Megaphone,
  Menu,
  Moon,
  Settings,
  Sun,
  UserRound,
  RefreshCw,
  X,
} from 'lucide-react';
import { cn } from '@/lib/cn';
import { useAuth, type OrgSummary } from './auth';
import { useActiveCareerProfile } from './career-profile';
import { getSupabase } from '@/lib/supabase/client';
import { Avatar } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { IconButton } from '@/components/ui/icon-button';

const NAV = [
  { to: 'today', label: 'Today', icon: LayoutDashboard },
  { to: 'context', label: 'Context', icon: UserRound },
  { to: 'opportunities', label: 'Opportunities', icon: Layers },
  { to: 'sync', label: 'Sync', icon: RefreshCw },
  { to: 'hunt', label: 'Hunt', icon: Briefcase },
  { to: 'studio', label: 'Studio', icon: FileText },
  { to: 'publish', label: 'Publish', icon: Megaphone },
  { to: 'insights', label: 'Insights', icon: BarChart3 },
  { to: 'settings', label: 'Settings', icon: Settings },
] as const;

function useTheme() {
  const [dark, setDark] = useState(() => {
    try {
      return localStorage.getItem('workos.theme') === 'dark';
    } catch {
      return false;
    }
  });

  const apply = (next: boolean) => {
    document.documentElement.classList.toggle('dark', next);
    try {
      localStorage.setItem('workos.theme', next ? 'dark' : 'light');
    } catch {
      // ignore
    }
  };

  if (typeof document !== 'undefined') {
    // Keep the DOM in sync on the first render after hydration.
    document.documentElement.classList.toggle('dark', dark);
  }

  return {
    dark,
    toggle: () => {
      const next = !dark;
      setDark(next);
      apply(next);
    },
  };
}

function NavItems({ org, onNavigate }: { org: OrgSummary; onNavigate?: () => void }) {
  return (
    <nav className="flex flex-col gap-1">
      {NAV.map((item) => {
        const Icon = item.icon;
        return (
          <NavLink
            key={item.to}
            to={`/${org.slug}/${item.to}`}
            onClick={onNavigate}
            className={({ isActive }) =>
              cn(
                'flex items-center gap-2.5 rounded-input px-3 py-2 text-sm transition-colors',
                isActive
                  ? 'bg-surface-2 font-medium text-fg'
                  : 'text-muted hover:bg-surface-2/60 hover:text-fg',
              )
            }
          >
            <Icon className="h-4 w-4" aria-hidden />
            {item.label}
          </NavLink>
        );
      })}
    </nav>
  );
}

function Brand() {
  return (
    <Link to="/" className="flex items-center gap-2 px-2">
      <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-accent text-xs font-bold text-[var(--accent-contrast)]">
        W
      </span>
      <span className="text-sm font-semibold tracking-tight">WorkOS</span>
      <Badge tone="info" className="ml-1">beta</Badge>
    </Link>
  );
}

export function AppShell({ org }: { org: OrgSummary }) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const { user, orgs, setActiveOrg } = useAuth();
  const { profiles, profile, setActive: setActiveProfile } = useActiveCareerProfile(org.id);
  const navigate = useNavigate();
  const theme = useTheme();

  const switchOrg = (orgId: string) => {
    const next = orgs.find((candidate) => candidate.id === orgId);
    if (!next) return;
    setActiveOrg(next);
    navigate(`/${next.slug}/today`);
  };

  const signOut = async () => {
    await getSupabase().auth.signOut();
    navigate('/login', { replace: true });
  };

  return (
    <div className="flex min-h-[100dvh] bg-bg text-fg">
      <aside className="hidden w-60 shrink-0 flex-col border-r border-border bg-surface/50 px-3 py-4 md:flex">
        <Brand />
        <div className="mt-5">
          <label className="px-2 text-[10px] font-semibold uppercase tracking-wider text-muted" htmlFor="org-switcher">
            Organization
          </label>
          <select
            id="org-switcher"
            value={org.id}
            onChange={(event) => switchOrg(event.target.value)}
            className="mt-1 h-9 w-full rounded-input border border-border bg-surface px-2 text-sm"
          >
            {orgs.map((candidate) => (
              <option key={candidate.id} value={candidate.id}>
                {candidate.name}
              </option>
            ))}
          </select>
        </div>
        <div className="mt-3">
          <label className="px-2 text-[10px] font-semibold uppercase tracking-wider text-muted" htmlFor="profile-switcher">
            Career profile
          </label>
          <select
            id="profile-switcher"
            value={profile?.id ?? ''}
            onChange={(event) => {
              const next = profiles.find((candidate) => candidate.id === event.target.value);
              if (next) setActiveProfile(next);
            }}
            className="mt-1 h-9 w-full rounded-input border border-border bg-surface px-2 text-sm"
          >
            {profiles.length === 0 ? <option value="">No profile</option> : null}
            {profiles.map((candidate) => (
              <option key={candidate.id} value={candidate.id}>
                {candidate.name} · {candidate.kind}
              </option>
            ))}
          </select>
        </div>
        <div className="mt-5 flex-1">
          <NavItems org={org} />
        </div>
        <div className="rounded-card border border-border bg-surface p-3 text-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="font-medium">Role</span>
            <Badge tone={org.role === 'owner' ? 'success' : 'neutral'}>{org.role}</Badge>
          </div>
          <p className="mt-1.5 text-muted">Data is isolated by organization with Postgres RLS.</p>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex h-14 items-center justify-between border-b border-border bg-bg/85 px-3 backdrop-blur sm:px-5">
          <div className="flex items-center gap-2">
            <button
              type="button"
              className="rounded-input p-2 text-muted hover:bg-surface-2 md:hidden"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="hidden items-center gap-2 sm:flex">
              <span className="text-sm font-medium">{org.name}</span>
              <span className="text-xs text-muted">/{org.slug}</span>
            </div>
            <span className="text-sm font-medium sm:hidden">WorkOS</span>
          </div>

          <div className="flex items-center gap-1">
            <IconButton label={theme.dark ? 'Switch to light theme' : 'Switch to dark theme'} onClick={theme.toggle} size="sm">
              {theme.dark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </IconButton>
            <div className="mx-1 hidden items-center gap-2 sm:flex">
              <Avatar name={user?.email ?? 'You'} />
              <span className="max-w-[160px] truncate text-xs text-muted">{user?.email}</span>
            </div>
            <IconButton label="Sign out" onClick={signOut} size="sm">
              <LogOut className="h-4 w-4" />
            </IconButton>
          </div>
        </header>

        <main className="mx-auto w-full max-w-6xl flex-1 px-3 py-5 sm:px-6 sm:py-7">
          <Outlet />
        </main>
      </div>

      {mobileOpen ? (
        <div className="fixed inset-0 z-40 md:hidden">
          <button
            type="button"
            className="absolute inset-0 bg-black/50"
            aria-label="Close navigation"
            onClick={() => setMobileOpen(false)}
          />
          <div className="safe-top absolute left-0 top-0 flex h-full w-72 flex-col border-r border-border bg-surface p-3">
            <div className="flex items-center justify-between">
              <Brand />
              <IconButton label="Close navigation" onClick={() => setMobileOpen(false)} size="sm">
                <X className="h-4 w-4" />
              </IconButton>
            </div>
            <select
              value={org.id}
              onChange={(event) => {
                switchOrg(event.target.value);
                setMobileOpen(false);
              }}
              className="mt-4 h-9 w-full rounded-input border border-border bg-surface-2 px-2 text-sm"
              aria-label="Organization"
            >
              {orgs.map((candidate) => (
                <option key={candidate.id} value={candidate.id}>
                  {candidate.name}
                </option>
              ))}
            </select>
            <select
              value={profile?.id ?? ''}
              onChange={(event) => {
                const next = profiles.find((candidate) => candidate.id === event.target.value);
                if (next) setActiveProfile(next);
                setMobileOpen(false);
              }}
              className="mt-2 h-9 w-full rounded-input border border-border bg-surface-2 px-2 text-sm"
              aria-label="Career profile"
            >
              {profiles.length === 0 ? <option value="">No profile</option> : null}
              {profiles.map((candidate) => (
                <option key={candidate.id} value={candidate.id}>
                  {candidate.name} · {candidate.kind}
                </option>
              ))}
            </select>
            <div className="mt-4">
              <NavItems org={org} onNavigate={() => setMobileOpen(false)} />
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

export function PageContainer({ children }: { children: ReactNode }) {
  return <div className="space-y-5">{children}</div>;
}
