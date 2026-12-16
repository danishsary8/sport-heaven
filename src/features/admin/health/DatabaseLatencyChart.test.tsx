import { act, fireEvent, render, screen } from '@testing-library/react';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import type { SystemHealthMetricsResponse } from './health.gen';

const calls: {
  thresholdMs?: number;
  resolve: (data: SystemHealthMetricsResponse) => void;
}[] = [];

vi.mock('./api', () => ({
  fetchSystemHealthMetrics: (params: { thresholdMs?: number }) =>
    new Promise<SystemHealthMetricsResponse>((resolve) =>
      calls.push({ thresholdMs: params.thresholdMs, resolve }),
    ),
}));

const { DatabaseLatencyChart } = await import('./DatabaseLatencyChart');

beforeAll(() => {
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver;
});

function metrics(thresholdMs: number): SystemHealthMetricsResponse {
  return {
    service: 'api',
    engine: 'postgres',
    overallStatus: 'online',
    databaseStatus: 'connected',
    checkedAt: '2026-12-10T08:00:00Z',
    thresholdMs,
    alert: {
      severity: 'normal',
      isAlertActive: false,
      thresholdMs,
      latencyMs: 5,
      excessMs: 0,
      badgeLabel: 'OK',
      summaryMessage: 'OK',
    },
    pool: { total: 1, idle: 1, waiting: 0 },
    summary: {
      sampleCount: 0,
      connectedCount: 0,
      disconnectedCount: 0,
      currentMs: null,
      averageMs: null,
      minMs: null,
      maxMs: null,
      p95Ms: null,
      thresholdBreaches: 0,
      availabilityPercent: 100,
    },
    series: [],
  } as unknown as SystemHealthMetricsResponse;
}

describe('DatabaseLatencyChart', () => {
  it('ignores a slow answer for an old threshold that arrives after a newer one', async () => {
    const loaded = vi.fn();
    render(
      <DatabaseLatencyChart onMetricsLoaded={loaded} defaultPollSeconds={0} />,
    );
    expect(calls).toHaveLength(1);

    fireEvent.click(screen.getByRole('button', { name: '250ms' }));
    expect(calls).toHaveLength(2);
    expect(calls[1].thresholdMs).toBe(250);

    // The newer request answers first, then the stale one arrives late.
    await act(async () => calls[1].resolve(metrics(250)));
    await act(async () =>
      calls[0].resolve(metrics(calls[0].thresholdMs ?? 500)),
    );

    expect(loaded).toHaveBeenCalledTimes(1);
    expect(loaded).toHaveBeenLastCalledWith(
      expect.objectContaining({ thresholdMs: 250 }),
    );
  });
});
