import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertTriangle, Download, HardDrive, Trash2 } from 'lucide-react';
import type { OrgSummary } from '@/app/auth';
import { useAuth } from '@/app/auth';
import { apiDownload, apiFetch } from '@/lib/api/client';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { FormField } from '@/components/ui/form-field';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { InlineAlert } from '@/components/ui/inline-alert';
import { Separator } from '@/components/ui/separator';

export function DataTab({ org }: { org: OrgSummary }) {
  const { refreshOrgs } = useAuth();
  const navigate = useNavigate();
  const [exporting, setExporting] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [confirmSlug, setConfirmSlug] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const canExport = org.role === 'owner' || org.role === 'admin';
  const canDelete = org.role === 'owner';

  const exportOrg = async () => {
    setExporting(true);
    setError(null);
    setSuccess(null);
    try {
      await apiDownload(
        `/v1/orgs/${org.id}/export`,
        org.id,
        `workos-${org.slug}-${new Date().toISOString().slice(0, 10)}.json`,
      );
      setSuccess('Export downloaded. Store it somewhere safe.');
    } catch (exportError) {
      setError(exportError instanceof Error ? exportError.message : 'Could not export organization');
    } finally {
      setExporting(false);
    }
  };

  const deleteOrg = async () => {
    setDeleting(true);
    setError(null);
    setSuccess(null);
    try {
      await apiFetch(
        `/v1/orgs/${org.id}`,
        { method: 'DELETE', body: JSON.stringify({ confirmSlug }) },
        org.id,
      );
      await refreshOrgs();
      navigate('/', { replace: true });
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : 'Could not delete organization');
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-4">
      <Card className="p-5">
        <div className="flex items-center gap-2">
          <Download className="h-4 w-4 text-accent" aria-hidden />
          <h2 className="text-sm font-semibold">Export organization</h2>
          <Badge tone="info">backup</Badge>
        </div>
        <p className="mt-1 text-xs text-muted">
          Downloads a JSON bundle of members, teams, context, search profiles, runs, opportunities,
          artifacts, claims, content, usage, and audit history. Up to 5,000 rows per table.
        </p>
        {error ? (
          <InlineAlert tone="danger" title="Data action failed" className="mt-3">
            {error}
          </InlineAlert>
        ) : null}
        {success ? (
          <InlineAlert tone="success" title="Export complete" className="mt-3">
            {success}
          </InlineAlert>
        ) : null}
        <Button
          variant="secondary"
          className="mt-3"
          onClick={() => void exportOrg()}
          loading={exporting}
          disabled={!canExport}
        >
          <Download className="h-4 w-4" aria-hidden />
          Export JSON
        </Button>
        {!canExport ? (
          <p className="mt-2 text-[11px] text-muted">Only owners and admins can export.</p>
        ) : null}
      </Card>

      <Card className="p-5">
        <div className="flex items-center gap-2">
          <HardDrive className="h-4 w-4 text-accent" aria-hidden />
          <h2 className="text-sm font-semibold">Backup and restore</h2>
        </div>
        <p className="mt-1 text-xs text-muted">
          Use the JSON export as a portable backup. Database point-in-time recovery is managed by the
          Supabase project; run a restore drill before relying on it. Exported PDFs remain in the
          private <code>artifacts</code> bucket and are not included in the JSON body.
        </p>
      </Card>

      <Card className="border-danger/30 p-5">
        <div className="flex items-center gap-2 text-danger">
          <Trash2 className="h-4 w-4" aria-hidden />
          <h2 className="text-sm font-semibold">Delete organization</h2>
        </div>
        <p className="mt-1 text-xs text-muted">
          Permanently deletes the organization, all memberships, data, opportunities, artifacts, and
          stored PDFs. Auth accounts remain. This cannot be undone.
        </p>

        <div className="mt-3 flex items-start gap-2 rounded-card border border-danger/30 bg-danger/5 p-3 text-[11px] text-danger">
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
          Export first. There is no in-app undo.
        </div>

        <Separator className="my-4" />

        {canDelete ? (
          <div className="space-y-3">
            <FormField
              label={`Type "${org.slug}" to confirm`}
              htmlFor="confirm-slug"
              hint="The API also verifies this value; it is not just a UI guard."
            >
              <Input
                id="confirm-slug"
                value={confirmSlug}
                onChange={(event) => setConfirmSlug(event.target.value)}
                placeholder={org.slug}
                autoComplete="off"
              />
            </FormField>
            <Button
              variant="danger"
              onClick={() => void deleteOrg()}
              loading={deleting}
              disabled={confirmSlug !== org.slug}
            >
              <Trash2 className="h-4 w-4" aria-hidden />
              Delete {org.name}
            </Button>
          </div>
        ) : (
          <p className="text-[11px] text-muted">Only an owner can delete the organization.</p>
        )}
      </Card>
    </div>
  );
}
