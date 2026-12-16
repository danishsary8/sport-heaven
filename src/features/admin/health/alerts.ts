import {
  DEFAULT_LATENCY_ALERT_THRESHOLD_MS,
  evaluateLatencyAlert,
  sanitizeLatencyThresholdMs,
  type DatabaseConnectionStatus,
  type LatencyTrendPoint,
  type ServiceStatus,
} from './health.gen';

export const DEFAULT_CRITICAL_LATENCY_THRESHOLD_MS = 800;
export const MIN_CRITICAL_LATENCY_THRESHOLD_MS = 10;
export const MAX_CRITICAL_LATENCY_THRESHOLD_MS = 10_000;

export type ChartPointLatencyTier = 'nominal' | 'warning' | 'critical';

export function sanitizeCriticalLatencyThresholdMs(
  rawValue: number | string | null | undefined,
  fallback = DEFAULT_CRITICAL_LATENCY_THRESHOLD_MS,
): number {
  return sanitizeLatencyThresholdMs(rawValue, fallback);
}

/**
 * Returns true when a numeric latency reading strictly exceeds the configured
 * Critical Latency threshold (ms).
 */
export function isCriticalLatency(
  latencyMs: number | null | undefined,
  criticalThresholdMs = DEFAULT_CRITICAL_LATENCY_THRESHOLD_MS,
): boolean {
  if (latencyMs === null || latencyMs === undefined || !Number.isFinite(latencyMs)) {
    return false;
  }
  const safeCritical = sanitizeCriticalLatencyThresholdMs(criticalThresholdMs);
  return Math.round(latencyMs) > safeCritical;
}

/**
 * Classifies a single chart data point against both the standard Alert/Warning
 * threshold and the admin-configured Critical Latency threshold. Critical always
 * takes visual precedence over Warning when both are exceeded.
 */
export function classifyChartPointLatencyTier(
  latencyMs: number | null | undefined,
  warningThresholdMs = DEFAULT_LATENCY_ALERT_THRESHOLD_MS,
  criticalThresholdMs = DEFAULT_CRITICAL_LATENCY_THRESHOLD_MS,
): ChartPointLatencyTier {
  if (latencyMs === null || latencyMs === undefined || !Number.isFinite(latencyMs)) {
    return 'nominal';
  }
  if (isCriticalLatency(latencyMs, criticalThresholdMs)) {
    return 'critical';
  }
  const safeWarning = sanitizeLatencyThresholdMs(warningThresholdMs);
  if (Math.round(latencyMs) > safeWarning) {
    return 'warning';
  }
  return 'nominal';
}

export function countCriticalLatencyPoints(
  latencies: readonly (number | null | undefined)[],
  criticalThresholdMs = DEFAULT_CRITICAL_LATENCY_THRESHOLD_MS,
): number {
  const safeCritical = sanitizeCriticalLatencyThresholdMs(criticalThresholdMs);
  return latencies.filter((ms) => isCriticalLatency(ms, safeCritical)).length;
}

export type SystemHealthAlertType =
  | 'latency'
  | 'downtime'
  | 'connectionFailure';

export interface SystemHealthAlertPreferences {
  latency: boolean;
  downtime: boolean;
  connectionFailure: boolean;
}

export const DEFAULT_HEALTH_ALERT_PREFERENCES: SystemHealthAlertPreferences = {
  latency: true,
  downtime: true,
  connectionFailure: true,
};

export interface HealthAlertChannelMeta {
  key: SystemHealthAlertType;
  label: string;
  shortLabel: string;
  description: string;
}

export const HEALTH_ALERT_CHANNELS: readonly HealthAlertChannelMeta[] = [
  {
    key: 'latency',
    label: 'Latency Alerts',
    shortLabel: 'Latency',
    description: 'High-latency banner & toast when query latency exceeds limit',
  },
  {
    key: 'downtime',
    label: 'Downtime Alerts',
    shortLabel: 'Downtime',
    description: 'Service degradation or SLA availability drops below 99.9%',
  },
  {
    key: 'connectionFailure',
    label: 'Connection Failure',
    shortLabel: 'Connection Failure',
    description: 'Cloud SQL disconnects or unreachable health API endpoints',
  },
] as const;

export function sanitizeHealthAlertPreferences(
  raw: unknown,
  fallback: SystemHealthAlertPreferences = DEFAULT_HEALTH_ALERT_PREFERENCES,
): SystemHealthAlertPreferences {
  if (!raw || typeof raw !== 'object') {
    return { ...fallback };
  }
  const obj = raw as Record<string, unknown>;
  return {
    latency:
      typeof obj.latency === 'boolean' ? obj.latency : fallback.latency,
    downtime:
      typeof obj.downtime === 'boolean' ? obj.downtime : fallback.downtime,
    connectionFailure:
      typeof obj.connectionFailure === 'boolean'
        ? obj.connectionFailure
        : fallback.connectionFailure,
  };
}

