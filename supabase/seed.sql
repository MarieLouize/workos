-- Global taxonomy presets. No demo/tenant data is seeded here.

insert into public.direction_presets (org_id, key, label, config, is_system)
values
  (
    null,
    'customer_support',
    'Support & Technical Operations',
    '{
      "icon": "headphones",
      "color": "emerald",
      "titleKeywords": ["customer support", "technical support", "support engineer", "helpdesk", "help desk", "application support", "service desk", "support specialist"],
      "bodyKeywords": ["troubleshooting", "ticketing", "zendesk", "intercom", "incident", "api support", "sla"],
      "excludeKeywords": ["field service", "field technician", "desktop support"],
      "minScore": 3
    }'::jsonb,
    true
  ),
  (
    null,
    'customer_success',
    'Customer Success & Operations',
    '{
      "icon": "users",
      "color": "indigo",
      "titleKeywords": ["customer success", "client success", "csm", "onboarding specialist", "implementation manager", "technical account manager", "account manager"],
      "bodyKeywords": ["retention", "renewals", "qbr", "customer adoption", "onboarding", "churn"],
      "excludeKeywords": ["commission only", "quota carrying"],
      "minScore": 3
    }'::jsonb,
    true
  ),
  (
    null,
    'web_docs',
    'Web & Documentation Operations',
    '{
      "icon": "file-code",
      "color": "sky",
      "titleKeywords": ["technical writer", "documentation", "docs specialist", "knowledge base", "information architect", "web content", "cms specialist"],
      "bodyKeywords": ["markdown", "docs-as-code", "api documentation", "gitbook", "confluence", "webflow", "wordpress"],
      "excludeKeywords": ["grant writer", "copywriter only"],
      "minScore": 2
    }'::jsonb,
    true
  ),
  (
    null,
    'ai_ops',
    'AI Operations & QA',
    '{
      "icon": "bot",
      "color": "amber",
      "titleKeywords": ["ai operations", "ai evaluator", "prompt engineer", "prompt evaluator", "model evaluation", "ai trainer", "llm evaluation"],
      "bodyKeywords": ["rlhf", "annotation", "evals", "ai quality", "data labeling", "red teaming"],
      "excludeKeywords": [],
      "minScore": 2
    }'::jsonb,
    true
  ),
  (
    null,
    'social_content',
    'Social & Content Operations',
    '{
      "icon": "megaphone",
      "color": "rose",
      "titleKeywords": ["social media", "content strategist", "content operations", "community manager", "social media manager", "editorial"],
      "bodyKeywords": ["content calendar", "copywriting", "engagement", "brand voice", "campaigns"],
      "excludeKeywords": ["commission only"],
      "minScore": 2
    }'::jsonb,
    true
  )
on conflict (key) where org_id is null do nothing;
