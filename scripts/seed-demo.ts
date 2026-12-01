/**
 * Create a disposable demo organization with clearly labeled sample data.
 *
 *   SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... npm run db:demo
 *
 * Idempotent for the demo slug: exits if the org already exists. The demo user
 * can sign in with the printed credentials (email confirmation is pre-set).
 */
import './websocket.js';
import 'dotenv/config';
import { createHash } from 'node:crypto';
import {
  artifactContentSchema,
  auditArtifactContent,
  currentPeriodStart,
  defaultSearchProfileConfig,
  renderArtifactMarkdown,
} from '@workos/core';
import { createServiceClient, type Json } from '@workos/db';

const url = process.env.SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!url || !serviceKey) {
  console.error('Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY');
  process.exit(2);
}

const db = createServiceClient(url, serviceKey);
const email = process.env.DEMO_EMAIL ?? 'demo@workos.local';
const password = process.env.DEMO_PASSWORD ?? 'demo-workos-2026';
const slug = process.env.DEMO_ORG_SLUG ?? 'demo-career-os';
const orgName = process.env.DEMO_ORG_NAME ?? 'WorkOS Demo';

function hash(value: string): string {
  return createHash('sha256').update(value).digest('hex');
}

async function findOrCreateUser(): Promise<string> {
  const created = await db.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { full_name: 'Demo Operator' },
  });

  if (created.data.user) return created.data.user.id;

  let page = 1;
  while (page <= 20) {
    const { data, error } = await db.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) throw error;
    const found = data.users.find((user) => user.email?.toLowerCase() === email.toLowerCase());
    if (found) return found.id;
    if (data.users.length < 1000) break;
    page += 1;
  }

  throw new Error(created.error?.message ?? `Could not create or find demo user ${email}`);
}

