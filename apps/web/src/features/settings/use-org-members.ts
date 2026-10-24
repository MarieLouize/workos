import { useQuery } from '@tanstack/react-query';
import { getSupabase } from '@/lib/supabase/client';

export interface OrgMemberWithProfile {
  user_id: string;
  role: 'owner' | 'admin' | 'member' | 'viewer';
  status: 'active' | 'suspended';
  joined_at: string;
  full_name: string | null;
  is_you: boolean;
}

export function useOrgMembers(orgId: string, currentUserId: string | undefined) {
  return useQuery({
    queryKey: ['org-members', orgId],
    queryFn: async (): Promise<OrgMemberWithProfile[]> => {
      const supabase = getSupabase();
      const { data: members, error } = await supabase
        .from('org_members')
        .select('user_id,role,status,joined_at')
        .eq('org_id', orgId)
        .order('joined_at', { ascending: true });
      if (error) throw error;

      const ids = (members ?? []).map((member) => member.user_id);
      if (ids.length === 0) return [];

      const { data: profiles, error: profileError } = await supabase
        .from('profiles')
        .select('id,full_name')
        .in('id', ids);
      if (profileError) throw profileError;

      const names = new Map((profiles ?? []).map((profile) => [profile.id, profile.full_name]));
      return (members ?? []).map((member) => ({
        ...member,
        full_name: names.get(member.user_id) ?? null,
        is_you: member.user_id === currentUserId,
      }));
    },
  });
}
