import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../server.js';
import { renderArtifactPdf } from '../services/pdf.js';

const app = createApp();

describe('api', () => {
  it('reports health', async () => {
    const response = await request(app).get('/health');
    expect(response.status).toBe(200);
    expect(response.body.status).toBe('ok');
  });

  it('rejects unauthenticated /v1/me', async () => {
    const response = await request(app).get('/v1/me');
    expect(response.status).toBe(401);
    expect(response.body.code).toBe('unauthorized');
  });

  it('rejects unauthenticated classify', async () => {
    const response = await request(app)
      .post('/v1/orgs/00000000-0000-4000-8000-000000000000/classify')
      .send({ title: 'Customer Success Manager' });
    expect(response.status).toBe(401);
  });

  it('rejects unauthenticated dry-run', async () => {
    const response = await request(app)
      .post('/v1/orgs/00000000-0000-4000-8000-000000000000/search-profiles/00000000-0000-4000-8000-000000000000/dry-run')
      .send({ limit: 5 });
    expect(response.status).toBe(401);
  });

  it('rejects unauthenticated run start', async () => {
    const response = await request(app).post(
      '/v1/orgs/00000000-0000-4000-8000-000000000000/search-profiles/00000000-0000-4000-8000-000000000000/run',
    );
    expect(response.status).toBe(401);
  });

  it('rejects unauthenticated run diff', async () => {
    const response = await request(app).get(
      '/v1/orgs/00000000-0000-4000-8000-000000000000/runs/00000000-0000-4000-8000-000000000000/diff',
    );
    expect(response.status).toBe(401);
  });

  it('rejects unauthenticated artifact generation', async () => {
    const response = await request(app)
      .post('/v1/orgs/00000000-0000-4000-8000-000000000000/opportunities/00000000-0000-4000-8000-000000000000/artifacts')
      .send({ kind: 'resume' });
    expect(response.status).toBe(401);
  });

  it('rejects unauthenticated PDF export', async () => {
    const response = await request(app).get(
      '/v1/orgs/00000000-0000-4000-8000-000000000000/artifacts/00000000-0000-4000-8000-000000000000/export',
    );
    expect(response.status).toBe(401);
  });

  it('rejects unauthenticated org export', async () => {
    const response = await request(app).get(
      '/v1/orgs/00000000-0000-4000-8000-000000000000/export',
    );
    expect(response.status).toBe(401);
  });

  it('rejects unauthenticated usage', async () => {
    const response = await request(app).get(
      '/v1/orgs/00000000-0000-4000-8000-000000000000/usage',
    );
    expect(response.status).toBe(401);
  });

  it('rejects unauthenticated member role change', async () => {
    const response = await request(app)
      .patch('/v1/orgs/00000000-0000-4000-8000-000000000000/members/00000000-0000-4000-8000-000000000000')
      .send({ role: 'admin' });
    expect(response.status).toBe(401);
  });

  it('rejects unauthenticated content drafting', async () => {
    const response = await request(app)
      .post('/v1/orgs/00000000-0000-4000-8000-000000000000/content/draft')
      .send({ topic: 'Onboarding', platform: 'linkedin', format: 'single' });
    expect(response.status).toBe(401);
  });

  it('rejects unauthenticated content approval', async () => {
    const response = await request(app).post(
      '/v1/orgs/00000000-0000-4000-8000-000000000000/content/00000000-0000-4000-8000-000000000000/approve',
    );
    expect(response.status).toBe(401);
  });

  it('rejects unauthenticated insights', async () => {
    const response = await request(app).get(
      '/v1/orgs/00000000-0000-4000-8000-000000000000/insights',
    );
    expect(response.status).toBe(401);
  });

  it('returns a structured 404', async () => {
    const response = await request(app).get('/nope');
    expect(response.status).toBe(404);
    expect(response.body.code).toBe('not_found');
  });
});

describe('artifact PDF', () => {
  it('renders a text-based PDF buffer', async () => {
    const buffer = await renderArtifactPdf({
      title: 'Tailored resume',
      summary: 'Support operations candidate.',
      sections: [
        {
          title: 'Experience',
          blocks: [{ text: 'Recovered 61.4% of abandoned signups.', factIds: [] }],
        },
      ],
    });
    expect(buffer.subarray(0, 4).toString()).toBe('%PDF');
    expect(buffer.length).toBeGreaterThan(500);
  });
});
