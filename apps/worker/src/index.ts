import './websocket.js';
import type { JobRow } from '@workos/db';
import { createLlmProvider } from '@workos/llm';
import { config, db, sleep } from './env.js';
import { runScrapeJob } from './pipeline/run.js';
import { schedulerTick } from './pipeline/scheduler.js';

const HANDLED_TYPES = ['noop', 'scrape_profile', 'generate_artifact'];

let running = true;
let schedulerTimer: NodeJS.Timeout | null = null;

function shutdown(signal: string) {
  console.log(`[worker] ${signal} received, finishing current job then exiting`);
  running = false;
  if (schedulerTimer) clearInterval(schedulerTimer);
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

async function handle(job: JobRow): Promise<void> {
  switch (job.type) {
    case 'noop': {
      console.log(`[worker] noop ${job.id}`, job.payload);
      return;
    }
    case 'scrape_profile': {
      const payload = (job.payload ?? {}) as Record<string, unknown>;
      const runId = typeof payload.runId === 'string' ? payload.runId : null;
      if (!runId) throw new Error('scrape_profile job is missing payload.runId');
      console.log(`[worker] scrape run ${runId} starting`);
      await runScrapeJob(runId);
      console.log(`[worker] scrape run ${runId} finished`);
      return;
    }
    case 'generate_artifact': {
      // Phase 3: build the context bundle, draft, audit claims, persist.
      const provider = createLlmProvider({ provider: 'deterministic' });
      const result = await provider.complete({
        system: 'Placeholder',
        messages: [{ role: 'user', content: JSON.stringify(job.payload) }],
        maxTokens: 256,
        task: 'generate_artifact',
        promptVersion: 'bootstrap.v1',
      });
      console.log(`[worker] generate_artifact fallback (${result.provider}), job ${job.id}`);
      return;
    }
    default:
      throw new Error(`Unknown job type: ${job.type}`);
  }
}

async function tick(): Promise<boolean> {
  const { data, error } = await db().rpc('claim_job', {
    p_worker: config.WORKER_ID,
    p_types: HANDLED_TYPES,
  });

  if (error) {
    console.error('[worker] claim failed', error.message);
    return false;
  }

  const job = (Array.isArray(data) ? data[0] : data) as JobRow | undefined;
  if (!job) return false;

  console.log(`[worker] claimed ${job.type} ${job.id} (attempt ${job.attempts})`);

  try {
    await handle(job);
    await db().rpc('finish_job', { p_id: job.id, p_status: 'completed', p_error: undefined });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    const shouldRetry = job.attempts < job.max_attempts;
    console.error(`[worker] job ${job.id} failed: ${message}`);

    if (shouldRetry) {
      await db()
        .schema('workos').from('jobs')
        .update({
          status: 'queued',
          run_after: new Date(Date.now() + Math.min(60_000, 2 ** job.attempts * 1000)).toISOString(),
          last_error: message,
          locked_by: null,
          locked_at: null,
        })
        .eq('id', job.id);
    } else {
      await db().rpc('finish_job', { p_id: job.id, p_status: 'failed', p_error: message });
    }
  }

  return true;
}

async function main() {
  console.log(`[worker] started as ${config.WORKER_ID}`);

  if (config.SCHEDULER_ENABLED) {
    if (config.WORKER_ONESHOT) {
      await schedulerTick();
      console.log('[worker] one-shot scheduler tick complete');
    } else {
      void schedulerTick();
      schedulerTimer = setInterval(() => {
        void schedulerTick();
      }, config.SCHEDULER_POLL_MS);
      console.log(`[worker] scheduler enabled (every ${config.SCHEDULER_POLL_MS}ms)`);
    }
  }

  if (config.WORKER_ONESHOT) {
    let idleSince = Date.now();
    while (running) {
      const worked = await tick();
      if (worked) {
        idleSince = Date.now();
        continue;
      }
      if (Date.now() - idleSince >= config.WORKER_IDLE_EXIT_MS) break;
      await sleep(config.WORKER_POLL_MS);
    }
    console.log('[worker] one-shot queue drained, exiting');
    return;
  }

  let idleTicks = 0;

  while (running) {
    const worked = await tick();
    idleTicks = worked ? 0 : idleTicks + 1;

    if (idleTicks > 0 && idleTicks % 20 === 0) {
      const { data, error } = await db().rpc('reap_stale_jobs', { p_stale_after: '15 minutes' });
      if (!error) console.log(`[worker] reaped ${data ?? 0} stale job(s)`);
    }

    if (!worked) await sleep(config.WORKER_POLL_MS);
  }

  console.log('[worker] stopped');
}

main().catch((error) => {
  console.error('[worker] fatal', error);
  process.exit(1);
});
