-- First shared concept seed: ten concepts that both Mindframe and Lucent use.
-- Global reference rows only (org_id is null). Lucent repo expositions are
-- published later under an organization id.

insert into learning.concepts (slug, name, kind, definition, difficulty, audience_min, status)
values
  (
    'cs.fundamentals.function',
    'Function',
    'principle',
    'A reusable named block of instructions that takes inputs, performs one job, and returns a result.',
    0, 0, 'canonical'
  ),
  (
    'cs.data-structures.map',
    'Map',
    'data_structure',
    'A collection that stores values under keys and looks them up by key instead of by position.',
    1, 0, 'canonical'
  ),
  (
    'cs.fundamentals.dependency',
    'Dependency',
    'principle',
    'Something a piece of code needs from elsewhere to do its job: another file, a library, a database, or a service.',
    0, 0, 'canonical'
  ),
  (
    'cs.practice.test',
    'Test',
    'technique',
    'A small program that checks whether another program behaves as expected.',
    1, 0, 'canonical'
  ),
  (
    'cs.pattern.observer',
    'Observer / publish-subscribe',
    'pattern',
    'A producer announces events without knowing which consumers are listening; consumers subscribe to the event types they care about.',
    2, 1, 'canonical'
  ),
  (
    'cs.pattern.composition-root',
    'Composition root',
    'pattern',
    'The single place where an application constructs its concrete dependencies and passes them inward explicitly.',
    2, 1, 'canonical'
  ),
  (
    'cs.systems.feedback-loop',
    'Feedback loop',
    'technique',
    'A system that uses the result of an action to adjust the next action.',
    1, 0, 'canonical'
  ),
  (
    'cs.algorithms.topological-sort',
    'Topological sort',
    'algorithm',
    'An ordering of tasks in which every task appears after all of its prerequisites.',
    3, 2, 'canonical'
  ),
  (
    'business.strategy.five-forces',
    'Five Forces',
    'framework',
    'A framework for explaining industry attractiveness through rivalry, buyer power, supplier power, new entrants, and substitutes.',
    1, 0, 'canonical'
  ),
  (
    'business.strategy.value-innovation',
    'Value innovation',
    'principle',
    'Lowering costs by removing what buyers do not value while raising what they do, often by redefining the market.',
    2, 1, 'canonical'
  )
on conflict (slug) do update set
  name = excluded.name,
  kind = excluded.kind,
  definition = excluded.definition,
  difficulty = excluded.difficulty,
  audience_min = excluded.audience_min,
  status = excluded.status;

-- Local names from both apps resolve to the same concept identity.
with aliases (concept_slug, alias, source) as (
  values
    ('cs.fundamentals.function', 'function', 'curated'),
    ('cs.fundamentals.function', 'method', 'curated'),
    ('cs.fundamentals.function', 'procedure', 'curated'),
    ('cs.data-structures.map', 'Map', 'lucent'),
    ('cs.data-structures.map', 'dictionary', 'curated'),
    ('cs.data-structures.map', 'hash map', 'curated'),
    ('cs.data-structures.map', 'object as map', 'curated'),
    ('cs.fundamentals.dependency', 'dependency', 'curated'),
    ('cs.fundamentals.dependency', 'import', 'curated'),
    ('cs.fundamentals.dependency', 'require', 'lucent'),
    ('cs.practice.test', 'test', 'curated'),
    ('cs.practice.test', 'unit test', 'curated'),
    ('cs.practice.test', 'integration test', 'lucent'),
    ('cs.practice.test', 'executable specification', 'lucent'),
    ('cs.pattern.observer', 'Event bus', 'lucent'),
    ('cs.pattern.observer', 'EventBus', 'lucent'),
    ('cs.pattern.observer', 'pub/sub', 'curated'),
    ('cs.pattern.observer', 'publish-subscribe', 'curated'),
    ('cs.pattern.observer', 'Observer pattern', 'curated'),
    ('cs.pattern.composition-root', 'composition root', 'lucent'),
    ('cs.pattern.composition-root', 'boot()', 'lucent'),
    ('cs.pattern.composition-root', 'runtime wiring', 'lucent'),
    ('cs.systems.feedback-loop', 'feedback loop', 'curated'),
    ('cs.systems.feedback-loop', 'closed loop', 'lucent'),
    ('cs.algorithms.topological-sort', 'topological sort', 'curated'),
    ('cs.algorithms.topological-sort', 'toposort', 'curated'),
    ('cs.algorithms.topological-sort', 'dependency ordering', 'curated'),
    ('business.strategy.five-forces', 'Five Forces', 'mindframe'),
    ('business.strategy.five-forces', 'Porter''s Five Forces', 'mindframe'),
    ('business.strategy.five-forces', 'five competitive forces', 'mindframe'),
    ('business.strategy.value-innovation', 'value innovation', 'mindframe'),
    ('business.strategy.value-innovation', 'Blue Ocean', 'mindframe')
)
insert into learning.concept_aliases (concept_id, alias, source)
select c.id, a.alias, a.source
from aliases a
join learning.concepts c on c.slug = a.concept_slug
on conflict (concept_id, alias) do nothing;

