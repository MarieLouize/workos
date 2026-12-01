import { db } from '../env.js';

export interface ScoringProfile {
  skills: string[];
  targetTitles: string[];
}

function valueText(value: unknown): string | null {
  if (typeof value === 'string') return value;
  if (value && typeof value === 'object') {
    const record = value as Record<string, unknown>;
    if (typeof record.text === 'string') return record.text;
    if (typeof record.name === 'string') return record.name;
  }
  return null;
}

export async function loadScoringProfile(
  orgId: string,
  careerProfileId: string,
): Promise<ScoringProfile> {
  const { data, error } = await db()
    .schema('workos').from('context_facts')
    .select('kind,key,value')
    .eq('org_id', orgId)
    .eq('career_profile_id', careerProfileId);

  if (error) throw new Error(`Could not load context facts: ${error.message}`);

  const skills: string[] = [];
  const targetTitles: string[] = [];

  for (const fact of data ?? []) {
    if (fact.kind === 'skill') {
      skills.push(fact.key);
      const text = valueText(fact.value);
      if (text && text.length <= 80) skills.push(text);
    }
    if (fact.kind === 'preference') {
      const haystack = `${fact.key} ${valueText(fact.value) ?? ''}`;
      if (/title|role|target/i.test(haystack)) {
        const text = valueText(fact.value) ?? fact.key;
        targetTitles.push(text);
      }
    }
  }

  return {
    skills: [...new Set(skills.map((skill) => skill.trim()).filter(Boolean))].slice(0, 200),
    targetTitles: [...new Set(targetTitles.map((title) => title.trim()).filter(Boolean))].slice(0, 50),
  };
}
