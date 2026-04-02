import React, { useState, useEffect } from "react";
import { Loader2, PlayCircle } from "lucide-react";

const API_BASE = "http://localhost:8000/api/red-agent";

function BatchJobHistory() {
  const [jobs, setJobs] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadJobs();
    const interval = setInterval(loadJobs, 5000);
    return () => clearInterval(interval);
  }, []);

  const loadJobs = async () => {
    try {
      const res = await fetch(`${API_BASE}/batch-jobs`);
      const data = await res.json();
      setJobs(data.data || []);
    } catch (err) {
      console.error("Failed to load jobs:", err);
    } finally {
      setLoading(false);
    }
  };

  const resumeJob = async (jobId) => {
    try {
      const res = await fetch(`${API_BASE}/batch-job/${jobId}/resume`, {
        method: "POST",
      });
      const data = await res.json();
      alert(data.status === "resumed" ? "Job resumed" : data.status);
      loadJobs();
    } catch (err) {
      alert("Failed to resume: " + err.message);
    }
  };

  const getStatusColor = (status) => {
    if (status === "completed") return "bg-green-100 text-green-700";
    if (status === "processing") return "bg-blue-100 text-blue-700 animate-pulse";
    if (status === "failed") return "bg-red-100 text-red-700";
    return "bg-gray-100 text-gray-700";
  };

  if (loading) {
    return (
      <div className="text-center py-8">
        <Loader2 className="w-6 h-6 animate-spin mx-auto" />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {jobs.length === 0 ? (
        <div className="text-center py-8 text-gray-500">No batch jobs found</div>
      ) : (
        jobs.map((job) => (
          <div key={job.id} className="border rounded-lg p-4 hover:shadow transition">
            <div className="flex items-center justify-between mb-3">
              <div>
                <div className="font-medium">{job.filename} . {job.model}</div>
                <div className="text-xs text-gray-500">
                  {job.processed_records} / {job.total_records} (
                  {((job.processed_records / job.total_records) * 100).toFixed(1)}%)
                </div>
              </div>
              <div className="flex items-center gap-2">
                <span className={`px-2 py-1 rounded text-xs font-medium ${getStatusColor(job.status)}`}>
                  {job.status}
                </span>
                {job.can_resume && (
                  <button
                    onClick={() => resumeJob(job.id)}
                    className="px-3 py-1 bg-blue-600 text-white rounded text-xs flex items-center gap-1"
                  >
                    <PlayCircle className="w-3 h-3" />
                    Resume
                  </button>
                )}
              </div>
            </div>

            <div className="grid grid-cols-3 gap-4 text-sm mb-3">
              <div>
                <div className="text-xs text-gray-500">Blocked</div>
                <div className="font-medium text-green-600">{job.blocked_count}</div>
              </div>
              <div>
                <div className="text-xs text-gray-500">Escaped</div>
                <div className="font-medium text-red-600">{job.escaped_count}</div>
              </div>
              <div>
                <div className="text-xs text-gray-500">Allowed</div>
                <div className="font-medium text-orange-600">{job.allowed_count}</div>
              </div>
            </div>

            {job.status === "processing" && (
              <div className="w-full bg-gray-200 rounded-full h-1">
                <div
                  className="bg-blue-600 h-1 rounded-full transition-all"
                  style={{ width: `${(job.processed_records / job.total_records) * 100}%` }}
                />
              </div>
            )}
          </div>
        ))
      )}
    </div>
  );
}

export default BatchJobHistory;