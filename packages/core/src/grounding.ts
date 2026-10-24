import { flattenArtifactBlocks, type ArtifactContent } from './artifact.js';

export interface GroundingFact {
  id: string;
  kind: string;
  key: string;
  value: unknown;
  verified: boolean;
  evidence?: string | null;
}

export type ClaimSupport = 'supported' | 'weak' | 'unsupported';

export interface ClaimAudit {
  sectionTitle: string;
  blockIndex: number;
  text: string;
  factIds: string[];
  support: ClaimSupport;
  note: string;
  matchedFactIds: string[];
}

export interface GroundingReport {
  claims: ClaimAudit[];
  total: number;
  supported: number;
  weak: number;
  unsupported: number;
  passRate: number;
  passes: boolean;
}

const STOPWORDS = new Set([
  'a', 'an', 'and', 'are', 'as', 'at', 'be', 'by', 'for', 'from', 'has', 'have',
  'in', 'is', 'it', 'its', 'of', 'on', 'or', 'that', 'the', 'their', 'this', 'to',
  'was', 'were', 'will', 'with', 'worked', 'using', 'role', 'team', 'teams', 'also',
]);

function factText(fact: GroundingFact): string {
  let value = '';
  if (typeof fact.value === 'string') value = fact.value;
  else if (fact.value == null) value = '';
  else value = JSON.stringify(fact.value);
  return `${fact.key} ${value} ${fact.evidence ?? ''}`.toLowerCase();
}

function normalizeNumbers(value: string): string {
  return value.replace(/(\d),(\d)/g, '$1$2');
}

function tokens(value: string): string[] {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9\s%]/g, ' ')
    .split(/\s+/)
    .filter((token) => token.length > 2 && !STOPWORDS.has(token));
}

function numbersIn(value: string): string[] {
  return normalizeNumbers(value).match(/\d+(?:\.\d+)?%?/g) ?? [];
}

/**
 * Deterministic grounding audit. A block may only be "supported" when it cites
 * at least one existing, verified context fact, contains no uncited numbers, and
 * shares enough vocabulary with its cited facts.
 */
export function auditArtifactContent(
  content: ArtifactContent,
  facts: GroundingFact[],
): GroundingReport {
  const byId = new Map(facts.map((fact) => [fact.id, fact]));
  const blocks = flattenArtifactBlocks(content);

  const claims: ClaimAudit[] = blocks.map((block) => {
    const cited = block.factIds.map((id) => byId.get(id)).filter((fact): fact is GroundingFact => Boolean(fact));
    const missingIds = block.factIds.filter((id) => !byId.has(id));

    if (cited.length === 0) {
      return {
        sectionTitle: block.sectionTitle,
        blockIndex: block.blockIndex,
        text: block.text,
        factIds: block.factIds,
        support: 'unsupported',
        note: missingIds.length > 0 ? 'Cited facts do not exist.' : 'No context facts cited.',
        matchedFactIds: [],
      };
    }

    const claimTokens = tokens(block.text);
    const factTokens = new Set(cited.flatMap((fact) => tokens(factText(fact))));
    const overlap = claimTokens.filter((token) => factTokens.has(token));
    const overlapRatio = claimTokens.length === 0 ? 0 : overlap.length / claimTokens.length;

    const claimNumbers = numbersIn(block.text);
    const citedNumbers = new Set(numbersIn(cited.map(factText).join(' ')));
    const uncitedNumbers = claimNumbers.filter((number) => !citedNumbers.has(number));

    const unverified = cited.filter((fact) => !fact.verified);
    const matchedFactIds = overlap.length > 0
      ? cited.filter((fact) => tokens(factText(fact)).some((token) => overlap.includes(token))).map((fact) => fact.id)
      : [];

    if (missingIds.length > 0) {
      return {
        sectionTitle: block.sectionTitle,
        blockIndex: block.blockIndex,
        text: block.text,
        factIds: block.factIds,
        support: 'unsupported',
        note: `Unknown fact ids: ${missingIds.join(', ')}`,
        matchedFactIds,
      };
    }

    if (uncitedNumbers.length > 0) {
      return {
        sectionTitle: block.sectionTitle,
        blockIndex: block.blockIndex,
        text: block.text,
        factIds: block.factIds,
        support: 'unsupported',
        note: `Uncited number(s): ${uncitedNumbers.join(', ')}`,
        matchedFactIds,
      };
    }

    if (overlapRatio === 0) {
      return {
        sectionTitle: block.sectionTitle,
        blockIndex: block.blockIndex,
        text: block.text,
        factIds: block.factIds,
        support: 'unsupported',
        note: 'Cited facts do not support this wording.',
        matchedFactIds,
      };
    }

    if (unverified.length > 0) {
      return {
        sectionTitle: block.sectionTitle,
        blockIndex: block.blockIndex,
        text: block.text,
        factIds: block.factIds,
        support: 'weak',
        note: 'Cites an unverified fact. Verify it before export.',
        matchedFactIds,
      };
    }

    if (overlapRatio < 0.2) {
      return {
        sectionTitle: block.sectionTitle,
        blockIndex: block.blockIndex,
        text: block.text,
        factIds: block.factIds,
        support: 'weak',
        note: 'Only a small part of the claim is supported by the cited facts.',
        matchedFactIds,
      };
    }

    return {
      sectionTitle: block.sectionTitle,
      blockIndex: block.blockIndex,
      text: block.text,
      factIds: block.factIds,
      support: 'supported',
      note: `${overlap.length} shared term(s) with ${cited.length} cited fact(s).`,
      matchedFactIds,
    };
  });

  const supported = claims.filter((claim) => claim.support === 'supported').length;
  const weak = claims.filter((claim) => claim.support === 'weak').length;
  const unsupported = claims.filter((claim) => claim.support === 'unsupported').length;
  const total = claims.length;

  return {
    claims,
    total,
    supported,
    weak,
    unsupported,
    passRate: total === 0 ? 0 : Number((supported / total).toFixed(3)),
    passes: total > 0 && unsupported === 0,
  };
}
