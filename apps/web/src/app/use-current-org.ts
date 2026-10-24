import { useParams } from 'react-router-dom';
import { useAuth, type OrgSummary } from './auth';

export function useCurrentOrg(): OrgSummary {
  const { orgSlug } = useParams();
  const { orgs } = useAuth();
  const org = orgs.find((candidate) => candidate.slug === orgSlug);
  if (!org) throw new Error(`No organization for slug "${orgSlug ?? ''}"`);
  return org;
}
