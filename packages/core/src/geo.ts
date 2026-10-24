import type { GeoRegion } from './search-profile.js';

export interface GeoResult {
  remote: boolean;
  onsite: boolean;
  regions: GeoRegion[];
  restricted: boolean;
  raw: string;
}

const REGION_PATTERNS: Array<{ region: GeoRegion; pattern: RegExp }> = [
  { region: 'worldwide', pattern: /\b(worldwide|anywhere|global|remote[- ]first)\b/i },
  { region: 'emea', pattern: /\b(emea|europe|european union|eu|middle east)\b/i },
  { region: 'africa', pattern: /\b(africa|african|nigeria|kenya|south africa|ghana)\b/i },
  { region: 'americas', pattern: /\b(americas|north america|united states|usa|u\.s\.|canada|latam|latin america)\b/i },
  { region: 'apac', pattern: /\b(apac|asia|australia|new zealand|india|singapore|japan)\b/i },
];

const ONSITE_PATTERN = /\b(onsite|on-site|in[- ]office|hybrid|in person)\b/i;
const REMOTE_PATTERN = /\b(remote|work from home|wfh|distributed)\b/i;

export function classifyGeo(location: string, body = ''): GeoResult {
  const text = `${location || ''} ${body || ''}`.trim();
  const regions = REGION_PATTERNS.filter((entry) => entry.pattern.test(text)).map(
    (entry) => entry.region,
  );

  const onsite = ONSITE_PATTERN.test(text) && !/\bremote[- ]friendly\b/i.test(text);
  const remote = REMOTE_PATTERN.test(text) || regions.length > 0 || onsite === false;
  const restricted =
    /\b(us only|u\.s\. only|must reside|authorized to work in the (us|united states)|citizens? only|no visa sponsorship)\b/i.test(
      text,
    ) && !regions.includes('worldwide');

  return {
    remote,
    onsite,
    regions: regions.length > 0 ? regions : ['worldwide'],
    restricted,
    raw: text,
  };
}

export function matchesRegions(geo: GeoResult, allowed: GeoRegion[]): boolean {
  if (geo.restricted) return false;
  if (allowed.includes('worldwide')) return true;
  if (geo.regions.includes('worldwide')) return true;
  return geo.regions.some((region) => allowed.includes(region));
}