insert into learning.concept_sources (slug, kind, title, author, locator, license)
values
  (
    'book:porter-competitive-strategy',
    'book',
    'Competitive Strategy: Techniques for Analyzing Industries and Competitors',
    'Michael E. Porter',
    null,
    null
  ),
  (
    'book:blue-ocean-strategy',
    'book',
    'Blue Ocean Strategy: How to Create Uncontested Market Space',
    'W. Chan Kim & Renée Mauborgne',
    null,
    null
  )
on conflict (slug) do update set
  title = excluded.title,
  author = excluded.author;

-- Edges are directed from prerequisite to dependent (or from A to B for the
-- other relations). Curated for the first slice; apps can add inferred edges.
with edges (from_slug, to_slug, relation, origin, confidence) as (
  values
    ('cs.fundamentals.function', 'cs.data-structures.map', 'prerequisite', 'curated', 1.0),
    ('cs.fundamentals.function', 'cs.practice.test', 'prerequisite', 'curated', 1.0),
    ('cs.fundamentals.function', 'cs.pattern.observer', 'prerequisite', 'curated', 1.0),
    ('cs.data-structures.map', 'cs.pattern.observer', 'prerequisite', 'curated', 1.0),
    ('cs.fundamentals.dependency', 'cs.pattern.observer', 'prerequisite', 'curated', 1.0),
    ('cs.fundamentals.function', 'cs.pattern.composition-root', 'prerequisite', 'curated', 1.0),
    ('cs.fundamentals.dependency', 'cs.pattern.composition-root', 'prerequisite', 'curated', 1.0),
    ('cs.pattern.observer', 'cs.pattern.composition-root', 'related', 'curated', 0.8),
    ('cs.fundamentals.dependency', 'cs.algorithms.topological-sort', 'prerequisite', 'curated', 1.0),
    ('business.strategy.five-forces', 'business.strategy.value-innovation', 'prerequisite', 'curated', 1.0),
    ('business.strategy.five-forces', 'business.strategy.value-innovation', 'contrasts', 'curated', 1.0),
    ('cs.systems.feedback-loop', 'cs.practice.test', 'related', 'curated', 0.5)
)
insert into learning.concept_edges (
  from_concept_id, to_concept_id, relation, origin, confidence
)
select f.id, t.id, e.relation, e.origin, e.confidence
from edges e
join learning.concepts f on f.slug = e.from_slug
join learning.concepts t on t.slug = e.to_slug
on conflict (from_concept_id, to_concept_id, relation) do nothing;

