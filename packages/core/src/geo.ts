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
  {
    region: 'emea',
    pattern:
      /\b(emea|europe|european union|eu|middle east|uk|united kingdom|ireland|germany|france|netherlands|spain|portugal|poland|sweden|switzerland|denmark|norway|finland|italy|austria|belgium|czech|romania|greece|uae|dubai|israel|saudi|qatar)\b/i,
  },
  {
    region: 'africa',
    pattern:
      /\b(africa|african|nigeria|kenya|south africa|ghana|egypt|morocco|tunisia|rwanda|uganda|tanzania|ethiopia|senegal)\b/i,
  },
  { region: 'americas', pattern: /\b(americas|north america|united states|usa|u\.s\.|canada|latam|latin america)\b/i },
  { region: 'apac', pattern: /\b(apac|asia|australia|new zealand|india|singapore|japan)\b/i },
];

const AMERICAS_LOCATION_PATTERN =
  /\b(us|u\.s\.|usa|united states|canada|americas|north america|latam|latin america)\b/i;

export const EMEA_FRIENDLY_REGIONS: GeoRegion[] = ['worldwide', 'emea', 'africa'];

const ONSITE_PATTERN = /\b(onsite|on-site|in[- ]office|hybrid|in person)\b/i;
const REMOTE_PATTERN = /\b(remote|work from home|wfh|distributed)\b/i;

export function classifyGeo(location: string, body = ''): GeoResult {
  const locationText = location || '';
  const text = `${locationText} ${body || ''}`.trim();
  const regions = new Set(
    REGION_PATTERNS.filter((entry) => entry.pattern.test(text)).map((entry) => entry.region),
  );

  if (locationText && AMERICAS_LOCATION_PATTERN.test(locationText)) {
    regions.add('americas');
  }

  const onsite = ONSITE_PATTERN.test(text) && !/\bremote[- ]friendly\b/i.test(text);
  const remote = REMOTE_PATTERN.test(text) || regions.size > 0 || onsite === false;
  const restricted =
    /\b(us only|u\.s\. only|usa only|us-based|u\.s\. based|must (?:be )?(?:located|reside|live) in the (?:us|united states|usa)|authorized to work in the (?:us|united states)|citizens? only|no visa sponsorship|canada only|uk only|eu only)\b/i.test(
      text,
    ) && !regions.has('worldwide');

  return {
    remote,
    onsite,
    regions: regions.size > 0 ? [...regions] : ['worldwide'],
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

export function isEmeaFriendly(geo: GeoResult): boolean {
  if (geo.restricted) return false;
  return geo.regions.some((region) => EMEA_FRIENDLY_REGIONS.includes(region));
}
