import { useCallback, useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { CareerProfileRow } from '@workos/db';
import { getSupabase } from '@/lib/supabase/client';

export function careerProfileKey(orgId: string) {
  return `workos.careerProfile.${orgId}`;
}

const PROFILE_EVENT = 'workos:career-profile-changed';

function persistActiveProfile(orgId: string, profileId: string) {
  try {
    localStorage.setItem(careerProfileKey(orgId), profileId);
  } catch {
    // ignore storage failures
  }
  window.dispatchEvent(
    new CustomEvent(PROFILE_EVENT, { detail: { orgId, profileId } }),
  );
}

export function useCareerProfiles(orgId: string) {
  return useQuery({
    queryKey: ['career-profiles', orgId],
    queryFn: async (): Promise<CareerProfileRow[]> => {
      const { data, error } = await getSupabase()
        .schema('workos').from('career_profiles')
        .select('*')
        .eq('org_id', orgId)
        .order('created_at', { ascending: true });
      if (error) throw error;
      return data ?? [];
    },
  });
}

export function useActiveCareerProfile(orgId: string) {
  const query = useCareerProfiles(orgId);
  const [storedId, setStoredId] = useState<string | null>(() => {
    try {
      return localStorage.getItem(careerProfileKey(orgId));
    } catch {
      return null;
    }
  });

  const profiles = query.data ?? [];
  const active = profiles.find((profile) => profile.id === storedId) ?? profiles[0] ?? null;

  useEffect(() => {
    if (active && active.id !== storedId) {
      setStoredId(active.id);
      persistActiveProfile(orgId, active.id);
    }
  }, [active, storedId, orgId]);

  useEffect(() => {
    const onProfileChange = (event: Event) => {
      const detail = (event as CustomEvent<{ orgId: string; profileId: string }>).detail;
      if (detail?.orgId === orgId) setStoredId(detail.profileId);
    };
    const onStorage = (event: StorageEvent) => {
      if (event.key === careerProfileKey(orgId) && event.newValue) setStoredId(event.newValue);
    };
    window.addEventListener(PROFILE_EVENT, onProfileChange);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener(PROFILE_EVENT, onProfileChange);
      window.removeEventListener('storage', onStorage);
    };
  }, [orgId]);

  const setActive = useCallback(
    (profile: CareerProfileRow) => {
      setStoredId(profile.id);
      persistActiveProfile(orgId, profile.id);
    },
    [orgId],
  );

  return {
    profiles,
    profile: active,
    loading: query.isLoading,
    error: query.error,
    setActive,
    refetch: query.refetch,
  };
}
