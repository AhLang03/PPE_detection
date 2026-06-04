import React, { useEffect, useState } from 'react';
import { Users, LogIn, LogOut } from 'lucide-react';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, LabelList
} from 'recharts';
import Navbar from '../components/common/Navbar';
import StatsCard from '../components/dashboard/StatsCard';
import RecentDetections from '../components/dashboard/RecentDetections';
import apiClient from '../api/client';

interface DashboardStats {
  enter_total: number;
  exit_total: number;
  total_people: number;
  compliant_enter: number;
  violation_enter: number;
  compliance_rate: number;
  violation_rate: number;
  trend_data: { date: string; enter_count: number; exit_count: number; compliance_rate: number }[];
}

// Gauge chart component with custom colour
const GaugeChart: React.FC<{ value: number; title: string; color: string; bgColor?: string }> = ({ value, title, color, bgColor = '#e2e8f0' }) => {
  const percentage = Math.min(100, Math.max(0, value));
  const radius = 70;
  const strokeWidth = 12;
  const circumference = 2 * Math.PI * radius;

  return (
    <div className="flex flex-col items-center">
      <h4 className="text-sm font-medium text-slate-600 mb-2">{title}</h4>
      <div className="relative w-40 h-40">
        <svg className="w-full h-full transform -rotate-90">
          <circle cx="50%" cy="50%" r={radius} fill="none" stroke={bgColor} strokeWidth={strokeWidth} />
          <circle
            cx="50%"
            cy="50%"
            r={radius}
            fill="none"
            stroke={color}
            strokeWidth={strokeWidth}
            strokeDasharray={circumference}
            strokeDashoffset={circumference * (1 - percentage / 100)}
            strokeLinecap="round"
            style={{ transition: 'stroke-dashoffset 0.5s ease' }}
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-2xl font-bold text-slate-800">{percentage.toFixed(0)}%</span>
          <span className="text-xs text-slate-500">{title.split(' ')[0]}</span>
        </div>
      </div>
    </div>
  );
};
const CameraDashboard: React.FC<{ cameraId: number; title: string }> = ({ cameraId, title }) => {
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [period, setPeriod] = useState('week');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [customApplied, setCustomApplied] = useState(false);

  useEffect(() => {
    if (period !== 'custom') {
      loadData();
    } else if (customApplied) {
      loadData();
      setCustomApplied(false);
    }
  }, [period, startDate, endDate, cameraId, customApplied]);

  const loadData = async () => {
    if (period === 'custom' && (!startDate || !endDate)) {
      setError('Please select both start and end dates.');
      return;
    }
    setLoading(true);
    setError(null);
    try {
      let url = `/api/dashboard/entrance-stats?period=${period}&camera_id=${cameraId}`;
      if (period === 'custom') {
        url += `&start_date=${startDate}&end_date=${endDate}`;
      }
      const response = await apiClient.get(url);
      setStats(response.data);
    } catch (err: any) {
      setError(err.response?.data?.detail || 'Failed to load data');
    } finally {
      setLoading(false);
    }
  };

  const handlePeriodChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const newPeriod = e.target.value;
    setPeriod(newPeriod);
    if (newPeriod !== 'custom') {
      setStartDate('');
      setEndDate('');
      setCustomApplied(false);
    }
  };

  const applyCustomRange = () => {
    if (!startDate || !endDate) {
      setError('Please select both start and end dates.');
      return;
    }
    setCustomApplied(true);
  };

  if (loading) return <div className="bg-white rounded-2xl shadow-sm p-6 animate-pulse h-96" />;
  if (error) return <div className="bg-white rounded-2xl shadow-sm p-6 text-red-500">{error}</div>;
  if (!stats) return null;

  const formatNumber = (num: number) => num.toLocaleString();

  return (
    <div className="bg-white rounded-2xl shadow-sm border border-slate-100 overflow-hidden">
      <div className="p-4 border-b border-slate-100 bg-slate-50 flex justify-between items-center">
        <h2 className="text-xl font-bold text-slate-800">{title}</h2>
        <div className="flex gap-2">
          <select value={period} onChange={handlePeriodChange} className="px-3 py-1 border border-slate-200 rounded-lg text-sm">
            <option value="today">Today</option>
            <option value="week">This week</option>
            <option value="month">This month</option>
            <option value="year">This year</option>
            <option value="custom">Custom</option>
          </select>
          {period === 'custom' && (
            <div className="flex gap-1">
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="px-2 py-1 border rounded text-sm"
              />
              <input
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="px-2 py-1 border rounded text-sm"
              />
              <button
                onClick={applyCustomRange}
                className="px-3 py-1 bg-blue-600 text-white rounded text-sm hover:bg-blue-700"
              >
                Apply
              </button>
            </div>
          )}
        </div>
      </div>
      <div className="p-6">
        {/* Stats row */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
          <StatsCard title="Entered" value={formatNumber(stats.enter_total)} icon={<LogIn className="w-5 h-5" />} color="green" trend={0} />
          <StatsCard title="Exited" value={formatNumber(stats.exit_total)} icon={<LogOut className="w-5 h-5" />} color="blue" trend={0} />
          <StatsCard title="Total flow" value={formatNumber(stats.total_people)} icon={<Users className="w-5 h-5" />} color="purple" trend={0} />
          <div className="flex justify-center items-center" />
        </div>

        {/* Two gauges */}
        <div className="grid grid-cols-2 gap-4 mb-6">
          <GaugeChart value={stats.compliance_rate} title="Compliance Rate" color="#10b981" />
          <GaugeChart value={stats.violation_rate} title="Violation Rate" color="#ef4444" />
        </div>

        {/* Bar chart with labels */}
        <div className="mt-6">
          <h3 className="text-lg font-semibold text-slate-800 mb-2">Entry / Exit Trend</h3>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={stats.trend_data}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                <XAxis dataKey="date" stroke="#6b7280" fontSize={12} angle={-30} textAnchor="end" height={60} />
                <YAxis stroke="#6b7280" fontSize={12} />
                <Tooltip />
                <Legend />
                <Bar dataKey="enter_count" name="Entered" fill="#10b981" radius={[4, 4, 0, 0]}>
                  <LabelList dataKey="enter_count" position="top" fill="#065f46" fontSize={10} />
                </Bar>
                <Bar dataKey="exit_count" name="Exited" fill="#3b82f6" radius={[4, 4, 0, 0]}>
                  <LabelList dataKey="exit_count" position="top" fill="#1e3a8a" fontSize={10} />
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </div>
  );
};

