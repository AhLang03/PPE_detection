// frontend/src/pages/ReportsPage.tsx
import React, { useState, useEffect } from 'react';
import { 
  FileText, 
  Download, 
  Calendar, 
  Filter, 
  FileSpreadsheet,
  FileJson,
  File,
  Loader2,
  BarChart3
} from 'lucide-react';
import Navbar from '../components/common/Navbar';
import { reportsApi } from '../api/reports';
import { stationsApi } from '../api/stations';
import { ReportRequest, Station, ReportSummary } from '../types';
import DatePicker from 'react-datepicker';
import 'react-datepicker/dist/react-datepicker.css';

const ReportsPage: React.FC = () => {
  const [stations, setStations] = useState<Station[]>([]);
  const [selectedStations, setSelectedStations] = useState<number[]>([]);
  const [reportType, setReportType] = useState<'daily' | 'weekly' | 'monthly' | 'custom'>('weekly');
  const [startDate, setStartDate] = useState<Date>(new Date(Date.now() - 7 * 24 * 60 * 60 * 1000));
  const [endDate, setEndDate] = useState<Date>(new Date());
  const [format, setFormat] = useState<'pdf' | 'excel' | 'csv'>('pdf');
  const [loading, setLoading] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [reportSummary, setReportSummary] = useState<ReportSummary | null>(null);
  const [downloadUrl, setDownloadUrl] = useState<string | null>(null);

  useEffect(() => {
    loadStations();
  }, []);

  const loadStations = async () => {
    try {
      setLoading(true);
      const data = await stationsApi.getStations();
      setStations(data);
    } catch (error) {
      console.error('Failed to load stations:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleGenerateReport = async () => {
    try {
      setGenerating(true);
      setReportSummary(null);
      setDownloadUrl(null);

      const request: ReportRequest = {
        report_type: reportType,
        format: format,
        station_ids: selectedStations.length > 0 ? selectedStations : undefined,
        start_date: startDate.toISOString().split('T')[0],
        end_date: endDate.toISOString().split('T')[0]
      };

      const response = await reportsApi.generateReport(request);
      
      if (response.success && response.report_url) {
        setDownloadUrl(response.report_url);
        if (response.summary) {
          setReportSummary(response.summary);
        }
      }
    } catch (error) {
      console.error('Failed to generate report:', error);
    } finally {
      setGenerating(false);
    }
  };

  const handleDownload = () => {
    if (downloadUrl) {
      window.open(downloadUrl, '_blank');
    }
  };

  const toggleStation = (stationId: number) => {
    setSelectedStations(prev =>
      prev.includes(stationId)
        ? prev.filter(id => id !== stationId)
        : [...prev, stationId]
    );
  };

  const selectAllStations = () => {
    setSelectedStations(stations.map(s => s.id));
  };

  const clearAllStations = () => {
    setSelectedStations([]);
  };

  const getFormatIcon = () => {
    switch (format) {
      case 'pdf': return <File className="w-5 h-5" />;
      case 'excel': return <FileSpreadsheet className="w-5 h-5" />;
      case 'csv': return <FileJson className="w-5 h-5" />;
      default: return <FileText className="w-5 h-5" />;
    }
  };

  return (
    <div className="min-h-screen bg-gray-50">
      <Navbar />
      
      <div className="max-w-7xl mx-auto px-4 py-8">
        {/* Header */}
        <div className="flex justify-between items-center mb-8">
          <div>
            <h1 className="text-3xl font-bold text-gray-900">Reports</h1>
            <p className="text-gray-600 mt-2">
              Generate and download compliance reports
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          {/* Report Configuration */}
          <div className="lg:col-span-1">
            <div className="bg-white rounded-xl shadow-lg p-6">
              <h2 className="text-lg font-semibold mb-4 flex items-center">
                <Filter className="w-5 h-5 mr-2 text-blue-600" />
                Report Configuration
              </h2>

              {/* Report Type */}
              <div className="mb-4">
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Report Type
                </label>
                <select
                  value={reportType}
                  onChange={(e) => setReportType(e.target.value as any)}
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  <option value="daily">Daily Report</option>
                  <option value="weekly">Weekly Report</option>
                  <option value="monthly">Monthly Report</option>
                  <option value="custom">Custom Range</option>
                </select>
              </div>

              {/* Date Range */}
              {(reportType === 'custom' || reportType === 'daily') && (
                <div className="mb-4">
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Date Range
                  </label>
                  <div className="space-y-2">
                    <div className="flex items-center space-x-2">
                      <Calendar className="w-5 h-5 text-gray-400" />
                      <DatePicker
                        selected={startDate}
                        onChange={(date: Date | null) => setStartDate(date || new Date())}
                        className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                        dateFormat="yyyy-MM-dd"
                        maxDate={endDate}
                      />
                    </div>
                    <div className="flex items-center space-x-2">
                      <Calendar className="w-5 h-5 text-gray-400" />
                      <DatePicker
                        selected={endDate}
                        onChange={(date: Date | null) => setEndDate(date || new Date())}
                        className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                        dateFormat="yyyy-MM-dd"
                        minDate={startDate}
                        maxDate={new Date()}
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* Stations Selection */}
              <div className="mb-4">
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Stations
                </label>
                <div className="flex space-x-2 mb-2">
                  <button
                    onClick={selectAllStations}
                    className="text-xs px-2 py-1 bg-gray-100 text-gray-700 rounded hover:bg-gray-200"
                  >
                    Select All
                  </button>
                  <button
                    onClick={clearAllStations}
                    className="text-xs px-2 py-1 bg-gray-100 text-gray-700 rounded hover:bg-gray-200"
                  >
                    Clear All
                  </button>
                </div>
                <div className="max-h-40 overflow-y-auto border border-gray-200 rounded-lg p-2">
                  {loading ? (
                    <div className="flex justify-center py-4">
                      <Loader2 className="w-6 h-6 animate-spin text-gray-400" />
                    </div>
                  ) : (
                    stations.map(station => (
                      <label key={station.id} className="flex items-center space-x-2 py-1">
                        <input
                          type="checkbox"
                          checked={selectedStations.includes(station.id)}
                          onChange={() => toggleStation(station.id)}
                          className="rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                        />
                        <span className="text-sm">{station.name} ({station.code})</span>
                      </label>
                    ))
                  )}
                </div>
              </div>

              {/* Format Selection */}
              <div className="mb-6">
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Format
                </label>
                <div className="grid grid-cols-3 gap-2">
                  <button
                    onClick={() => setFormat('pdf')}
                    className={`flex flex-col items-center p-3 rounded-lg border ${
                      format === 'pdf' 
                        ? 'border-blue-500 bg-blue-50 text-blue-700' 
                        : 'border-gray-200 hover:bg-gray-50'
                    }`}
                  >
                    <File className="w-6 h-6 mb-1" />
                    <span className="text-xs">PDF</span>
                  </button>
                  <button
                    onClick={() => setFormat('excel')}
                    className={`flex flex-col items-center p-3 rounded-lg border ${
                      format === 'excel' 
                        ? 'border-green-500 bg-green-50 text-green-700' 
                        : 'border-gray-200 hover:bg-gray-50'
                    }`}
                  >
                    <FileSpreadsheet className="w-6 h-6 mb-1" />
                    <span className="text-xs">Excel</span>
                  </button>
                  <button
                    onClick={() => setFormat('csv')}
                    className={`flex flex-col items-center p-3 rounded-lg border ${
                      format === 'csv' 
                        ? 'border-purple-500 bg-purple-50 text-purple-700' 
                        : 'border-gray-200 hover:bg-gray-50'
                    }`}
                  >
                    <FileJson className="w-6 h-6 mb-1" />
                    <span className="text-xs">CSV</span>
                  </button>
                </div>
              </div>

              {/* Generate Button */}
              <button
                onClick={handleGenerateReport}
                disabled={generating}
                className="w-full flex items-center justify-center space-x-2 bg-blue-600 text-white py-3 rounded-lg hover:bg-blue-700 transition disabled:opacity-50"
              >
                {generating ? (
                  <>
                    <Loader2 className="w-5 h-5 animate-spin" />
                    <span>Generating...</span>
                  </>
                ) : (
                  <>
                    <FileText className="w-5 h-5" />
                    <span>Generate Report</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Preview & Download */}
          <div className="lg:col-span-2">
            {reportSummary ? (
              <div className="space-y-6">
                {/* Summary Cards */}
                <div className="bg-white rounded-xl shadow-lg p-6">
                  <h2 className="text-lg font-semibold mb-4">Report Summary</h2>
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                    <div className="bg-blue-50 p-4 rounded-lg">
                      <p className="text-sm text-blue-600 mb-1">Total</p>
                      <p className="text-2xl font-bold text-blue-700">
                        {reportSummary.total_inspections}
                      </p>
                    </div>
                    <div className="bg-green-50 p-4 rounded-lg">
                      <p className="text-sm text-green-600 mb-1">Compliant</p>
                      <p className="text-2xl font-bold text-green-700">
                        {reportSummary.compliant}
                      </p>
                    </div>
                    <div className="bg-red-50 p-4 rounded-lg">
                      <p className="text-sm text-red-600 mb-1">Violations</p>
                      <p className="text-2xl font-bold text-red-700">
                        {reportSummary.violations}
                      </p>
                    </div>
                    <div className="bg-purple-50 p-4 rounded-lg">
                      <p className="text-sm text-purple-600 mb-1">Rate</p>
                      <p className="text-2xl font-bold text-purple-700">
                        {reportSummary.compliance_rate}%
                      </p>
                    </div>
                  </div>

                  <div className="mt-4 p-4 bg-gray-50 rounded-lg">
                    <div className="flex items-center justify-between text-sm">
                      <span className="text-gray-600">Period:</span>
                      <span className="font-medium">
                        {reportSummary.start_date} to {reportSummary.end_date}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-sm mt-2">
                      <span className="text-gray-600">Report Type:</span>
                      <span className="font-medium capitalize">{reportSummary.report_type}</span>
                    </div>
                  </div>
                </div>

                {/* Download Section */}
                {downloadUrl && (
                  <div className="bg-white rounded-xl shadow-lg p-6">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center space-x-3">
                        {getFormatIcon()}
                        <div>
                          <h3 className="font-medium">Report Ready for Download</h3>
                          <p className="text-sm text-gray-500">
                            Click download to save your report
                          </p>
                        </div>
                      </div>
                      <button
                        onClick={handleDownload}
                        className="flex items-center space-x-2 px-6 py-3 bg-green-600 text-white rounded-lg hover:bg-green-700 transition"
                      >
                        <Download className="w-5 h-5" />
                        <span>Download</span>
                      </button>
                    </div>
                  </div>
                )}

                {/* Preview Chart */}
                <div className="bg-white rounded-xl shadow-lg p-6">
                  <h3 className="font-semibold mb-4">Preview</h3>
                  <div className="h-64 flex items-center justify-center border-2 border-dashed border-gray-200 rounded-lg">
                    <div className="text-center text-gray-400">
                      <BarChart3 className="w-12 h-12 mx-auto mb-2 opacity-50" />
                      <p>Report preview will appear here</p>
                      <p className="text-sm">Download the report to see full details</p>
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              <div className="bg-white rounded-xl shadow-lg p-12">
                <div className="text-center">
                  <FileText className="w-16 h-16 mx-auto text-gray-300 mb-4" />
                  <h3 className="text-lg font-medium text-gray-700 mb-2">
                    No Report Generated Yet
                  </h3>
                  <p className="text-gray-500">
                    Configure your report settings and click "Generate Report" to create a new report
                  </p>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default ReportsPage;