-- Level 0 is the tech-savvy, no-programming audience Lucent starts at.
with explanations (concept_slug, audience_level, title, body, examples, misconceptions) as (
  values
    (
      'cs.fundamentals.function', 0, 'Function',
      'A function is a named set of instructions that takes inputs, does one job, and gives back a result. You call it by name instead of repeating the instructions.',
      '["A coffee grinder: beans in, ground coffee out.","add(2, 3) returns 5."]',
      '["A function is just a block of code you run once."]'
    ),
    (
      'cs.fundamentals.function', 1, 'Function mechanics',
      'Parameters are the inputs a function declares; arguments are the values you pass. The return value is the result. A side effect is a change outside the function, such as writing a file or mutating an object.',
      '["function double(n) { return n * 2; }","double(3) returns 6."]',
      '["A function always has to return a value."]'
    ),
    (
      'cs.data-structures.map', 0, 'Map',
      'A map stores values under keys. You look up a key to get its value, like a contact list: name in, number out.',
      '["A phone book: name -> number.","A JavaScript Map from event type to a Set of handlers."]',
      '["A map is the same thing as an array."]'
    ),
    (
      'cs.data-structures.map', 1, 'Map mechanics',
      'A Map gives average O(1) lookup, insert, and delete. A Set is a collection of unique values with O(1) membership checks. A pub/sub bus uses a Map from event type to a Set of handlers.',
      '["new Map().set(\"X\", new Set())","map.get(\"X\") returns the Set or undefined."]',
      '["Iterating a map is faster than looking up a key in a list."]'
    ),
    (
      'cs.fundamentals.dependency', 0, 'Dependency',
      'A dependency is something a piece of code needs from elsewhere to do its job: another file, a library, a database, or a service.',
      '["A recipe needs flour from the pantry.","require(\"./db\") supplies openDb to runtime.js."]',
      '["Every dependency is bad; good code has none."]'
    ),
    (
      'cs.practice.test', 0, 'Test',
      'A test is a small program that checks whether another program behaves as expected. It turns "I think it works" into a check you can run again.',
      '["A smoke test boots the app on a throwaway database.","assert(add(2, 3) === 5)"]',
      '["Tests only catch other people''s bugs."]'
    ),
    (
      'cs.pattern.observer', 0, 'Observer',
      'An observer lets one part announce that something happened, and other parts subscribe to hear it. The announcer does not need to know who is listening.',
      '["A mailing list: one announcement, many subscribers.","A news alert that multiple apps listen for."]',
      '["An event bus guarantees every subscriber receives every event."]'
    ),
    (
      'cs.pattern.observer', 1, 'Observer mechanics',
      'In code, a registry maps event types to handler lists. emit appends the event to a log, looks up the type, and calls each handler. Errors are usually isolated per handler. Persistence is history, not delivery.',
      '["bus.on(\"X\", fn) adds a handler.","bus.emit(\"X\", payload) calls every X handler."]',
      '["Persisting an event guarantees every subscriber receives it."]'
    ),
    (
      'cs.pattern.composition-root', 0, 'Composition root',
      'A composition root is the one place where you build the real pieces of an app and connect them. The rest of the code receives what it needs instead of creating it.',
      '["A power strip where each device is plugged in once.","boot() returns { db, bus, mem, path }."]',
      '["A composition root is a global singleton."]'
    ),
    (
      'cs.pattern.composition-root', 1, 'Composition root mechanics',
      'Construct concrete dependencies once at the edge, pass them explicitly, and tests can substitute fakes. The context object is the bundle that crosses the boundary.',
      '["boot({ dbPath }) constructs db, bus, and mem.","A test replaces core/db.js with a stub."]',
      '["Passing a context object is the same as using a global."]'
    ),
    (
      'cs.systems.feedback-loop', 0, 'Feedback loop',
      'A feedback loop uses the result of an action to adjust the next action. It turns one-off steps into a system that learns.',
      '["A thermostat: temperature changes the next heating decision.","Post metrics change the next post''s angle."]',
      '["Any report or dashboard is a feedback loop."]'
    ),
    (
      'cs.algorithms.topological-sort', 0, 'Topological sort',
      'A topological sort puts tasks in an order where every task comes after the tasks it depends on.',
      '["Socks before shoes.","A course prerequisite order."]',
      '["Topological sort is just alphabetical sorting."]'
    ),
    (
      'cs.algorithms.topological-sort', 1, 'Topological sort mechanics',
      'For a directed acyclic graph, repeatedly take a node with no unplaced prerequisites. If nodes remain but none are eligible, the graph has a cycle.',
      '["Kahn''s algorithm uses a queue of zero-indegree nodes.","A cycle makes a valid order impossible."]',
      '["A cycle still has a topological order if it is small."]'
    ),
    (
      'business.strategy.five-forces', 0, 'Five Forces',
      'Five Forces is a checklist for how attractive an industry is: rivalry, buyer power, supplier power, new entrants, and substitutes.',
      '["Airline economics versus software economics.","Buyer power in groceries versus enterprise software."]',
      '["Five Forces predicts one company''s profit directly."]'
    ),
    (
      'business.strategy.five-forces', 1, 'Five Forces mechanics',
      'The framework explains industry structure, not a single firm''s execution. It is most useful for comparing why average profitability differs across industries.',
      '["High supplier power can compress margins.","Low entry barriers invite new competitors."]',
      '["The framework tells you which strategy to choose."]'
    ),
    (
      'business.strategy.value-innovation', 0, 'Value innovation',
      'Value innovation means lowering costs by removing what buyers do not value while raising what they do. It often creates a new market instead of fighting in an old one.',
      '["Cirque du Soleil removing animals and adding theatricality.","Southwest removing meals and adding frequency."]',
      '["Value innovation means adding more features at a higher price."]'
    ),
    (
      'business.strategy.value-innovation', 1, 'Value innovation mechanics',
      'The Four Actions Framework asks what to eliminate, reduce, raise, and create. The test is whether the result breaks the usual cost-value trade-off.',
      '["Eliminate: animals. Reduce: venue cost. Raise: theatricality. Create: a new audience."]',
      '["Value innovation ignores cost entirely."]'
    )
)
insert into learning.concept_explanations (
  concept_id, audience_level, title, body, examples, misconceptions
)
select
  c.id,
  e.audience_level,
  e.title,
  e.body,
  e.examples::jsonb,
  e.misconceptions::jsonb