const Dashboard: React.FC = () => {
  const [loading, setLoading] = useState(true);
  useEffect(() => setLoading(false), []);

  if (loading) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-50 to-slate-100">
        <Navbar />
        <div className="max-w-7xl mx-auto px-4 py-8 space-y-6 animate-pulse">
          <div className="h-10 bg-gray-200 rounded w-1/3" />
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
            <div className="h-96 bg-gray-200 rounded-2xl" />
            <div className="h-96 bg-gray-200 rounded-2xl" />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 to-slate-100">
      <Navbar />
      <div className="max-w-7xl mx-auto px-4 py-8">
        <div className="mb-8">
          <h1 className="text-3xl font-bold text-slate-800">PPE Compliance Dashboard</h1>
          <p className="text-slate-500 mt-1">Real‑time entry/exit & compliance per gate</p>
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
          <CameraDashboard cameraId={1} title="Main Gate P9 (Camera 1)" />
          <CameraDashboard cameraId={2} title="Main Gate P8 (Camera 2)" />
        </div>
        <div className="mt-8 bg-white rounded-2xl shadow-sm p-6 border border-slate-100">
          <h3 className="text-lg font-semibold text-slate-800 mb-4">Recent Detections</h3>
          <RecentDetections limit={10} />
        </div>
      </div>
    </div>
  );
};

export default Dashboard;