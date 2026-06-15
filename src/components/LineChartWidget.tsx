/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState } from 'react';
import { 
  ResponsiveContainer, 
  LineChart, 
  Line, 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip, 
  ReferenceLine, 
  Legend,
  Dot
} from 'recharts';
import { Clock, Sliders, Check, AlertCircle } from 'lucide-react';
import { CronJob, JobRun } from '../types';

interface LineChartWidgetProps {
  selectedJob: CronJob | null;
  jobs: CronJob[];
  runs: JobRun[];
  onSelectJob: (job: CronJob | null) => void;
}

export default function LineChartWidget({ selectedJob, jobs, runs, onSelectJob }: LineChartWidgetProps) {
  // Filter runs based on active selection
  const filteredRuns = runs
    .filter(r => !selectedJob || r.jobId === selectedJob.id)
    .sort((a, b) => new Date(a.startTime).getTime() - new Date(b.startTime).getTime());

  // Format data for Recharts
  const chartData = filteredRuns.map((run, idx) => ({
    index: idx + 1,
    id: run.id,
    name: run.jobName,
    shortName: run.jobName.substring(0, 15) + "...",
    duration: run.durationMs,
    startTimeFormatted: new Date(run.startTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
    dateFormatted: new Date(run.startTime).toLocaleDateString([], { month: 'short', day: 'numeric' }),
    status: run.status,
    exitCode: run.exitCode,
  }));

  const chartTitle = selectedJob 
    ? `Performance Timeline: ${selectedJob.name}` 
    : "System-Wide Performance Timeline";

  // Customize tooltip renderer for high precision milliseconds
  const CustomTooltip = ({ active, payload }: any) => {
    if (active && payload && payload.length) {
      const data = payload[0].payload;
      return (
        <div className="bg-slate-900 text-white p-3 rounded-lg border border-slate-800 shadow-xl text-xs font-sans">
          <p className="font-semibold text-slate-200 mb-1">{data.name}</p>
          <div className="grid grid-cols-2 gap-x-4 gap-y-1">
            <span className="text-slate-400">Timestamp:</span>
            <span className="text-right font-mono">{data.dateFormatted} {data.startTimeFormatted}</span>
            <span className="text-slate-400">Duration:</span>
            <span className="text-right font-mono text-amber-300 font-bold">{data.duration.toFixed(2)} ms</span>
            <span className="text-slate-400">Status:</span>
            <span className={`text-right font-semibold capitalize ${
              data.status === 'success' ? 'text-emerald-400' : data.status === 'slow' ? 'text-amber-400' : 'text-rose-400'
            }`}>
              {data.status === 'failed' ? `failed (code ${data.exitCode})` : data.status}
            </span>
          </div>
        </div>
      );
    }
    return null;
  };

  return (
    <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm flex flex-col gap-6">
      {/* Header with selector */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="p-2 bg-slate-100 rounded-xl text-slate-700">
            <Clock className="w-5 h-5 animate-pulse" />
          </div>
          <div>
            <h2 className="text-lg font-bold font-display text-slate-900 leading-tight">
              {chartTitle}
            </h2>
            <p className="text-xs text-slate-500 font-sans mt-0.5">
              Isolate cron execution delta graphs and monitor delay tolerances
            </p>
          </div>
        </div>

        {/* Dropdown filter */}
        <div className="flex items-center gap-2">
          <span className="text-xs font-medium text-slate-500 flex items-center gap-1">
            <Sliders className="w-3.5 h-3.5" /> Isolate Processes:
          </span>
          <select
            id="job-isolate-selector"
            className="text-xs bg-slate-50 border border-slate-200 rounded-lg py-1.5 px-3 font-medium text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500 hover:bg-slate-100 transition-colors"
            value={selectedJob ? selectedJob.id : "_all_"}
            onChange={(e) => {
              const val = e.target.value;
              if (val === "_all_") {
                onSelectJob(null);
              } else {
                const found = jobs.find(j => j.id === val);
                if (found) onSelectJob(found);
              }
            }}
          >
            <option value="_all_">System-Wide (All Logs)</option>
            {jobs.map((j) => (
              <option key={j.id} value={j.id}>
                {j.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Chart Canvas */}
      <div className="h-64 sm:h-80 w-full relative">
        {chartData.length === 0 ? (
          <div className="absolute inset-0 flex flex-col items-center justify-center border-2 border-dashed border-slate-100 bg-slate-50/50 rounded-xl p-8 text-center">
            <AlertCircle className="w-8 h-8 text-slate-400 mb-2" />
            <p className="text-sm font-medium text-slate-600">No histories logged</p>
            <p className="text-xs text-slate-400 mt-1">
              Trigger a manual job below to start populating baseline metrics isomorphically
            </p>
          </div>
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <LineChart
              data={chartData}
              margin={{ top: 10, right: 20, left: -20, bottom: 5 }}
            >
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
              <XAxis 
                dataKey="index" 
                tick={{ fill: '#64748b', fontSize: 10, fontFamily: 'monospace' }}
                tickLine={false}
              />
              <YAxis 
                tick={{ fill: '#64748b', fontSize: 10, fontFamily: 'monospace' }}
                tickFormatter={(value) => `${value} ms`}
                tickLine={false}
                axisLine={false}
              />
              <Tooltip content={<CustomTooltip />} />
              
              {/* Reference line for baseline historical average */}
              {selectedJob && (
                <ReferenceLine 
                  y={selectedJob.historicalAverageMs} 
                  stroke="#94a3b8" 
                  strokeDasharray="4 4"
                  label={{ 
                    value: `Baseline Average: ${selectedJob.historicalAverageMs} ms`, 
                    position: 'top', 
                    fill: '#475569',
                    fontSize: 9,
                    fontFamily: 'monospace'
                  }} 
                />
              )}

              <Line
                type="monotone"
                dataKey="duration"
                stroke="#2563eb"
                strokeWidth={2.5}
                activeDot={{ r: 6 }}
                dot={(props: any) => {
                  const { cx, cy, payload } = props;
                  // Color dot based on status
                  let fill = "#2563eb";
                  let stroke = "#dbeafe";
                  if (payload.status === "failed") {
                    fill = "#f43f5e";
                    stroke = "#ffe4e6";
                  } else if (payload.status === "slow") {
                    fill = "#d97706";
                    stroke = "#fef3c7";
                  }
                  return (
                    <circle 
                      cx={cx} 
                      cy={cy} 
                      r={4} 
                      fill={fill} 
                      stroke={stroke} 
                      strokeWidth={1.5}
                      key={`dot-${payload.id}`}
                    />
                  );
                }}
              />
            </LineChart>
          </ResponsiveContainer>
        )}
      </div>

      {/* Threshold indicator keys */}
      {chartData.length > 0 && (
        <div className="flex flex-wrap items-center justify-center gap-x-6 gap-y-2 border-t border-slate-100 pt-4 text-xs select-none">
          <div className="flex items-center gap-1.5 font-sans font-medium text-slate-600">
            <span className="w-2.5 h-2.5 rounded-full bg-blue-600"></span> Standard Execution
          </div>
          <div className="flex items-center gap-1.5 font-sans font-medium text-slate-600">
            <span className="w-2.5 h-2.5 rounded-full bg-amber-600"></span> Anomaly Overrun (&gt;3x baseline)
          </div>
          <div className="flex items-center gap-1.5 font-sans font-medium text-slate-600">
            <span className="w-2.5 h-2.5 rounded-full bg-rose-600"></span> Subprocess Crash Failure
          </div>
          {selectedJob && (
            <div className="flex items-center gap-1.5 font-sans font-medium text-slate-600 font-mono">
              <span className="border-t border-slate-500 border-dashed w-6 h-0.5 inline-block"></span> Baseline Mean
            </div>
          )}
        </div>
      )}
    </div>
  );
}
