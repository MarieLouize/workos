import { searchProfileConfigSchema, type SearchProfileConfig } from '@workos/core';
import { HttpError } from '../errors.js';
import { serviceClient } from '../supabase.js';

export interface StoredSearchProfile {
  id: string;
  org_id: string;
  career_profile_id: string;
  name: string;
  description: string | null;
  version: number;
  active: boolean;
  config: SearchProfileConfig;
}

export async function loadSearchProfile(orgId: string, searchProfileId: string): Promise<StoredSearchProfile> {
  const { data, error } = await serviceClient()
    .schema('workos').from('search_profiles')
    .select('id,org_id,career_profile_id,name,description,version,active,config')
    .eq('id', searchProfileId)
    .eq('org_id', orgId)
    .maybeSingle();

  if (error) throw new HttpError(500, 'profile_lookup_failed', error.message);
  if (!data) throw new HttpError(404, 'search_profile_not_found', 'Search profile not found');

  const parsed = searchProfileConfigSchema.safeParse(data.config);
  if (!parsed.success) {
    throw new HttpError(422, 'invalid_stored_config', 'Stored search profile config is invalid', parsed.error.issues);
  }

  return {
    id: data.id,
    org_id: data.org_id,
    career_profile_id: data.career_profile_id,
    name: data.name,
    description: data.description,
    version: data.version,
    active: data.active,
    config: parsed.data,
  };
}

export async function loadSearchProfileConfig(
  orgId: string,
  searchProfileId: string,
): Promise<SearchProfileConfig> {
  const profile = await loadSearchProfile(orgId, searchProfileId);
  return profile.config;
}
