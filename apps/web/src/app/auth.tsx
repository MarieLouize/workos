import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { Session, User } from '@supabase/supabase-js';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase/client';

export interface OrgSummary {
  id: string;
  name: string;
  slug: string;
  plan: 'free' | 'pro' | 'team';
  role: 'owner' | 'admin' | 'member' | 'viewer';
}

interface AuthContextValue {
  session: Session | null;
  user: User | null;
  loading: boolean;
  orgs: OrgSummary[];
  orgsLoading: boolean;
  activeOrg: OrgSummary | null;
  setActiveOrg: (org: OrgSummary) => void;
  refreshOrgs: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);
const ACTIVE_ORG_KEY = 'workos.activeOrg.v2';

async function loadOrgs(userId: string): Promise<OrgSummary[]> {
  if (!supabase) return [];

  const { data: memberships, error: membershipError } = await supabase
    .from('org_members')
    .select('org_id,role,status')
    .eq('user_id', userId)
    .eq('status', 'active');

  if (membershipError) throw membershipError;

  const ids = (memberships ?? []).map((membership) => membership.org_id);
  if (ids.length === 0) return [];

  const { data: organizations, error: orgError } = await supabase
    .from('organizations')
    .select('id,name,slug,plan')
    .in('id', ids);

  if (orgError) throw orgError;

  const byId = new Map((organizations ?? []).map((org) => [org.id, org]));

  const result: OrgSummary[] = [];
  for (const membership of memberships ?? []) {
    const org = byId.get(membership.org_id);
    if (!org) continue;
    result.push({
      id: org.id,
      name: org.name,
      slug: org.slug,
      plan: org.plan,
      role: membership.role,
    });
  }
  return result.sort((a, b) => {
    const aPersonal = a.slug.startsWith('personal-');
    const bPersonal = b.slug.startsWith('personal-');
    if (aPersonal !== bPersonal) return aPersonal ? -1 : 1;
    return a.name.localeCompare(b.name);
  });
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeOrgId, setActiveOrgId] = useState<string | null>(() => {
    try {
      return localStorage.getItem(ACTIVE_ORG_KEY);
    } catch {
      return null;
    }
  });
  const queryClient = useQueryClient();

  useEffect(() => {
    if (!supabase) {
      setLoading(false);
      return;
    }

    let mounted = true;
    supabase.auth.getSession().then(({ data }) => {
      if (!mounted) return;
      setSession(data.session);
      setLoading(false);
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
      setLoading(false);
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, []);

  const user = session?.user ?? null;

  const orgsQuery = useQuery({
    queryKey: ['my-orgs', user?.id ?? 'anonymous'],
    queryFn: () => loadOrgs(user!.id),
    enabled: Boolean(supabase && user),
    staleTime: 30_000,
  });

  const orgs = orgsQuery.data ?? [];

  const activeOrg = useMemo(() => {
    const stored = activeOrgId ? orgs.find((org) => org.id === activeOrgId) : undefined;
    return stored ?? orgs[0] ?? null;
  }, [orgs, activeOrgId]);

  useEffect(() => {
    if (activeOrg && activeOrg.id !== activeOrgId) {
      setActiveOrgId(activeOrg.id);
      try {
        localStorage.setItem(ACTIVE_ORG_KEY, activeOrg.id);
      } catch {
        // localStorage may be unavailable in private mode.
      }
    }
  }, [activeOrg, activeOrgId]);

  const setActiveOrg = useCallback((org: OrgSummary) => {
    setActiveOrgId(org.id);
    try {
      localStorage.setItem(ACTIVE_ORG_KEY, org.id);
    } catch {
      // ignore
    }
  }, []);

  const refreshOrgs = useCallback(async () => {
    await queryClient.invalidateQueries({ queryKey: ['my-orgs'] });
  }, [queryClient]);

  const value: AuthContextValue = {
    session,
    user,
    loading,
    orgs,
    orgsLoading: orgsQuery.isLoading,
    activeOrg,
    setActiveOrg,
    refreshOrgs,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const value = useContext(AuthContext);
  if (!value) throw new Error('useAuth must be used inside AuthProvider');
  return value;
}
