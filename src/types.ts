/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export interface CronJob {
  id: string;
  name: string;
  command: string;
  schedule: string;
  description: string | null;
  slaTimeoutMs: number;
  retryPolicy: number;
  historicalAverageMs: number;
}

export interface JobRun {
  id: string;
  jobId: string;
  jobName: string;
  command: string;
  startTime: string; // ISO string
  endTime: string; // ISO string
  durationMs: number; // Precisely evaluated run lengths
  exitCode: number;
  status: 'success' | 'failed' | 'slow';
  stdout: string;
  stderr: string;
  triggerReason: 'cron' | 'manual' | 'cli';
  analysis?: string; // AI generated remediation details
  isAnomaly: boolean; // Runs > 3x historical average OR failed
  is_pending_analysis?: boolean;
}

export interface DashboardStats {
  totalJobs: number;
  totalRuns: number;
  successRate: number; // percentage
  slowRunsCount: number;
  failedRunsCount: number;
  averageDurationMs: number;
}