async function main() {
  const { data: existing } = await db.from('organizations').select('id').eq('slug', slug).maybeSingle();
  if (existing) {
    console.log(`Demo org "${slug}" already exists (${existing.id}). Delete it in Settings → Data to reseed.`);
    return;
  }

  const userId = await findOrCreateUser();
  await db.from('profiles').upsert({ id: userId, full_name: 'Demo Operator' }, { onConflict: 'id' });

  const { data: org, error: orgError } = await db
    .from('organizations')
    .insert({ name: orgName, slug, plan: 'pro', created_by: userId, settings: { demo: true } })
    .select('*')
    .single();
  if (orgError) throw orgError;

  await db.from('org_members').insert({ org_id: org.id, user_id: userId, role: 'owner', status: 'active' });

  const { data: career, error: careerError } = await db
    .schema('workos').from('career_profiles')
    .insert({
      org_id: org.id,
      name: 'Demo Operator',
      kind: 'personal',
      headline: 'Technical operations and customer success',
      summary: 'Technical operations operator with support, onboarding, telemetry, and AI QA depth.',
      email,
      phone: '+234 000 000 0000',
      pronouns: 'they/them',
      location: 'Remote — Nigeria (WAT)',
      timezone: 'Africa/Lagos',
      work_authorization: 'Nigeria',
      availability: 'Immediate',
      notice_period: '2 weeks',
      salary_min: 45000,
      salary_currency: 'USD',
      remote_preference: 'remote',
      links: {
        linkedin: 'https://www.linkedin.com/in/demo',
        github: 'https://github.com/demo',
        portfolio: 'https://example.com/demo',
      },
      application_defaults: {
        sponsorship: 'no',
        relocation: 'no',
        start_date: 'Immediately',
        salary_expectation: 'USD 45,000+',
        referral: 'Portfolio',
        custom: 'Remote-first, EMEA/worldwide. Prefer support, success, or technical operations roles.',
      },
      publishing_context: {
        audience: 'Support and operations leaders at small SaaS teams',
        positioning: 'Operational depth beats generic positioning. Show the measured change.',
        pillars: ['support ops', 'onboarding', 'proof', 'AI QA'],
        platforms: ['linkedin', 'x'],
        cadence: '3 posts per week',
        guardrails: 'No hype, no invented metrics, no engagement bait.',
      },
      owner_user_id: userId,
    })
    .select('*')
    .single();
  if (careerError) throw careerError;

  const factSeeds = [
    { kind: 'experience', key: 'Recovered abandoned signups', value: 'Recovered 61.4% of abandoned signups within 48 hours using support outreach.', verified: true, evidence: 'AcePadi beta cohort report' },
    { kind: 'experience', key: 'Reduced time-to-first-value', value: 'Built onboarding checklists that reduced time-to-first-value from 5 days to under 24 hours.', verified: true, evidence: 'Onboarding workbook' },
    { kind: 'experience', key: 'Ran beta support for 120 users', value: 'Ran support and onboarding for roughly 120 beta users across four cohorts.', verified: true, evidence: 'AcePadi operations log' },
    { kind: 'metric', key: 'Day-1 activation recovery', value: 'Day-1 activation recovered to 74.2% after the onboarding fix.', verified: true, evidence: 'Funnel telemetry' },
    { kind: 'skill', key: 'Zendesk and Intercom', value: 'Administered Zendesk and Intercom workflows, macros, and help-center content.', verified: true, evidence: 'Support tooling audit' },
    { kind: 'skill', key: 'SQL and API debugging', value: 'Comfortable with SQL, REST APIs, logs, and bug reproduction for customer issues.', verified: true, evidence: 'Support queue samples' },
    { kind: 'skill', key: 'React and TypeScript', value: 'Built and maintained React + TypeScript product surfaces and internal tooling.', verified: true, evidence: 'AcePadi repository' },
    { kind: 'voice', key: 'Voice sample', value: 'I write plainly. Name the constraint, show the change, measure what moved. No hype, no invented wins. When something failed, say so and explain the fix.', verified: true, evidence: 'Writing samples' },
    { kind: 'preference', key: 'Target roles', value: 'Remote customer success, support engineering, and technical operations roles in EMEA or worldwide.', verified: true, evidence: 'Search profile' },
    { kind: 'skill', key: 'Python (unverified)', value: 'Some Python scripting for data cleanup.', verified: false, evidence: null },
  ];

  const { data: factRows, error: factError } = await db
    .schema('workos').from('context_facts')
    .insert(
      factSeeds.map((fact) => ({
        org_id: org.id,
        career_profile_id: career.id,
        kind: fact.kind,
        key: fact.key,
        value: fact.value,
        evidence: fact.evidence,
        verified: fact.verified,
        verified_by: fact.verified ? userId : null,
        created_by: userId,
      })) as never,
    )
    .select('id,kind,key,value,verified');
  if (factError) throw factError;

  const facts = factRows ?? [];
  const factId = (key: string) => facts.find((fact) => fact.key === key)?.id;
  const experienceFacts = facts.filter((fact) => fact.kind === 'experience');
  const skillFacts = facts.filter((fact) => fact.kind === 'skill' && fact.verified);

  const { data: searchProfile, error: profileError } = await db
    .schema('workos').from('search_profiles')
    .insert({
      org_id: org.id,
      career_profile_id: career.id,
      name: 'Remote ops — demo',
      description: 'Demo search profile. Edit anything in Search Studio.',
      config: defaultSearchProfileConfig() as unknown as NonNullable<Json>,
      active: true,
      created_by: userId,
      last_run_at: new Date().toISOString(),
    })
    .select('*')
    .single();
  if (profileError) throw profileError;

  const runStats = {
    fetched: 42,
    normalized: 40,
    inserted: 6,
    updated: 2,
    skipped: 32,
    byDirection: { customer_success: 3, customer_support: 2, web_docs: 1 },
    sources: {
      greenhouse: { status: 'succeeded', fetched: 24, inserted: 4, updated: 1, skipped: 19, durationMs: 3120 },
      lever: { status: 'succeeded', fetched: 18, inserted: 2, updated: 1, skipped: 13, durationMs: 2410 },
    },
  };

  const { data: run, error: runError } = await db
    .schema('workos').from('scrape_runs')
    .insert({
      org_id: org.id,
      search_profile_id: searchProfile.id,
      config_snapshot: defaultSearchProfileConfig() as unknown as NonNullable<Json>,
      trigger: 'manual',
      status: 'completed',
      stats: runStats,
      started_by: userId,
      started_at: new Date(Date.now() - 3600_000).toISOString(),
      finished_at: new Date(Date.now() - 3500_000).toISOString(),
    })
    .select('*')
    .single();
  if (runError) throw runError;

  const opportunitySeeds = [
    { title: 'Customer Success Manager', company: 'GitLab', direction: 'customer_success', score: 82, status: 'applied', location: 'Remote — EMEA', salary: 65000, source: 'greenhouse' },
    { title: 'Technical Support Engineer', company: 'Vercel', direction: 'customer_support', score: 76, status: 'shortlisted', location: 'Remote — Worldwide', salary: 55000, source: 'greenhouse' },
    { title: 'Implementation Manager', company: 'Ashby', direction: 'customer_success', score: 71, status: 'applied', location: 'Remote — Worldwide', salary: 62000, source: 'lever' },
    { title: 'Technical Writer', company: 'Supabase', direction: 'web_docs', score: 64, status: 'new', location: 'Remote — Worldwide', salary: 60000, source: 'lever' },
    { title: 'AI Evaluator', company: 'Scale AI', direction: 'ai_ops', score: 52, status: 'new', location: 'Remote — Worldwide', salary: 45000, source: 'greenhouse' },
    { title: 'Senior Customer Success Manager', company: 'Amplitude', direction: 'customer_success', score: 38, status: 'rejected', location: 'Remote — EMEA', salary: 85000, source: 'greenhouse' },
  ];

  const { data: opportunities, error: oppError } = await db
    .schema('workos').from('opportunities')
    .insert(
      opportunitySeeds.map((seed) => ({
        org_id: org.id,
        career_profile_id: career.id,
        scrape_run_id: run.id,
        source: seed.source,
        external_id: `demo-${hash(`${seed.title}-${seed.company}`).slice(0, 12)}`,
        url: 'https://example.com/demo-job',
        title: seed.title,
        company: seed.company,
        location: seed.location,
        description: `${seed.title} at ${seed.company}. This is demo fixture content used to exercise scoring, artifacts, and the pipeline.`,
        geo_eligibility: 'emea',
        salary_min: seed.salary,
        salary_max: seed.salary + 15000,
        currency: 'USD',
        seniority: seed.title.toLowerCase().includes('senior') ? 'senior' : 'mid',
        direction: seed.direction,
        direction_confidence: 0.8,
        fit_score: seed.score,
        fit_rationale: `Deterministic fit ${seed.score}/100. Demo evidence: direction and skills match.`,
        status: seed.status,
        dedupe_hash: hash(`${seed.company}|${seed.title}`),
        raw: { demo: true },
        explanation: {
          evidence: [
            { direction: seed.direction, directionLabel: seed.direction.replace(/_/g, ' '), field: 'title', term: seed.title.split(' ')[0], weight: 3 },
          ],
          scoreBreakdown: {
            title: { points: 24, weight: 30, reason: 'Title matched the configured direction.' },
            skills: { points: 18, weight: 25, reason: 'Overlap with support and operations skills.' },
            geo: { points: 20, weight: 20, reason: 'Remote EMEA/worldwide match.' },
          },
          exclusionReasons: [],
        },
        date_posted: new Date(Date.now() - 2 * 86_400_000).toISOString().slice(0, 10),
      })) as never,
    )
    .select('*');
  if (oppError) throw oppError;
  const opps = opportunities ?? [];

  await db.schema('workos').from('scrape_run_items').insert(
    opps.map((opp) => ({
      org_id: org.id,
      run_id: run.id,
      opportunity_id: opp.id,
      fit_score: opp.fit_score,
      direction: opp.direction,
    })),
  );

  const factGrounding = facts.map((fact) => ({
    id: fact.id,
    kind: fact.kind,
    key: fact.key,
    value: fact.value,
    verified: fact.verified,
    evidence: null,
  }));

  const contact = {
    name: 'Demo Operator',
    email,
    phone: '+234 000 000 0000',
    location: 'Remote — Nigeria (WAT)',
    links: ['https://www.linkedin.com/in/demo', 'https://github.com/demo'],
  };

  const resumeContent = artifactContentSchema.parse({
    title: 'Resume — Customer Success Manager',
    contact,
    summary: 'Technical operations and customer success operator with hands-on support, onboarding, and telemetry experience.',
    sections: [
      {
        title: 'Experience',
        blocks: [
          { text: 'Recovered 61.4% of abandoned signups within 48 hours using support outreach.', factIds: [factId('Recovered abandoned signups')!] },
          { text: 'Built onboarding checklists that reduced time-to-first-value from 5 days to under 24 hours.', factIds: [factId('Reduced time-to-first-value')!] },
        ],
      },
      {
        title: 'Skills',
        blocks: [
          { text: 'Administered Zendesk and Intercom workflows, macros, and help-center content.', factIds: [factId('Zendesk and Intercom')!] },
          { text: 'Comfortable with SQL, REST APIs, logs, and bug reproduction for customer issues.', factIds: [factId('SQL and API debugging')!] },
        ],
      },
    ],
  });

  const coverContent = artifactContentSchema.parse({
    title: 'Cover letter — Implementation Manager',
    contact,
    summary: 'Dear Hiring Manager,',
    sections: [
      {
        title: 'Letter',
        blocks: [
          { text: 'I ran support and onboarding for roughly 120 beta users across four cohorts.', factIds: [factId('Ran beta support for 120 users')!] },
          { text: 'Day-1 activation recovered to 74.2% after the onboarding fix.', factIds: [factId('Day-1 activation recovery')!] },
          { text: 'I build with React and TypeScript and am comfortable debugging APIs and SQL.', factIds: [factId('React and TypeScript')!, factId('SQL and API debugging')!] },
        ],
      },
    ],
  });

  const artifactsToInsert = [
    { content: resumeContent, opportunity: opps[0], status: 'approved' as const },
    { content: coverContent, opportunity: opps[2], status: 'draft' as const },
  ].filter((item) => item.opportunity);

  for (const item of artifactsToInsert) {
    const report = auditArtifactContent(item.content, factGrounding);
    const { data: artifact, error: artifactError } = await db
      .schema('workos').from('artifacts')
      .insert({
        org_id: org.id,
        career_profile_id: career.id,
        opportunity_id: item.opportunity!.id,
        kind: item.content.title.toLowerCase().startsWith('cover') ? 'cover_letter' : 'resume',
        status: item.status,
        title: item.content.title,
        content: item.content as unknown as NonNullable<Json>,
        content_markdown: renderArtifactMarkdown(item.content),
        model: 'deterministic',
        prompt_version: 'artifact.resume.v1',
        created_by: userId,
        approved_by: item.status === 'approved' ? userId : null,
        approved_at: item.status === 'approved' ? new Date().toISOString() : null,
      })
      .select('*')
      .single();
    if (artifactError) throw artifactError;

    await db.schema('workos').from('artifact_claims').insert(
      report.claims.map((claim) => ({
        org_id: org.id,
        artifact_id: artifact.id,
        claim_text: claim.text,
        fact_id: claim.factIds.find((id) => facts.some((fact) => fact.id === id)) ?? null,
        support: claim.support,
        audit_note: claim.note,
      })),
    );

    await db.schema('workos').from('llm_runs').insert({
      org_id: org.id,
      task: 'artifact.resume',
      provider: 'deterministic',
      model: 'template-v1',
      prompt_version: 'artifact.resume.v1',
      input_tokens: 0,
      output_tokens: 0,
      cost_usd: 0,
      latency_ms: 4,
      status: 'fallback',
      trace: { demo: true, groundingPassRate: report.passRate },
      created_by: userId,
    });
  }

  const { data: signals, error: signalError } = await db
    .schema('workos').from('signals')
    .insert([
      { org_id: org.id, career_profile_id: career.id, source: 'manual', title: 'Support teams are becoming AI QA teams', body: 'Support leaders keep describing the same shift: triage plus evaluation plus docs.', tags: ['support', 'ai'], status: 'new' },
      { org_id: org.id, career_profile_id: career.id, source: 'manual', title: 'Onboarding is a support problem', body: 'Most activation failures are support failures in disguise.', tags: ['onboarding'], status: 'new' },
      { org_id: org.id, career_profile_id: career.id, source: 'manual', title: 'Proof beats positioning', body: 'Hiring managers respond to measured operational outcomes, not adjectives.', tags: ['career'], status: 'used' },
    ])
    .select('*');
  if (signalError) throw signalError;

  const contentSeeds = [
    { signal: signals?.[0], status: 'draft', platform: 'linkedin', format: 'single', angle: 'Support work is evaluation work now', body: `Support teams are quietly becoming AI QA teams.\n\n${experienceFacts[0]?.value ?? ''}\n\nThe job is no longer only answering tickets. It is deciding what good looks like, writing the rubric, and keeping the knowledge base honest.`, metric: 'saves', target: 15 },
    { signal: signals?.[1], status: 'approved', platform: 'linkedin', format: 'single', angle: 'Onboarding is a support problem', body: `Onboarding is a support problem.\n\n${experienceFacts[1]?.value ?? ''}\n\nIf activation is failing, look at the support surface first: the checklist, the first response, and the moment the user gets stuck.`, metric: 'comments', target: 8 },
    { signal: signals?.[2], status: 'scheduled', platform: 'x', format: 'thread', angle: 'Proof beats positioning', body: `1/ Hiring managers do not need more adjectives.\n\n2/ ${experienceFacts[2]?.value ?? ''}\n\n3/ Name the constraint, change one workflow, measure what moved.`, metric: 'likes', target: 25, scheduled_for: new Date(Date.now() + 2 * 86_400_000).toISOString() },
    { signal: signals?.[2], status: 'measured', platform: 'linkedin', format: 'single', angle: 'The onboarding fix nobody wanted to ship', body: `The fix was not a redesign.\n\n${experienceFacts[0]?.value ?? ''}\n\nWe changed the follow-up, not the product.`, metric: 'saves', target: 10, posted_url: 'https://example.com/demo-post', posted_at: new Date(Date.now() - 6 * 86_400_000).toISOString() },
  ];

  const { data: contentPieces } = await db
    .schema('workos').from('content_pieces')
    .insert(
      contentSeeds.map((seed) => ({
        org_id: org.id,
        career_profile_id: career.id,
        signal_id: seed.signal?.id ?? null,
        format: seed.format,
        platform: seed.platform,
        body: seed.body,
        status: seed.status,
        expected_outcome: { angle: seed.angle, metric: seed.metric, target: seed.target },
        decision_note: seed.angle,
        angle: seed.angle,
        fact_ids: [experienceFacts[0]?.id, experienceFacts[1]?.id].filter(Boolean),
        model: 'deterministic',
        prompt_version: 'content.draft.v1',
        created_by: userId,
        scheduled_for: seed.scheduled_for ?? null,
        posted_url: seed.posted_url ?? null,
        posted_at: seed.posted_at ?? null,
        approved_by: seed.status !== 'draft' ? userId : null,
        approved_at: seed.status !== 'draft' ? new Date().toISOString() : null,
      })) as never,
    )
    .select('*');

  const measured = contentPieces?.find((piece) => piece.status === 'measured');
  if (measured) {
    await db.schema('workos').from('post_metrics').insert([
      { org_id: org.id, content_piece_id: measured.id, metric: 'impressions', value: 4200 },
      { org_id: org.id, content_piece_id: measured.id, metric: 'saves', value: 38 },
      { org_id: org.id, content_piece_id: measured.id, metric: 'comments', value: 11 },
    ]);
  }

  await db.schema('workos').from('usage_counters').insert({
    org_id: org.id,
    period_start: currentPeriodStart(),
    scrapes: 6,
    generations: 4,
    tokens: 18_400,
  });

  await db.schema('workos').from('audit_log').insert([
    { org_id: org.id, actor_id: userId, action: 'org.created', entity_type: 'organization', entity_id: org.id, after: { name: orgName, plan: 'pro' } },
    { org_id: org.id, actor_id: userId, action: 'scrape_run.queued', entity_type: 'scrape_run', entity_id: run.id, after: { trigger: 'manual' } },
    { org_id: org.id, actor_id: userId, action: 'artifact.generated', entity_type: 'artifact', entity_id: null, after: { demo: true } },
    { org_id: org.id, actor_id: userId, action: 'content.drafted', entity_type: 'content_piece', entity_id: null, after: { demo: true } },
  ]);

  console.log('\nDemo workspace ready.');
  console.log(`  URL:      http://localhost:5173/${slug}/today`);
  console.log(`  Email:    ${email}`);
  console.log(`  Password: ${password}`);
  console.log(`  Org:      ${orgName} (${slug})`);
  console.log('\nDelete or reseed it from Settings → Data.\n');
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