from explanations e
join learning.concepts c on c.slug = e.concept_slug
on conflict (concept_id, audience_level) do update set
  title = excluded.title,
  body = excluded.body,
  examples = excluded.examples,
  misconceptions = excluded.misconceptions;

with skills (concept_slug, slug, statement, max_level) as (
  values
    ('cs.fundamentals.function', 'cs.fundamentals.function.call', 'Call a function with the right arguments and predict its return value.', 5),
    ('cs.fundamentals.function', 'cs.fundamentals.function.explain', 'Explain parameters, arguments, return values, and side effects.', 5),
    ('cs.data-structures.map', 'cs.data-structures.map.use', 'Get, set, and check keys in a map.', 5),
    ('cs.data-structures.map', 'cs.data-structures.map.choose', 'Choose a map over a list when lookup by key matters.', 5),
    ('cs.fundamentals.dependency', 'cs.fundamentals.dependency.trace', 'Trace where a dependency comes from and what it provides.', 5),
    ('cs.practice.test', 'cs.practice.test.write', 'Write a check that fails when behavior changes.', 5),
    ('cs.pattern.observer', 'cs.pattern.observer.explain', 'Explain why pub/sub decouples producers from consumers.', 5),
    ('cs.pattern.observer', 'cs.pattern.observer.implement', 'Implement on/emit/unsubscribe with per-handler error isolation.', 5),
    ('cs.pattern.observer', 'cs.pattern.observer.diagnose', 'Diagnose missing delivery, duplicate handlers, and swallowed errors.', 5),
    ('cs.pattern.composition-root', 'cs.pattern.composition-root.build', 'Build a composition root that returns an explicit context.', 5),
    ('cs.pattern.composition-root', 'cs.pattern.composition-root.substitute', 'Substitute a dependency with a test double.', 5),
    ('cs.systems.feedback-loop', 'cs.systems.feedback-loop.explain', 'Explain how an outcome changes the next decision.', 5),
    ('cs.algorithms.topological-sort', 'cs.algorithms.topological-sort.run', 'Produce a valid dependency order for a DAG.', 5),
    ('cs.algorithms.topological-sort', 'cs.algorithms.topological-sort.detect-cycle', 'Detect a cycle that makes ordering impossible.', 5),
    ('business.strategy.five-forces', 'business.strategy.five-forces.apply', 'Apply the five forces to an industry.', 5),
    ('business.strategy.five-forces', 'business.strategy.five-forces.critique', 'Name what the framework does not explain.', 5),
    ('business.strategy.value-innovation', 'business.strategy.value-innovation.apply', 'Apply eliminate, reduce, raise, and create to a market.', 5),
    ('business.strategy.value-innovation', 'business.strategy.value-innovation.compare', 'Compare value innovation with Porter''s trade-off.', 5)
)
insert into learning.concept_skills (concept_id, slug, statement, max_level)
select c.id, s.slug, s.statement, s.max_level
from skills s
join learning.concepts c on c.slug = s.concept_slug
on conflict (concept_id, slug) do update set
  statement = excluded.statement,
  max_level = excluded.max_level;

-- Global book excerpts. Lucent repo excerpts are org-scoped and are published by
-- the Lucent pipeline, not by this seed.
with expositions (
  concept_slug, source_slug, locator, raw_excerpt, framing, divergence_group
) as (
  values
    (
      'business.strategy.five-forces',
      'book:porter-competitive-strategy',
      'Ch. 1, p. 4',
      'Industry profitability is determined by five structural forces: rivalry among existing competitors, bargaining power of buyers, bargaining power of suppliers, threat of new entrants, and threat of substitute products.',
      'Porter: industry structure determines average profitability.',
      'strategy.cost-vs-value'
    ),
    (
      'business.strategy.value-innovation',
      'book:blue-ocean-strategy',
      'Ch. 1, p. 12',
      'Value innovation occurs only when companies align innovation with utility, price, and cost positions. By eliminating and reducing factors an industry competes on while raising and creating new value curves, firms break the cost-value trade-off.',
      'Blue Ocean: break the cost-value trade-off by redefining the market.',
      'strategy.cost-vs-value'
    )
)
insert into learning.concept_expositions (
  concept_id, source_id, org_id, locator, raw_excerpt, framing, divergence_group
)
select c.id, s.id, null, x.locator, x.raw_excerpt, x.framing, x.divergence_group
from expositions x
join learning.concepts c on c.slug = x.concept_slug
join learning.concept_sources s on s.slug = x.source_slug
on conflict (concept_id, source_id, locator) do update set
  raw_excerpt = excluded.raw_excerpt,
  framing = excluded.framing,
  divergence_group = excluded.divergence_group;
