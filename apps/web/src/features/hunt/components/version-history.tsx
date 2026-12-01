import { useQuery } from '@tanstack/react-query';
import { History, RotateCcw } from 'lucide-react';
import { searchProfileConfigSchema } from '@workos/core';
import { getSupabase } from '@/lib/supabase/client';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';

export function VersionHistory({
  profileId,
  currentVersion,
  onLoad,
}: {
  profileId: string;
  currentVersion: number;
  onLoad: (version: number, config: unknown) => void;
}) {
  const versionsQuery = useQuery({
    queryKey: ['search-profile-versions', profileId],
    queryFn: async () => {
      const { data, error } = await getSupabase()
        .schema('workos').from('search_profile_versions')
        .select('version,created_at,config')
        .eq('search_profile_id', profileId)
        .order('version', { ascending: false })
        .limit(8);
      if (error) throw error;
      return data ?? [];
    },
  });

  return (
    <Card className="p-4">
      <div className="flex items-center gap-2">
        <History className="h-4 w-4 text-accent" aria-hidden />
        <h3 className="text-sm font-semibold">Version history</h3>
        <Badge tone="neutral">v{currentVersion}</Badge>
      </div>
      <p className="mt-1 text-xs text-muted">
        Every saved config creates a snapshot. Loading a version only fills the editor; save to apply.
      </p>

      {versionsQuery.isLoading ? (
        <div className="mt-3 space-y-1">
          <Skeleton className="h-8" />
          <Skeleton className="h-8" />
        </div>
      ) : versionsQuery.isError ? (
        <p className="mt-3 text-xs text-danger">
          {versionsQuery.error instanceof Error ? versionsQuery.error.message : 'Could not load versions'}
        </p>
      ) : (
        <ul className="mt-3 divide-y divide-border">
          {(versionsQuery.data ?? []).map((version) => {
            const parsed = searchProfileConfigSchema.safeParse(version.config);
            const isCurrent = version.version === currentVersion;
            return (
              <li key={version.version} className="flex items-center justify-between gap-2 py-2">
                <div className="min-w-0 text-xs">
                  <div className="flex items-center gap-2">
                    <span className="font-medium">v{version.version}</span>
                    {isCurrent ? <Badge tone="success">current</Badge> : null}
                    {!parsed.success ? <Badge tone="danger">invalid</Badge> : null}
                  </div>
                  <div className="text-[11px] text-muted">
                    {new Date(version.created_at).toLocaleString()}
                  </div>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={!parsed.success || isCurrent}
                  onClick={() => {
                    if (parsed.success) onLoad(version.version, parsed.data);
                  }}
                >
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden />
                  Load
                </Button>
              </li>
            );
          })}
          {versionsQuery.data?.length === 0 ? (
            <li className="py-2 text-xs text-muted">No versions yet.</li>
          ) : null}
        </ul>
      )}
    </Card>
  );
}
