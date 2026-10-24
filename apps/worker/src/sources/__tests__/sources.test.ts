import { describe, expect, it } from 'vitest';
import { mapGreenhouseJob } from '../greenhouse.js';
import { mapLeverPosting } from '../lever.js';
import { mapAshbyJob } from '../ashby.js';
import { parseRssFeed } from '../rss.js';
import { mapHnComment } from '../hn.js';
import { extractSalary, parseHeadline } from '../parse.js';
import { isPrivateIp } from '../http.js';

describe('salary extraction', () => {
  it('reads symbol ranges', () => {
    expect(extractSalary('Compensation: $120,000 - $150,000 plus equity')).toEqual({
      min: 120000,
      max: 150000,
      currency: 'USD',
    });
  });

  it('reads word ranges and k suffixes', () => {
    expect(extractSalary('EUR 60k – 80k')).toEqual({ min: 60000, max: 80000, currency: 'EUR' });
  });

  it('ignores implausible small hourly figures', () => {
    expect(extractSalary('$30/hour')).toBeNull();
  });
});

describe('greenhouse mapping', () => {
  it('maps, strips html, and extracts salary', () => {
    const job = mapGreenhouseJob(
      {
        id: 42,
        title: 'Customer Success Manager',
        company_name: 'GitLab',
        absolute_url: 'https://boards.greenhouse.io/gitlab/jobs/42',
        updated_at: '2026-10-20T10:00:00Z',
        location: { name: 'Remote — EMEA' },
        content: '&lt;p&gt;Own onboarding and renewals. $80,000 - $100,000.&lt;/p&gt;',
        metadata: [{ name: 'Team', value: 'Customer Success' }],
      },
      'gitlab',
    );

    expect(job).not.toBeNull();
    expect(job?.title).toBe('Customer Success Manager');
    expect(job?.company).toBe('GitLab');
    expect(job?.location).toBe('Remote — EMEA');
    expect(job?.salaryMin).toBe(80000);
    expect(job?.salaryMax).toBe(100000);
    expect(job?.datePosted).toBe('2026-10-20');
    expect(job?.body).toContain('onboarding');
    expect(job?.body).not.toContain('<p>');
    expect(job?.tags).toContain('Customer Success');
  });
});

describe('lever mapping', () => {
  it('uses structured salary and categories', () => {
    const job = mapLeverPosting(
      {
        id: 'abc',
        text: 'Support Engineer',
        hostedUrl: 'https://jobs.lever.co/acme/abc',
        createdAt: 1760000000000,
        descriptionPlain: 'Debug APIs and troubleshoot tickets.',
        categories: { location: 'Remote', team: 'Support', commitment: 'Full-time' },
        salaryRange: { min: 55000, max: 70000, currency: 'USD' },
      },
      'acme',
    );

    expect(job?.company).toBe('Acme');
    expect(job?.salaryMin).toBe(55000);
    expect(job?.tags).toEqual(['Support', 'Full-time']);
    expect(job?.url).toContain('jobs.lever.co');
  });
});

describe('ashby mapping', () => {
  it('parses compensation summary', () => {
    const job = mapAshbyJob(
      {
        id: 'ash-1',
        title: 'AI Evaluator',
        location: 'Remote — Worldwide',
        department: 'AI',
        descriptionHtml: '<p>Run evals and label data.</p>',
        publishedAt: '2026-10-19T00:00:00Z',
        jobUrl: 'https://jobs.ashbyhq.com/acme/ash-1',
        compensation: { compensationTierSummary: '$45,000 - $60,000' },
      },
      'acme',
    );

    expect(job?.salaryMin).toBe(45000);
    expect(job?.datePosted).toBe('2026-10-19');
    expect(job?.tags).toContain('AI');
  });
});

describe('rss parsing', () => {
  it('parses RSS items and salary', () => {
    const xml = `<?xml version="1.0"?>
      <rss version="2.0"><channel>
        <title>Remote Ops Jobs</title>
        <item>
          <title>Technical Writer</title>
          <link>https://example.com/jobs/1</link>
          <description>&lt;p&gt;Write API docs. USD 60k - 75k.&lt;/p&gt;</description>
          <pubDate>Mon, 20 Oct 2026 10:00:00 GMT</pubDate>
          <category>documentation</category>
        </item>
      </channel></rss>`;

    const jobs = parseRssFeed(xml, 'https://example.com/feed.xml', 'rss');
    expect(jobs).toHaveLength(1);
    expect(jobs[0]?.title).toBe('Technical Writer');
    expect(jobs[0]?.company).toBe('Remote Ops Jobs');
    expect(jobs[0]?.salaryMin).toBe(60000);
    expect(jobs[0]?.datePosted).toBe('2026-10-20');
    expect(jobs[0]?.tags).toContain('documentation');
  });

  it('parses Atom entries', () => {
    const xml = `<?xml version="1.0"?>
      <feed xmlns="http://www.w3.org/2005/Atom">
        <title>Jobs</title>
        <entry>
          <title>Community Manager</title>
          <link href="https://example.com/2" rel="alternate" />
          <summary>Remote community role.</summary>
          <published>2026-10-18T00:00:00Z</published>
        </entry>
      </feed>`;

    const jobs = parseRssFeed(xml, 'https://example.com/atom.xml', 'rss');
    expect(jobs).toHaveLength(1);
    expect(jobs[0]?.url).toBe('https://example.com/2');
    expect(jobs[0]?.location).toBe('Remote');
  });
});

describe('hacker news mapping', () => {
  it('maps a comment using the headline heuristic', () => {
    const job = mapHnComment(
      {
        id: 999,
        time: 1760000000,
        text: 'Acme Corp | Senior Customer Success Manager | Remote (EMEA) | $90k-$110k<br>Own renewals and QBRs.',
      },
      '111',
    );

    expect(job?.title).toBe('Senior Customer Success Manager');
    expect(job?.company).toBe('Acme Corp');
    expect(job?.location).toContain('Remote');
    expect(job?.salaryMin).toBe(90000);
    expect(job?.externalId).toBe('hn-999');
  });

  it('rejects deleted comments', () => {
    expect(mapHnComment({ id: 1, deleted: true, text: 'nope' }, '1')).toBeNull();
  });
});

describe('headline parsing', () => {
  it('prefers a role-like segment for the title', () => {
    expect(parseHeadline('Acme | Product Support Specialist | Remote').title).toBe(
      'Product Support Specialist',
    );
  });
});

describe('ssrf guard', () => {
  it('rejects private and loopback addresses', () => {
    expect(isPrivateIp('127.0.0.1')).toBe(true);
    expect(isPrivateIp('10.1.2.3')).toBe(true);
    expect(isPrivateIp('172.20.0.1')).toBe(true);
    expect(isPrivateIp('192.168.1.1')).toBe(true);
    expect(isPrivateIp('169.254.169.254')).toBe(true);
    expect(isPrivateIp('::1')).toBe(true);
    expect(isPrivateIp('8.8.8.8')).toBe(false);
  });
});
