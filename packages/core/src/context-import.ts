export type ExtractedFactKind =
  | 'skill'
  | 'experience'
  | 'project'
  | 'education'
  | 'preference';

export interface ExtractedFact {
  kind: ExtractedFactKind;
  key: string;
  value: string;
  evidence: string;
  section: string;
  verified: false;
}

const HEADINGS: Array<{ pattern: RegExp; kind: ExtractedFactKind; label: string }> = [
  { pattern: /^(work\s+)?experience|employment( history)?|professional experience/i, kind: 'experience', label: 'Experience' },
  { pattern: /^(technical\s+)?skills|core competencies|toolkit|technologies/i, kind: 'skill', label: 'Skills' },
  { pattern: /^projects?|selected projects/i, kind: 'project', label: 'Projects' },
  { pattern: /^education|academic/i, kind: 'education', label: 'Education' },
  { pattern: /^certifications?|licenses?/i, kind: 'skill', label: 'Certifications' },
  { pattern: /^(professional\s+)?summary|profile|about me|objective/i, kind: 'preference', label: 'Summary' },
];

function cleanLine(line: string): string {
  return line
    .replace(/^[\s>*-]+/, '')
    .replace(/^\d+[.)]\s+/, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function makeKey(value: string): string {
  const words = value.split(/\s+/).slice(0, 9).join(' ');
  return (words.length > 80 ? `${words.slice(0, 77)}…` : words).replace(/[.;,]$/, '');
}

function isContactLine(value: string): boolean {
  return /@|https?:\/\/|linkedin\.com|github\.com|\+?\d[\d\s-]{7,}/i.test(value) && value.length < 120;
}

function splitSkills(value: string): string[] {
  return value
    .split(/\s*[,;|•]\s*/)
    .map((item) => item.trim())
    .filter((item) => item.length >= 2 && item.length <= 80);
}

/**
 * Deterministic resume/LinkedIn/bio importer. Everything it produces starts as
 * unverified; the user must review and verify facts before artifacts can cite them.
 */
export function parseContextText(text: string, source = 'resume'): ExtractedFact[] {
  const facts: ExtractedFact[] = [];
  const seen = new Set<string>();
  let current: { kind: ExtractedFactKind; label: string } = { kind: 'experience', label: 'Experience' };

  const push = (kind: ExtractedFactKind, value: string, section: string) => {
    const cleaned = value.replace(/\s+/g, ' ').trim();
    const minimum = kind === 'skill' ? 2 : 8;
    if (cleaned.length < minimum || cleaned.length > 1200) return;
    const dedupe = `${kind}:${cleaned.toLowerCase()}`;
    if (seen.has(dedupe)) return;
    seen.add(dedupe);
    facts.push({
      kind,
      key: makeKey(cleaned),
      value: cleaned,
      evidence: `Imported from ${source}`,
      section,
      verified: false,
    });
  };

  for (const rawLine of text.split(/\r?\n/)) {
    const line = cleanLine(rawLine);
    if (!line) continue;

    const inlineSkills = line.match(/^(?:technical\s+)?skills?\s*[:\-]\s*(.+)$/i);
    if (inlineSkills?.[1]) {
      for (const skill of splitSkills(inlineSkills[1])) push('skill', skill, 'Skills');
      continue;
    }

    const heading = HEADINGS.find(
      (entry) => line.length <= 60 && entry.pattern.test(line.replace(/[:\-–—]+$/, '').trim()),
    );
    if (heading) {
      current = { kind: heading.kind, label: heading.label };
      continue;
    }

    if (isContactLine(line)) continue;

    if (current.kind === 'skill') {
      const items = splitSkills(line);
      if (items.length > 1) {
        for (const item of items) push('skill', item, current.label);
      } else {
        push('skill', line, current.label);
      }
      continue;
    }

    push(current.kind, line, current.label);
  }

  return facts.slice(0, 120);
}