export function countEnabledAlertPreferences(
  prefs: SystemHealthAlertPreferences,
): number {
  return (
    (prefs.latency ? 1 : 0) +
    (prefs.downtime ? 1 : 0) +
    (prefs.connectionFailure ? 1 : 0)
  );
}

export interface ActiveSystemHealthAlert {
  type: SystemHealthAlertType;
  severity: 'warning' | 'critical';
  title: string;
  message: string;
  badgeText: string;
}

export interface EvaluateSystemHealthAlertsInput {
  overallStatus?: ServiceStatus;
  databaseStatus?: DatabaseConnectionStatus;
  latencyMs?: number | null;
  latencyThresholdMs?: number;
  availabilityPercent?: number;
  endpointError?: string | null;
}

export interface EvaluatedSystemHealthAlerts {
  activeAlerts: ActiveSystemHealthAlert[];
  suppressedTypes: SystemHealthAlertType[];
}

export const SLA_AVAILABILITY_ALERT_FLOOR_PERCENT = 99.9;

/**
 * Evaluates all current health signals (latency, downtime/SLA, connection
 * failure) and partitions them into active alerts vs. admin-muted alert types.
 */
export function evaluateSystemHealthAlerts(
  input: EvaluateSystemHealthAlertsInput,
  preferences: SystemHealthAlertPreferences = DEFAULT_HEALTH_ALERT_PREFERENCES,
): EvaluatedSystemHealthAlerts {
  const candidates: ActiveSystemHealthAlert[] = [];

  // 1. Connection Failure (DB disconnected or health endpoint unreachable)
  const hasEndpointError = Boolean(input.endpointError && input.endpointError.trim());
  const isDbDisconnected = input.databaseStatus === 'disconnected';
  if (hasEndpointError || isDbDisconnected) {
    candidates.push({
      type: 'connectionFailure',
      severity: 'critical',
      title: hasEndpointError
        ? 'Health Endpoint Unreachable'
        : 'Cloud SQL Connection Failure',
      message: hasEndpointError
        ? (input.endpointError as string)
        : 'Cloud SQL PostgreSQL instance is disconnected and not responding to live probes.',
      badgeText: hasEndpointError ? 'API Unreachable' : 'DB Disconnected',
    });
  }

  // 2. Downtime / Availability Degradation
  const isDegradedService =
    input.overallStatus !== undefined && input.overallStatus !== 'operational';
  const hasLowAvailability =
    typeof input.availabilityPercent === 'number' &&
    Number.isFinite(input.availabilityPercent) &&
    input.availabilityPercent < SLA_AVAILABILITY_ALERT_FLOOR_PERCENT;
  if (isDegradedService || hasLowAvailability) {
    const availText =
      typeof input.availabilityPercent === 'number' &&
      Number.isFinite(input.availabilityPercent)
        ? `${input.availabilityPercent.toFixed(1)}%`
        : 'Degraded';
    candidates.push({
      type: 'downtime',
      severity: 'critical',
      title: isDegradedService
        ? 'Service Downtime Detected'
        : 'Availability Below 99.9% SLA',
      message: isDegradedService
        ? `System health status is currently ${input.overallStatus} with ${availText} observed availability.`
        : `Observed service availability (${availText}) dropped below the ${SLA_AVAILABILITY_ALERT_FLOOR_PERCENT}% SLA target.`,
      badgeText: `Availability ${availText}`,
    });
  }

  // 3. Latency Threshold Exceeded (only when DB is connected)
  if (!isDbDisconnected && input.latencyMs !== undefined && input.latencyMs !== null) {
    const latencyEval = evaluateLatencyAlert(
      input.latencyMs,
      input.latencyThresholdMs ?? DEFAULT_LATENCY_ALERT_THRESHOLD_MS,
      'connected',
    );
    if (latencyEval.severity === 'high-latency') {
      candidates.push({
        type: 'latency',
        severity: 'warning',
        title: 'Latency Threshold Exceeded',
        message: latencyEval.summaryMessage,
        badgeText: `+${latencyEval.excessMs} ms over ${latencyEval.thresholdMs} ms`,
      });
    }
  }

  const activeAlerts: ActiveSystemHealthAlert[] = [];
  const suppressedTypes: SystemHealthAlertType[] = [];

  for (const alert of candidates) {
    if (preferences[alert.type]) {
      activeAlerts.push(alert);
    } else {
      suppressedTypes.push(alert.type);
    }
  }

  return { activeAlerts, suppressedTypes };
}

