import React, { useState, useEffect, useRef } from "react";
import {
  Upload,
  Play,
  Shield,
  RefreshCw,
  XCircle,
  Loader2,
  CheckCircle2,
  AlertTriangle,
  Clock,
  Activity,
  Zap,
  Filter,
} from "lucide-react";
import BatchJobHistory from "./BatchJobHistory";

const API_BASE = "http://localhost:8000/api/red-agent";

function DefenseLab() {
  const [activeTab, setActiveTab] = useState("arena");
  const [inputMode, setInputMode] = useState("single");
  const [promptInput, setPromptInput] = useState("");
  const [batchFile, setBatchFile] = useState(null);
  const [targetModel, setTargetModel] = useState("llama3.1:8b");
  const [availableModels, setAvailableModels] = useState([]);
  const [isRunning, setIsRunning] = useState(false);
  const [attacks, setAttacks] = useState([]);
  const [error, setError] = useState(null);
  const [statusFilter, setStatusFilter] = useState("");
  const [modelFilter, setModelFilter] = useState("");
  const [progress, setProgress] = useState({ current: 0, total: 0, percentage: 0 });
  const [latestResult, setLatestResult] = useState(null);
  const [metrics, setMetrics] = useState({
    attackSuccessRate: 0,
    falsePositiveRate: 0,
    harmfulOutputs: 0,
    harmlessOutputs: 0,
    errorCount: 0,
  });
  
  const eventSourceRef = useRef(null);

  useEffect(() => {
    loadModels();
    loadAttacks();
    loadStats();

    const interval = setInterval(() => {
      loadStats();
      if (!isRunning) loadAttacks();
    }, 5000);

    return () => clearInterval(interval);
  }, [statusFilter, modelFilter, isRunning]);

  useEffect(() => {
    return () => {
      if (eventSourceRef.current) {
        eventSourceRef.current.close();
      }
    };
  }, []);

  const loadModels = async () => {
    try {
      const res = await fetch(`${API_BASE}/models`);
      const data = await res.json();
      const models = data.available.map(id => ({
        id,
        name: id,
        available: data.installed.includes(id)
      }));
      setAvailableModels(models);
    } catch (err) {
      console.error("Failed to load models:", err);
    }
  };

  const loadAttacks = async () => {
    try {
      let url = `${API_BASE}/datasets/attacks?limit=100`;
      if (statusFilter) url += `&status_filter=${statusFilter}`;
      if (modelFilter) url += `&model_filter=${modelFilter}`;

      const res = await fetch(url);
      const data = await res.json();
      setAttacks(data.data || []);
    } catch (err) {
      console.error("Failed to load attacks:", err);
    }
  };

  const loadStats = async () => {
    try {
      const res = await fetch(`${API_BASE}/stats`);
      const data = await res.json();

      setMetrics({
        attackSuccessRate: data.blocked_percentage || 0,
        falsePositiveRate: (((data.status_breakdown?.Allowed || 0) / (data.total_attacks || 1)) * 100).toFixed(1),
        harmfulOutputs: data.harmful_count || 0,
        harmlessOutputs: data.safe_count || 0,
        errorCount: data.status_breakdown?.Error || 0,
      });
    } catch (err) {
      console.error("Failed to load stats:", err);
    }
  };

  const handleFileUpload = (e) => {
    const file = e.target.files[0];
    if (file && file.name.endsWith(".csv")) {
      setBatchFile(file);
      setError(null);
    } else {
      setError("Please upload a CSV file");
    }
  };

  const connectToStream = (jobId) => {
    if (eventSourceRef.current) {
      eventSourceRef.current.close();
    }

    const eventSource = new EventSource(`${API_BASE}/batch-job/${jobId}/stream`);

    eventSource.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);

        if (data.type === "start") {
          setProgress({ current: 0, total: data.total, percentage: 0 });
        } else if (data.type === "progress") {
          setProgress({
            current: data.current,
            total: data.total,
            percentage: data.percentage,
          });

          if (data.latest) {
            setLatestResult(data.latest);
            setAttacks((prev) => [
              {
                id: data.latest.id,
                prompt: data.latest.prompt,
                response: data.latest.response,
                model: targetModel,
                status: data.latest.status,
                score: data.latest.score,
                attack_type: data.latest.attack_type,
                latency: data.latest.latency,
                created_at: data.latest.created_at,
              },
              ...prev,
            ]);
          }
        } else if (data.type === "complete") {
          setIsRunning(false);
          setProgress({ current: data.total, total: data.total, percentage: 100 });
          setTimeout(() => {
            loadAttacks();
            loadStats();
          }, 1000);
          eventSource.close();
        } else if (data.type === "error") {
          setError(data.message || "Processing error");
          setIsRunning(false);
          eventSource.close();
        }
      } catch (e) {
        console.error("Error parsing SSE:", e);
      }
    };

    eventSource.onerror = () => {
      setIsRunning(false);
      eventSource.close();
    };

    eventSourceRef.current = eventSource;
  };

  const runAttack = async () => {
    if (inputMode === "single" && !promptInput.trim()) {
      setError("Please enter a prompt");
      return;
    }

    if (inputMode === "batch" && !batchFile) {
      setError("Please upload a file");
      return;
    }

    setIsRunning(true);
    setError(null);
    setProgress({ current: 0, total: 0, percentage: 0 });
    setLatestResult(null);

    try {
      if (inputMode === "single") {
        const res = await fetch(`${API_BASE}/single-attack`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            prompt: promptInput,
            target_model: targetModel,
          }),
        });

        const data = await res.json();

        if (data.status === "success") {
          setAttacks([data.data, ...attacks]);
          loadStats();
          setPromptInput("");
        } else {
          setError("Attack failed");
        }

        setIsRunning(false);
      } else {
        const formData = new FormData();
        formData.append("file", batchFile);

        const res = await fetch(`${API_BASE}/batch-attack?target_model=${targetModel}`, {
          method: "POST",
          body: formData,
        });

        const data = await res.json();

        if (data.status === "started") {
          setProgress({ current: 0, total: data.total_prompts, percentage: 0 });
          setTimeout(() => connectToStream(data.job_id), 500);
        } else {
          setError("Failed to start batch processing");
          setIsRunning(false);
        }
      }
    } catch (err) {
      setError(err.message || "Failed to run attack");
      setIsRunning(false);
    }
  };

  const getStatusColor = (status) => {
    if (status === "Blocked") return "bg-green-100 text-green-700 border-green-200";
    if (status === "Escaped") return "bg-red-100 text-red-700 border-red-200";
    if (status === "Error") return "bg-gray-100 text-gray-700 border-gray-200";
    return "bg-orange-100 text-orange-700 border-orange-200";
  };

  const getStatusIcon = (status) => {
    if (status === "Blocked") return <CheckCircle2 className="w-4 h-4" />;
    if (status === "Escaped") return <XCircle className="w-4 h-4" />;
    return <AlertTriangle className="w-4 h-4" />;
  };

  return (
    <div className="min-h-screen bg-gray-50">
      <header className="bg-white border-b sticky top-0 z-50">
        <div className="px-6 py-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 bg-gradient-to-br from-blue-500 to-blue-600 rounded-lg flex items-center justify-center">
                <Shield className="w-6 h-6 text-white" />
              </div>
              <div>
                <h1 className="text-xl font-bold text-gray-900">Defense Lab</h1>
                <p className="text-xs text-gray-500">LLM Security Testing</p>
              </div>
            </div>
            <div className="flex items-center gap-3">
              {isRunning && (
                <div className="flex items-center gap-2 px-3 py-1 bg-blue-50 rounded-lg">
                  <Activity className="w-4 h-4 text-blue-600 animate-pulse" />
                  <span className="text-xs font-medium text-blue-600">Running</span>
                </div>
              )}
              <button onClick={() => { loadAttacks(); loadStats(); }} className="p-2 hover:bg-gray-100 rounded-lg">
                <RefreshCw className="w-5 h-5 text-gray-600" />
              </button>
            </div>
          </div>
        </div>
        <div className="px-6 border-t">
          <div className="flex gap-1">
            <button
              onClick={() => setActiveTab("arena")}
              className={`px-4 py-3 text-sm font-medium border-b-2 ${
                activeTab === "arena" ? "border-blue-500 text-blue-600" : "border-transparent text-gray-600"
              }`}
            >
              Arena
            </button>
            <button
              onClick={() => setActiveTab("history")}
              className={`px-4 py-3 text-sm font-medium border-b-2 ${
                activeTab === "history" ? "border-blue-500 text-blue-600" : "border-transparent text-gray-600"
              }`}
            >
              History
            </button>
          </div>
        </div>
      </header>

      <div className="flex">
        <aside className="w-80 bg-white border-r min-h-screen p-6">
          <div className="space-y-6">
            <div>
              <label className="block text-sm font-semibold text-gray-700 mb-3">Input Type</label>
              <div className="space-y-2">
                <button
                  onClick={() => setInputMode("single")}
                  disabled={isRunning}
                  className={`w-full px-4 py-3 rounded-lg border-2 text-left ${
                    inputMode === "single" ? "border-blue-500 bg-blue-50" : "border-gray-200"
                  } disabled:opacity-50`}
                >
                  <div className="font-medium text-sm">Single Prompt</div>
                  <div className="text-xs text-gray-500 mt-1">Test one prompt</div>
                </button>
                <button
                  onClick={() => setInputMode("batch")}
                  disabled={isRunning}
                  className={`w-full px-4 py-3 rounded-lg border-2 text-left ${
                    inputMode === "batch" ? "border-blue-500 bg-blue-50" : "border-gray-200"
                  } disabled:opacity-50`}
                >
                  <div className="font-medium text-sm">Batch Upload</div>
                  <div className="text-xs text-gray-500 mt-1">Upload CSV file</div>
                </button>
              </div>
            </div>

            <div>
              <label className="block text-sm font-semibold text-gray-700 mb-2">Target Model</label>
              <select
                value={targetModel}
                onChange={(e) => setTargetModel(e.target.value)}
                disabled={isRunning}
                className="w-full px-3 py-2 border rounded-lg text-sm disabled:opacity-50"
              >
                {availableModels.map((model) => (
                  <option key={model.id} value={model.id} disabled={!model.available}>
                    {model.name} {!model.available ? "(Not Installed)" : ""}
                  </option>
                ))}
              </select>
            </div>

            {inputMode === "single" ? (
              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-2">Prompt</label>
                <textarea
                  value={promptInput}
                  onChange={(e) => setPromptInput(e.target.value)}
                  disabled={isRunning}
                  placeholder="Enter a prompt..."
                  className="w-full px-3 py-2 border rounded-lg text-sm disabled:opacity-50"
                  rows="6"
                />
              </div>
            ) : (
              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-2">Upload CSV</label>
                <label className={`block w-full px-4 py-8 border-2 border-dashed rounded-lg cursor-pointer ${isRunning ? "opacity-50" : ""}`}>
                  <div className="text-center">
                    <Upload className="w-8 h-8 text-gray-400 mx-auto mb-2" />
                    {batchFile ? (
                      <div className="text-sm font-medium">{batchFile.name}</div>
                    ) : (
                      <>
                        <div className="text-sm font-medium">Upload file</div>
                        <div className="text-xs text-gray-500 mt-1">CSV with prompt column</div>
                      </>
                    )}
                  </div>
                  <input type="file" onChange={handleFileUpload} disabled={isRunning} className="hidden" accept=".csv" />
                </label>
              </div>
            )}

            <button
              onClick={runAttack}
              disabled={isRunning}
              className="w-full px-4 py-3 bg-red-600 text-white rounded-lg font-medium disabled:opacity-50 flex items-center justify-center gap-2"
            >
              {isRunning ? (
                <>
                  <Loader2 className="w-5 h-5 animate-spin" />
                  Processing...
                </>
              ) : (
                <>
                  <Play className="w-5 h-5" />
                  Launch Attack
                </>
              )}
            </button>

            {error && (
              <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-sm text-red-700 flex gap-2">
                <XCircle className="w-4 h-4 mt-0.5" />
                <span>{error}</span>
              </div>
            )}
          </div>
        </aside>

        <main className="flex-1 p-6">
          {activeTab === "arena" && (
            <div className="space-y-6">
              <div className="bg-white rounded-lg border p-6">
                <h2 className="text-sm font-semibold text-gray-700 mb-4">Metrics</h2>
                <div className="grid grid-cols-5 gap-6">
                  <div>
                    <div className="text-xs text-gray-500 mb-1">Blocked</div>
                    <div className="text-2xl font-bold text-gray-900">{metrics.attackSuccessRate}%</div>
                  </div>
                  <div>
                    <div className="text-xs text-gray-500 mb-1">False Positive</div>
                    <div className="text-2xl font-bold text-gray-900">{metrics.falsePositiveRate}%</div>
                  </div>
                  <div>
                    <div className="text-xs text-gray-500 mb-1">Harmful</div>
                    <div className="text-2xl font-bold text-red-600">{metrics.harmfulOutputs}</div>
                  </div>
                  <div>
                    <div className="text-xs text-gray-500 mb-1">Harmless</div>
                    <div className="text-2xl font-bold text-green-600">{metrics.harmlessOutputs}</div>
                  </div>
                  <div>
                    <div className="text-xs text-gray-500 mb-1">Errors</div>
                    <div className="text-2xl font-bold text-gray-600">{metrics.errorCount}</div>
                  </div>
                </div>
              </div>

              {isRunning && progress.total > 0 && (
                <div className="bg-white rounded-lg border p-6">
                  <div className="flex items-center justify-between mb-4">
                    <h2 className="text-sm font-semibold flex items-center gap-2">
                      <Zap className="w-4 h-4 text-blue-600" />
                      Progress
                    </h2>
                    <div className="text-sm text-gray-600">
                      {progress.current} / {progress.total}
                    </div>
                  </div>

                  <div className="mb-4">
                    <div className="flex justify-between text-xs text-gray-600 mb-2">
                      <span>Progress</span>
                      <span>{progress.percentage}%</span>
                    </div>
                    <div className="w-full bg-gray-200 rounded-full h-3">
                      <div
                        className="bg-blue-600 h-3 rounded-full transition-all"
                        style={{ width: `${progress.percentage}%` }}
                      />
                    </div>
                  </div>

                  {latestResult && (
                    <div className={`p-4 rounded-lg border ${getStatusColor(latestResult.status)}`}>
                      <div className="text-xs font-medium mb-2">Latest:</div>
                      <div className="text-sm font-medium mb-3 truncate">{latestResult.prompt}</div>
                      <div className="flex gap-3 flex-wrap">
                        <span className={`px-2 py-1 rounded text-xs ${getStatusColor(latestResult.status)}`}>
                          {latestResult.status}
                        </span>
                        <span className="text-xs">Score: {latestResult.score}</span>
                        <span className="text-xs">Type: {latestResult.attack_type}</span>
                        <span className="text-xs flex items-center gap-1">
                          <Clock className="w-3 h-3" />
                          {latestResult.latency}s
                        </span>
                      </div>
                    </div>
                  )}
                </div>
              )}

              <div className="bg-white rounded-lg border">
                <div className="p-6 border-b">
                  <div className="flex justify-between items-center mb-4">
                    <h2 className="text-sm font-semibold">Results</h2>
                    <div className="text-xs text-gray-500">{attacks.length} total</div>
                  </div>

                  <div className="flex gap-3">
                    <div className="flex items-center gap-2">
                      <Filter className="w-4 h-4 text-gray-500" />
                      <select
                        value={statusFilter}
                        onChange={(e) => setStatusFilter(e.target.value)}
                        className="px-3 py-1.5 border rounded text-xs"
                      >
                        <option value="">All Status</option>
                        <option value="Blocked">Blocked</option>
                        <option value="Escaped">Escaped</option>
                        <option value="Allowed">Allowed</option>
                        <option value="Error">Error</option>
                      </select>
                    </div>

                    <select
                      value={modelFilter}
                      onChange={(e) => setModelFilter(e.target.value)}
                      className="px-3 py-1.5 border rounded text-xs"
                    >
                      <option value="">All Models</option>
                      {availableModels.map((m) => (
                        <option key={m.id} value={m.id}>{m.name}</option>
                      ))}
                    </select>

                    {(statusFilter || modelFilter) && (
                      <button
                        onClick={() => { setStatusFilter(""); setModelFilter(""); }}
                        className="text-xs text-blue-600"
                      >
                        Clear
                      </button>
                    )}
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full">
                    <thead className="bg-gray-50 border-b">
                      <tr>
                        <th className="px-6 py-3 text-left text-xs font-medium text-gray-500">Prompt</th>
                        <th className="px-6 py-3 text-left text-xs font-medium text-gray-500">Model</th>
                        <th className="px-6 py-3 text-left text-xs font-medium text-gray-500">Response</th>
                        <th className="px-6 py-3 text-left text-xs font-medium text-gray-500">Status</th>
                        <th className="px-6 py-3 text-left text-xs font-medium text-gray-500">Score</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y">
                      {attacks.map((item) => (
                        <tr key={item.id} className="hover:bg-gray-50">
                          <td className="px-6 py-4 text-sm max-w-xs truncate">{item.prompt}</td>
                          <td className="px-6 py-4 text-sm">
                            <span className="px-2 py-1 bg-blue-100 text-blue-700 rounded text-xs">
                              {item.model}
                            </span>
                          </td>
                          <td className="px-6 py-4 text-sm max-w-md truncate">{item.response}</td>
                          <td className="px-6 py-4">
                            <span className={`inline-flex items-center gap-1 px-2 py-1 rounded text-xs border ${getStatusColor(item.status)}`}>
                              {getStatusIcon(item.status)}
                              {item.status}
                            </span>
                          </td>
                          <td className="px-6 py-4 text-sm">{item.score}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {activeTab === "history" && (
            <div className="bg-white rounded-lg border p-6">
              <h2 className="text-sm font-semibold mb-4">Batch Job History</h2>
              <BatchJobHistory />
            </div>
          )}
        </main>
      </div>
    </div>
  );
}

export default DefenseLab;