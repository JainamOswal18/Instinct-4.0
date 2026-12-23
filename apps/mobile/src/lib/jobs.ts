import { INSTALL_STEPS } from '@eaas/contract';
import type { Job } from './api';
import { sent, type Task } from './queue';

export const KIND = { survey: 'Site visit', install: 'Installation', service: 'Service visit' } as const;

/** What an engineer sees includes work still waiting on the phone. */
export function stateOf(job: Job, queue: Task[]) {
  const mine = queue.filter((t) => t.visitId === job.id && !t.problem);
  const all = [...mine, ...sent.filter((t) => t.visitId === job.id)];
  const steps = Math.max(job.data.steps?.length ?? 0, ...all.map((t) => (/\/steps\/(\d+)$/.exec(t.path) ? Number(t.path.split('/').at(-1)) + 1 : 0)));
  const finished = job.kind === 'install' ? steps === INSTALL_STEPS.length : all.some((t) => /\/(survey|finish)$/.test(t.path));
  return { steps, waiting: mine.length > 0, done: job.status === 'done' || finished };
}