export const DEFAULT_ANOMALY_STD_MULTIPLIER = 1.5;
export const MIN_ANOMALY_STD_MULTIPLIER = 1.0;
export const MAX_ANOMALY_STD_MULTIPLIER = 4.0;
export const ANOMALY_SENSITIVITY_PRESETS = [1.5, 2, 2.5] as const;

export interface LatencyAnomalyStats {
  sampleCount: number;
  meanMs: number | null;
  stdDevMs: number | null;
  upperFenceMs: number | null;
  multiplier: number;
  anomalyCount: number;
  hasEnoughSamples: boolean;
}

export interface LatencyTrendPointWithAnomaly extends LatencyTrendPoint {
  isAnomaly: boolean;
  zScore: number | null;
}

export function sanitizeAnomalyMultiplier(
  rawValue: number | string | null | undefined,
  fallback = DEFAULT_ANOMALY_STD_MULTIPLIER,
): number {
  const safeFallback = Math.min(
    MAX_ANOMALY_STD_MULTIPLIER,
    Math.max(MIN_ANOMALY_STD_MULTIPLIER, Number(fallback.toFixed(2))),
  );
  if (rawValue === null || rawValue === undefined || rawValue === '') {
    return safeFallback;
  }
  const parsed =
    typeof rawValue === 'number' ? rawValue : Number(String(rawValue).trim());
  if (!Number.isFinite(parsed)) {
    return safeFallback;
  }
  return Math.min(
    MAX_ANOMALY_STD_MULTIPLIER,
    Math.max(MIN_ANOMALY_STD_MULTIPLIER, Number(parsed.toFixed(2))),
  );
}

/**
 * Applies a standard-deviation statistical heuristic (latency > mean + k * σ)
 * across connected latency samples to flag latency spikes for Recharts highlighting.
 * Requires at least 3 connected samples and non-zero dispersion (σ > 0) to avoid false alarms.
 */
export function detectLatencyAnomalies(
  series: readonly LatencyTrendPoint[],
  multiplier = DEFAULT_ANOMALY_STD_MULTIPLIER,
): {
  stats: LatencyAnomalyStats;
  points: LatencyTrendPointWithAnomaly[];
} {
  const safeMultiplier = sanitizeAnomalyMultiplier(multiplier);
  const validLatencies = series
    .filter(
      (pt) =>
        pt.databaseStatus === 'connected' &&
        pt.latencyMs !== null &&
        Number.isFinite(pt.latencyMs),
    )
    .map((pt) => Math.max(0, Math.round(pt.latencyMs as number)));

  const sampleCount = validLatencies.length;
  const hasEnoughSamples = sampleCount >= 3;

  if (sampleCount === 0) {
    return {
      stats: {
        sampleCount: 0,
        meanMs: null,
        stdDevMs: null,
        upperFenceMs: null,
        multiplier: safeMultiplier,
        anomalyCount: 0,
        hasEnoughSamples: false,
      },
      points: series.map((pt) => ({
        ...pt,
        isAnomaly: false,
        zScore: null,
      })),
    };
  }

  const mean =
    validLatencies.reduce((sum, val) => sum + val, 0) / sampleCount;
  const variance =
    validLatencies.reduce((sum, val) => sum + (val - mean) ** 2, 0) /
    sampleCount;
  const stdDev = Math.sqrt(variance);
  const upperFence = mean + safeMultiplier * stdDev;

  let anomalyCount = 0;
  const points: LatencyTrendPointWithAnomaly[] = series.map((pt) => {
    const isConnected =
      pt.databaseStatus === 'connected' &&
      pt.latencyMs !== null &&
      Number.isFinite(pt.latencyMs);
    if (!isConnected || !hasEnoughSamples || stdDev <= 0) {
      return {
        ...pt,
        isAnomaly: false,
        zScore: isConnected && stdDev === 0 ? 0 : null,
      };
    }

    const latency = Math.max(0, Math.round(pt.latencyMs as number));
    const zScore = Number(((latency - mean) / stdDev).toFixed(2));
    const isAnomaly = latency > upperFence;
    if (isAnomaly) {
      anomalyCount += 1;
    }

    return {
      ...pt,
      isAnomaly,
      zScore,
    };
  });

  return {
    stats: {
      sampleCount,
      meanMs: Math.round(mean),
      stdDevMs: Number(stdDev.toFixed(1)),
      upperFenceMs: hasEnoughSamples ? Math.round(upperFence) : null,
      multiplier: safeMultiplier,
      anomalyCount,
      hasEnoughSamples,
    },
    points,
  };
}
