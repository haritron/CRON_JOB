import { useState, useEffect, useRef } from "react";
import {
  Activity,
  Clock,
  HelpCircle,
  Shield,
  Moon,
  Sun,
  Lock,
  User,
  LogOut,
  RotateCw
} from "lucide-react";
import { CronJob, JobRun } from "./types";
import StatsGrid from "./components/StatsGrid";
import JobCardList from "./components/JobCardList";
import JobManagerForm from "./components/JobManagerForm";
import LineChartWidget from "./components/LineChartWidget";
import RunDetailsModal from "./components/RunDetailsModal";
import UserGuideModal from "./components/UserGuideModal";

interface SreAgent {
  agentId: string;
  hostname: string;
  ipAddress: string;
  status: string;
  timestamp: string;
  cpuUsage: number;
  memUsage: number;
}

export default function App() {
  // Authentication & session state
  const [token, setToken] = useState<string | null>(() => {
    const stored = localStorage.getItem("jwt_token");
    if (!stored || stored === "null" || stored === "undefined") {
      return null;
    }
    return stored;
  });
  const [user, setUser] = useState<any>(() => {
    const stored = localStorage.getItem("user_info");
    if (!stored || stored === "null" || stored === "undefined") {
      return null;
    }
    try {
      return JSON.parse(stored);
    } catch {
      return null;
    }
  });
  const [emailInput, setEmailInput] = useState("");
  const [passwordInput, setPasswordInput] = useState("");
  const [tenantInput, setTenantInput] = useState("Default Organization");
  const [isRegistering, setIsRegistering] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  // System states
  const [jobs, setJobs] = useState<CronJob[]>([]);
  const [runs, setRuns] = useState<JobRun[]>([]);
  const [agents, setAgents] = useState<Record<string, SreAgent>>({});
  const [darkMode, setDarkMode] = useState(true);

  // Selection & Modal states
  const [selectedJob, setSelectedJob] = useState<CronJob | null>(null);
  const [selectedRun, setSelectedRun] = useState<JobRun | null>(null);
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [isGuideOpen, setIsGuideOpen] = useState(false);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);

  // WebSocket Ref
  const wsRef = useRef<WebSocket | null>(null);

  // Global SRE Time UTC
  const [currentTimeUTC, setCurrentTimeUTC] = useState("");

  // Load telemetry data
  const loadTelemetry = async () => {
    if (!token) return;
    setIsRefreshing(true);
    try {
      const headers = { Authorization: `Bearer ${token}` };
      const [jobsRes, runsRes] = await Promise.all([
        fetch("/api/jobs", { headers }),
        fetch("/api/runs", { headers })
      ]);

      if (jobsRes.status === 401 || runsRes.status === 401) {
        console.warn("[UI] Session expired. Logging out.");
        handleLogout();
        return;
      }

      if (jobsRes.ok && runsRes.ok) {
        setJobs(await jobsRes.json());
        setRuns(await runsRes.json());
      }
    } catch (err) {
      console.error("[UI] Error loading telemetry data:", err);
    } finally {
      setIsRefreshing(false);
    }
  };

  // Login handler
  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    try {
      const endpoint = isRegistering ? "/api/auth/register" : "/api/auth/login";
      const body = isRegistering 
        ? { email: emailInput, password: passwordInput, tenantName: tenantInput }
        : { email: emailInput, password: passwordInput };

      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body)
      });

      if (!res.ok) {
        const errData = await res.json();
        setAuthError(errData.error || "Authentication failed.");
        return;
      }

      if (isRegistering) {
        alert("Registration successful! Please login.");
        setIsRegistering(false);
        return;
      }

      const data = await res.json();
      localStorage.setItem("jwt_token", data.accessToken);
      localStorage.setItem("user_info", JSON.stringify(data.user));
      setToken(data.accessToken);
      setUser(data.user);
    } catch (err) {
      setAuthError("Network exception occurred. Ensure database server is online.");
    }
  };

  // Logout handler
  const handleLogout = () => {
    localStorage.removeItem("jwt_token");
    localStorage.removeItem("user_info");
    setToken(null);
    setUser(null);
    setSelectedJob(null);
    setSelectedRun(null);
    if (wsRef.current) wsRef.current.close();
  };

  // Trigger manual execution
  const triggerJob = async (jobId: string) => {
    try {
      const res = await fetch(`/api/jobs/${jobId}/trigger`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.status === 401) {
        handleLogout();
        return;
      }
      if (res.ok) {
        const data = await res.json();
        alert(`Temporal workflow started. Workflow ID: ${data.workflowId}`);
        loadTelemetry();
      } else {
        alert("Action forbidden or execution failed.");
      }
    } catch (err) {
      alert("Temporal engine communication timeout.");
    }
  };

  // Delete configuration
  const deleteJob = async (jobId: string) => {
    if (!confirm("Are you sure you want to delete this cron definition?")) return;
    try {
      const res = await fetch(`/api/jobs/${jobId}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.status === 401) {
        handleLogout();
        return;
      }
      if (res.ok) {
        loadTelemetry();
      } else {
        alert("Action forbidden: admin privileges required.");
      }
    } catch (err) {
      alert("Delete operation locked.");
    }
  };

  // Connect WebSockets
  useEffect(() => {
    if (!token) return;

    loadTelemetry();

    // Setup live UTC aligned clock
    const updateTime = () => {
      const now = new Date();
      setCurrentTimeUTC(now.toISOString().replace("T", " ").substring(0, 19) + " UTC");
    };
    updateTime();
    const interval = setInterval(updateTime, 1000);

    // Init WebSocket connection
    const proto = window.location.protocol === "https:" ? "wss" : "ws";
    const wsUrl = `${proto}://${window.location.host}/ws`;
    const ws = new WebSocket(wsUrl);
    wsRef.current = ws;

    ws.onopen = () => {
      console.info("[WS UI] WebSocket stream connection online.");
    };

    ws.onmessage = (event) => {
      const frame = JSON.parse(event.data);
      const { channel, data } = frame;

      if (channel === "agent:heartbeat") {
        setAgents((prev) => ({
          ...prev,
          [data.agentId]: data
        }));
      }

      if (channel === "cron:run:update") {
        loadTelemetry();
      }
    };

    ws.onclose = () => {
      console.warn("[WS UI] WebSocket connection offline. Reconnecting in 5s...");
    };

    return () => {
      clearInterval(interval);
      if (ws) ws.close();
    };
  }, [token]);

  // Compute stats aggregates locally
  const totalExecutionsCount = runs.length;
  const errorExecutionsCount = runs.filter((r) => r.exitCode !== 0).length;
  const successRate = totalExecutionsCount > 0 ? ((totalExecutionsCount - errorExecutionsCount) / totalExecutionsCount) * 100 : 100.0;
  const slowRunsCount = runs.filter((r) => r.status === "slow").length;
  
  const totalDuration = runs.reduce((acc, r) => acc + (r.durationMs || 0), 0);
  const averageDurationMs = runs.length > 0 ? totalDuration / runs.length : 0;

  const stats = {
    totalJobs: jobs.length,
    totalRuns: totalExecutionsCount,
    successRate: Math.round(successRate * 10) / 10,
    slowRunsCount,
    failedRunsCount: errorExecutionsCount,
    averageDurationMs: Math.round(averageDurationMs * 10) / 10,
  };

  if (!token) {
    // Elegant Secure Login View
    return (
      <div className={`min-h-screen flex items-center justify-center font-sans ${darkMode ? "bg-slate-950 text-white" : "bg-slate-50 text-slate-900"}`}>
        <div className="max-w-md w-full p-8 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/50 shadow-2xl">
          <div className="flex justify-between items-center mb-6">
            <h2 className="text-xl font-bold flex items-center gap-2 font-display dark:text-white text-slate-900">
              <Shield className="w-5 h-5 text-emerald-500" />
              SRE Observability Portal
            </h2>
            <button onClick={() => setDarkMode(!darkMode)} className="p-2 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-400 hover:text-slate-600 dark:hover:text-white cursor-pointer">
              {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>

          <form onSubmit={handleLogin} className="flex flex-col gap-4">
            {isRegistering && (
              <div>
                <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Organization Name</label>
                <input
                  type="text"
                  value={tenantInput}
                  onChange={(e) => setTenantInput(e.target.value)}
                  className="w-full mt-1 p-2.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white outline-none focus:border-emerald-500 transition-colors text-xs"
                  required
                />
              </div>
            )}

            <div>
              <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Government Email</label>
              <input
                type="email"
                value={emailInput}
                onChange={(e) => setEmailInput(e.target.value)}
                className="w-full mt-1 p-2.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white outline-none focus:border-emerald-500 transition-colors text-xs"
                required
              />
            </div>

            <div>
              <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Security Passphrase</label>
              <input
                type="password"
                value={passwordInput}
                onChange={(e) => setPasswordInput(e.target.value)}
                className="w-full mt-1 p-2.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white outline-none focus:border-emerald-500 transition-colors text-xs"
                required
              />
            </div>

            {authError && (
              <div className="bg-rose-500/10 border border-rose-500/20 text-rose-500 dark:text-rose-400 p-3 rounded-xl text-xs flex items-start gap-2 mt-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <div>
                  <span className="font-bold">Access Denied:</span> {authError}
                </div>
              </div>
            )}

            <button type="submit" className="w-full p-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold transition-colors mt-2 cursor-pointer flex items-center justify-center gap-2 text-xs">
              <Lock className="w-4 h-4" />
              {isRegistering ? "Register SRE Account" : "Access Console"}
            </button>
          </form>

          <div className="mt-4 text-center">
            <button onClick={() => setIsRegistering(!isRegistering)} className="text-xs text-slate-400 hover:text-slate-600 dark:hover:text-white underline cursor-pointer">
              {isRegistering ? "Already have account? Login" : "Need registration? Register Organization"}
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className={`min-h-screen flex flex-col font-sans transition-colors duration-200 ${
      darkMode ? "bg-slate-950 text-slate-100" : "bg-slate-50 text-slate-800"
    }`}>
      {/* Header bar */}
      <header className={`border-b sticky top-0 z-40 transition-colors duration-200 ${
        darkMode ? "border-slate-800 bg-slate-900/40 backdrop-blur-md" : "border-slate-200 bg-white/80 backdrop-blur-md"
      }`}>
        <div className="max-w-7xl mx-auto px-6 py-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="bg-emerald-500 text-slate-950 p-2.5 rounded-2xl shadow-md">
              <Activity className="w-6 h-6 animate-pulse" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className={`text-lg font-black tracking-tight ${darkMode ? "text-white" : "text-slate-900"}`}>
                  Cron-Job Observability Engine
                </h1>
                <span className="bg-emerald-500/10 text-emerald-500 dark:text-emerald-400 text-[10px] font-bold border border-emerald-500/20 rounded-full px-2 py-0.5 uppercase tracking-wide flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 dark:bg-emerald-400 animate-ping"></span>
                  SRE Online
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 font-sans">
                Zero-Trust Secure Task Harness & Real-Time Observability
              </p>
            </div>
          </div>

          <div className="flex items-center flex-wrap gap-3">
            {/* Sync/Refresh button */}
            <button
              onClick={loadTelemetry}
              disabled={isRefreshing}
              className={`p-2 rounded-lg border flex items-center gap-1.5 text-xs font-semibold cursor-pointer transition-all ${
                darkMode
                  ? "bg-slate-900 border-slate-800 text-slate-300 hover:text-white"
                  : "bg-white border-slate-200 text-slate-600 hover:text-slate-950 hover:bg-slate-50"
              }`}
              title="Synchronize UI with database logs"
            >
              <RotateCw className={`w-3.5 h-3.5 ${isRefreshing ? "animate-spin text-emerald-400" : ""}`} />
              <span className="hidden sm:inline">Sync</span>
            </button>

            {/* Beginner's Guide button */}
            <button
              onClick={() => setIsGuideOpen(true)}
              className={`p-2 rounded-lg border flex items-center gap-1.5 text-xs font-semibold cursor-pointer transition-all ${
                darkMode
                  ? "bg-slate-900 border-slate-800 text-slate-300 hover:text-white"
                  : "bg-white border-slate-200 text-slate-600 hover:text-slate-950 hover:bg-slate-50"
              }`}
            >
              <HelpCircle className="w-3.5 h-3.5 text-blue-500" />
              <span className="hidden sm:inline">Guide</span>
            </button>

            {/* UTC Clock */}
            <div className={`border py-1.5 px-3 rounded-lg flex items-center gap-2 font-mono text-[11px] select-none ${
              darkMode ? "bg-slate-900 border-slate-800 text-slate-300" : "bg-white border-slate-200 text-slate-600"
            }`}>
              <Clock className="w-3.5 h-3.5 text-slate-400" />
              <span>{currentTimeUTC}</span>
            </div>

            {/* User credentials */}
            <div className={`border py-1.5 px-3 rounded-lg flex items-center gap-1.5 text-xs select-none ${
              darkMode ? "bg-slate-900 border-slate-800 text-slate-300" : "bg-white border-slate-200 text-slate-600"
            }`}>
              <User className="w-3.5 h-3.5 text-emerald-500" />
              <span>{user?.email}</span>
            </div>

            <button onClick={() => setDarkMode(!darkMode)} className={`p-2 rounded-lg border cursor-pointer ${
              darkMode ? "bg-slate-900 border-slate-800 text-slate-300 hover:text-white" : "bg-white border-slate-200 text-slate-600 hover:text-slate-900"
            }`}>
              {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            <button onClick={handleLogout} className="p-2 rounded-lg bg-rose-950/20 dark:bg-rose-950/20 border border-rose-900/30 text-rose-500 hover:text-rose-600 cursor-pointer flex items-center gap-1.5 text-xs font-bold">
              <LogOut className="w-4 h-4" />
              <span className="hidden sm:inline">Logout</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content Layout */}
      <main className="flex-1 max-w-7xl w-full mx-auto p-6 flex flex-col gap-6">
        {/* KPI stats section */}
        <StatsGrid stats={stats} />

        {/* Dashboard Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Side: Graphs and Logs */}
          <div className="lg:col-span-8 flex flex-col gap-6">
            <LineChartWidget
              selectedJob={selectedJob}
              jobs={jobs}
              runs={runs}
              onSelectJob={setSelectedJob}
            />

            {/* Logs Logbook Table */}
            <div className={`border rounded-2xl p-6 shadow-sm ${
              darkMode ? "bg-slate-900/40 border-slate-800" : "bg-white border-slate-200"
            }`}>
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h3 className={`text-sm font-bold uppercase tracking-wider font-display ${darkMode ? "text-white" : "text-slate-900"}`}>
                    Chronological Process Logbook Registry
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Real-time telemetry and stdout/stderr stream inspectors
                  </p>
                </div>
              </div>

              <div className="overflow-x-auto max-h-[380px] overflow-y-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className={`border-b text-slate-500 font-bold uppercase tracking-wider ${
                      darkMode ? "border-slate-800" : "border-slate-200"
                    }`}>
                      <th className="py-3 px-4">Process Name & Command</th>
                      <th className="py-3 px-4">Start ISO Timing</th>
                      <th className="py-3 px-4 text-right">Monotonic Delta</th>
                      <th className="py-3 px-4 text-center">Subprocess Returns</th>
                      <th className="py-3 px-4 text-center">Status</th>
                      <th className="py-3 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className={`divide-y ${darkMode ? "divide-slate-800" : "divide-slate-200"}`}>
                    {runs.length > 0 ? (
                      runs.map((r) => (
                        <tr key={r.id} className={`transition-colors ${
                          darkMode ? "hover:bg-slate-900/30" : "hover:bg-slate-55/50"
                        }`}>
                          <td className="py-3 px-4">
                            <span className={`font-bold block ${darkMode ? "text-slate-200" : "text-slate-800"}`}>{r.jobName}</span>
                            <span className="text-[10px] text-slate-400 block font-mono mt-0.5">{r.command}</span>
                          </td>
                          <td className="py-3 px-4 font-mono text-slate-500">
                            {r.startTime.replace("T", " ").substring(0, 19)}
                          </td>
                          <td className={`py-3 px-4 text-right font-mono font-bold ${darkMode ? "text-white" : "text-slate-955"}`}>
                            {r.durationMs > 1000 ? `${(r.durationMs / 1000).toFixed(2)}s` : `${r.durationMs.toFixed(1)}ms`}
                          </td>
                          <td className={`py-3 px-4 text-center font-mono font-bold ${r.exitCode === 0 ? "text-emerald-500" : "text-rose-500"}`}>
                            exit {r.exitCode}
                          </td>
                          <td className="py-3 px-4 text-center">
                            <span className={`px-2.5 py-0.5 rounded-full text-[9px] font-bold border ${
                              r.status === "success"
                                ? "bg-emerald-50 dark:bg-emerald-500/10 border-emerald-100 dark:border-emerald-500/20 text-emerald-600 dark:text-emerald-400"
                                : r.status === "slow"
                                  ? "bg-amber-50 dark:bg-amber-500/10 border-amber-100 dark:border-amber-500/20 text-amber-600 dark:text-amber-400"
                                  : "bg-rose-50 dark:bg-rose-500/10 border-rose-100 dark:border-rose-500/20 text-rose-600 dark:text-rose-400"
                            }`}>
                              {r.status === "success" ? "CLEAN" : r.status === "slow" ? "SLOW" : "FAILED"}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-right">
                            <button
                              onClick={() => setSelectedRun(r)}
                              className={`text-[10px] font-bold py-1.5 px-3 rounded-lg border transition-all cursor-pointer ${
                                darkMode
                                  ? "bg-slate-800 hover:bg-slate-700 border-slate-700 text-slate-200"
                                  : "bg-white hover:bg-slate-50 border-slate-200 text-slate-700"
                              }`}
                            >
                              Inspect Logs
                            </button>
                          </td>
                        </tr>
                      ))
                    ) : (
                      <tr>
                        <td colSpan={6} className="py-8 text-center text-slate-400 font-sans">
                          No execution telemetry runs logged yet.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          {/* Right Side: Jobs Registry & Remote Agents */}
          <div className="lg:col-span-4 flex flex-col gap-6">
            <div className={`border rounded-2xl p-6 shadow-sm ${
              darkMode ? "bg-slate-900/40 border-slate-800" : "bg-white border-slate-200"
            }`}>
              <JobCardList
                jobs={jobs}
                selectedJob={selectedJob}
                onSelectJob={setSelectedJob}
                onTriggerJob={triggerJob}
                onDeleteJob={deleteJob}
                onOpenAddJobModal={() => setIsCreateOpen(true)}
              />
            </div>

            {/* Remote Agents Widget */}
            <div className={`border rounded-2xl p-6 shadow-sm ${
              darkMode ? "bg-slate-900/40 border-slate-800" : "bg-white border-slate-200"
            }`}>
              <h3 className={`text-sm font-bold uppercase tracking-wider font-display mb-4 ${darkMode ? "text-white" : "text-slate-900"}`}>
                Distributed SRE Agents ({Object.keys(agents).length})
              </h3>
              <div className="flex flex-col gap-3 overflow-y-auto max-h-[260px] pr-1 scrollbar-thin">
                {Object.keys(agents).length > 0 ? (
                  Object.values(agents).map((a) => (
                    <div key={a.agentId} className={`border p-3.5 rounded-xl flex items-center justify-between text-xs transition-colors ${
                      darkMode ? "bg-slate-900/80 border-slate-800/80" : "bg-slate-55 border-slate-100"
                    }`}>
                      <div>
                        <span className={`font-bold block ${darkMode ? "text-white" : "text-slate-800"}`}>{a.hostname}</span>
                        <span className="text-[10px] text-slate-400 block font-mono mt-0.5">{a.ipAddress}</span>
                      </div>
                      <div className="text-right">
                        <span className="text-[10px] bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 font-bold px-2 py-0.5 rounded border border-emerald-500/20">
                          {a.status}
                        </span>
                        <span className="text-[9px] text-slate-500 dark:text-slate-400 block mt-1.5 font-mono">
                          CPU: {a.cpuUsage}% | MEM: {a.memUsage}%
                        </span>
                      </div>
                    </div>
                  ))
                ) : (
                  <div className="text-center py-8 text-slate-400 text-xs">
                    No active SRE agents online. Run client daemons to fetch nodes metrics.
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </main>

      {/* Footer credits */}
      <footer className={`border-t py-4 text-center text-[10px] select-none transition-colors duration-200 ${
        darkMode ? "border-slate-900 bg-slate-950 text-slate-600" : "border-slate-200 bg-white text-slate-400"
      }`}>
        <span>Cron-Job Health Observability Engine v2.0.0 (Government SRE Sandbox Node)</span>
      </footer>

      {/* Modals Layer */}
      {isCreateOpen && (
        <JobManagerForm
          onClose={() => setIsCreateOpen(false)}
          onSubmit={async (jobData) => {
            const res = await fetch("/api/jobs", {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${token}`
              },
              body: JSON.stringify({
                name: jobData.name,
                command: jobData.command,
                schedule: jobData.schedule,
                description: jobData.description,
                slaTimeoutMs: 30000,
                retryPolicy: 3
              })
            });
            if (!res.ok) {
              const data = await res.json();
              throw new Error(data.error || "Failed to save job definition.");
            }
            loadTelemetry();
          }}
        />
      )}

      {selectedRun && (
        <RunDetailsModal
          run={selectedRun}
          onClose={() => setSelectedRun(null)}
          onTriggerAnalysis={async (runId) => {
            setIsAnalyzing(true);
            try {
              const res = await fetch(`/api/runs/${runId}/analyze`, {
                method: "POST",
                headers: { Authorization: `Bearer ${token}` }
              });
              if (res.ok) {
                const data = await res.json();
                setRuns((prev) => prev.map((r) => (r.id === runId ? { ...r, analysis: data.analysis } : r)));
                setSelectedRun((prev) => (prev ? { ...prev, analysis: data.analysis } : null));
              } else {
                alert("Failed to fetch AI analysis.");
              }
            } catch (err) {
              console.error("AI analysis error:", err);
            } finally {
              setIsAnalyzing(false);
            }
          }}
          isAnalyzing={isAnalyzing}
        />
      )}

      {isGuideOpen && (
        <UserGuideModal onClose={() => setIsGuideOpen(false)} />
      )}
    </div>
  );
}
