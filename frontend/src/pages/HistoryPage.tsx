// frontend/src/pages/HistoryPage.tsx
import React, { useState, useEffect } from 'react';
import { 
  Calendar, Search, Download, Eye, CheckCircle, AlertTriangle,
  XCircle, MapPin, ChevronLeft, ChevronRight, Loader2
} from 'lucide-react';
import Navbar from '../components/common/Navbar';
import { detectionApi } from '../api/detection';
import { stationsApi } from '../api/stations';
import { Inspection, Station } from '../types';
import DatePicker from 'react-datepicker';
import 'react-datepicker/dist/react-datepicker.css';

const getSourceName = (cameraId?: number | null): string => {
  if (cameraId === 1) return 'Main Gate P9';
  if (cameraId === 2) return 'Main Gate P8';
  if (cameraId === undefined || cameraId === null) return 'Video Upload';
  return 'Unknown';
};

const HistoryPage: React.FC = () => {
  const [inspections, setInspections] = useState<Inspection[]>([]);
  const [stations, setStations] = useState<Station[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedInspection, setSelectedInspection] = useState<Inspection | null>(null);
  const [showModal, setShowModal] = useState(false);
  const [exporting, setExporting] = useState(false);
  
  const [selectedStation, setSelectedStation] = useState<number | 'all'>('all');
  // Source filter: 'all', 1, 2, or 'video'
  const [selectedSource, setSelectedSource] = useState<string | number | 'all'>('all');
  const [dateRange, setDateRange] = useState<[Date | null, Date | null]>([null, null]);
  const [startDate, endDate] = dateRange;
  const [searchTerm, setSearchTerm] = useState('');
  const [filterCompliant, setFilterCompliant] = useState<'all' | 'compliant' | 'violation'>('all');
  
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const itemsPerPage = 10;

  useEffect(() => {
    loadStations();
    loadInspections();
  }, []);

  useEffect(() => {
    loadInspections();
  }, [selectedStation, selectedSource, startDate, endDate, filterCompliant, currentPage]);

  const loadStations = async () => {
    try {
      const data = await stationsApi.getStations();
      setStations(data);
    } catch (error) {
      console.error('Failed to load stations:', error);
    }
  };

  const loadInspections = async () => {
    try {
      setLoading(true);
      const params: any = {
        skip: (currentPage - 1) * itemsPerPage,
        limit: itemsPerPage
      };
      if (selectedStation !== 'all') params.station_id = selectedStation;
      // Source filter
      if (selectedSource === 1) params.camera_id = 1;
      else if (selectedSource === 2) params.camera_id = 2;
      else if (selectedSource === 'video') params.camera_id = null;   // filter NULL
      // else 'all' → no filter
      
      if (startDate) {
        const start = new Date(startDate);
        start.setHours(0, 0, 0, 0);
        params.start_date = start.toISOString();
      }
      if (endDate) {
        const end = new Date(endDate);
        end.setHours(23, 59, 59, 999);
        params.end_date = end.toISOString();
      }

      const response = await detectionApi.getInspections(params);
      if (response && typeof response === 'object' && 'items' in response) {
        setInspections(response.items);
        setTotalPages(Math.ceil(response.total / itemsPerPage));
      } else {
        setInspections(response as Inspection[]);
        setTotalPages(Math.ceil((response as Inspection[]).length / itemsPerPage));
      }
    } catch (error) {
      console.error('Failed to load inspections:', error);
    } finally {
      setLoading(false);
    }
  };

  const filteredInspections = inspections.filter(insp => {
    if (searchTerm) {
      const searchLower = searchTerm.toLowerCase();
      const matchesStation = insp.station?.name.toLowerCase().includes(searchLower);
      const matchesSource = getSourceName(insp.camera_id).toLowerCase().includes(searchLower);
      const matchesItems = insp.detected_items.some(item => item.toLowerCase().includes(searchLower));
      const matchesMissing = insp.missing_items.some(item => item.toLowerCase().includes(searchLower));
      if (!matchesStation && !matchesSource && !matchesItems && !matchesMissing) return false;
    }
    if (filterCompliant === 'compliant' && !insp.is_compliant) return false;
    if (filterCompliant === 'violation' && insp.is_compliant) return false;
    return true;
  });

  const handleViewDetails = (inspection: Inspection) => {
    setSelectedInspection(inspection);
    setShowModal(true);
  };

  const handleExport = async () => {
    setExporting(true);
    try {
      const params: any = { limit: 10000, skip: 0 };
      if (selectedStation !== 'all') params.station_id = selectedStation;
      if (selectedSource === 1) params.camera_id = 1;
      else if (selectedSource === 2) params.camera_id = 2;
      else if (selectedSource === 'video') params.camera_id = null;
      
      // ✅ Match date format with loadInspections
      if (startDate) {
        const start = new Date(startDate);
        start.setHours(0, 0, 0, 0);
        params.start_date = start.toISOString();
      }
      if (endDate) {
        const end = new Date(endDate);
        end.setHours(23, 59, 59, 999);
        params.end_date = end.toISOString();
      }
      
      const response = await detectionApi.getInspections(params);
      let allInspections: Inspection[] = [];
      if (response && typeof response === 'object' && 'items' in response) {
        allInspections = response.items;
      } else {
        allInspections = response as Inspection[];
      }
      
      // Apply search and compliance filters (same as filteredInspections)
      let filteredData = allInspections.filter(insp => {
        if (searchTerm) {
          const searchLower = searchTerm.toLowerCase();
          const matchesStation = insp.station?.name.toLowerCase().includes(searchLower);
          const matchesSource = getSourceName(insp.camera_id).toLowerCase().includes(searchLower);
          const matchesItems = insp.detected_items.some(item => item.toLowerCase().includes(searchLower));
          const matchesMissing = insp.missing_items.some(item => item.toLowerCase().includes(searchLower));
          if (!matchesStation && !matchesSource && !matchesItems && !matchesMissing) return false;
        }
        if (filterCompliant === 'compliant' && !insp.is_compliant) return false;
        if (filterCompliant === 'violation' && insp.is_compliant) return false;
        return true;
      });
      
      const csv = [
        ['ID', 'Station', 'Source', 'Date', 'Time', 'Detected Items', 'Missing Items', 'Compliant', 'Alert Sent'].join(','),
        ...filteredData.map(insp => [
          insp.id,
          insp.station?.name || 'Unknown',
          getSourceName(insp.camera_id),
          new Date(insp.created_at).toLocaleDateString(),
          new Date(insp.created_at).toLocaleTimeString(),
          insp.detected_items.join('; '),
          insp.missing_items.join('; '),
          insp.is_compliant ? 'Yes' : 'No',
          insp.alert_sent ? 'Yes' : 'No'
        ].join(','))
      ].join('\n');
      
      const blob = new Blob([csv], { type: 'text/csv' });
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `inspections_${new Date().toISOString().split('T')[0]}.csv`;
      a.click();
      window.URL.revokeObjectURL(url);
    } catch (error) {
      console.error('Export failed:', error);
    } finally {
      setExporting(false);
    }
  };
  const getComplianceIcon = (isCompliant: boolean) => {
    return isCompliant ? <CheckCircle className="w-5 h-5 text-green-600" /> : <XCircle className="w-5 h-5 text-red-600" />;
  };

  return (
    <div className="min-h-screen bg-gray-50">
      <Navbar />
      <div className="max-w-7xl mx-auto px-4 py-8">
        <div className="flex justify-between items-center mb-8">
          <div>
            <h1 className="text-3xl font-bold text-gray-900">Inspection History</h1>
            <p className="text-gray-600 mt-2">View and filter all PPE inspections</p>
          </div>
          <button onClick={handleExport} disabled={exporting} className="flex items-center space-x-2 px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 transition disabled:opacity-50">
            {exporting ? <Loader2 className="w-5 h-5 animate-spin" /> : <Download className="w-5 h-5" />}
            <span>{exporting ? 'Exporting...' : 'Export CSV'}</span>
          </button>
        </div>

        <div className="bg-white rounded-xl shadow-lg p-6 mb-8">
          <div className="grid grid-cols-1 md:grid-cols-5 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">Search</label>
              <div className="relative">
                <Search className="absolute left-3 top-2.5 w-5 h-5 text-gray-400" />
                <input type="text" value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)} placeholder="Search..." className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500" />
              </div>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">Station</label>
              <select value={selectedStation} onChange={(e) => setSelectedStation(e.target.value === 'all' ? 'all' : Number(e.target.value))} className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500">
                <option value="all">All Stations</option>
                {stations.map(station => <option key={station.id} value={station.id}>{station.name} ({station.code})</option>)}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">Source</label>
              <select value={selectedSource} onChange={(e) => {
                const val = e.target.value;
                if (val === 'all') setSelectedSource('all');
                else if (val === '1') setSelectedSource(1);
                else if (val === '2') setSelectedSource(2);
                else if (val === 'video') setSelectedSource('video');
              }} className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500">
                <option value="all">All Sources</option>
                <option value="1">Main Gate P9</option>
                <option value="2">Main Gate P8</option>
                <option value="video">Video Upload</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">Date Range</label>
              <div className="relative">
                <Calendar className="absolute left-3 top-2.5 w-5 h-5 text-gray-400" />
                <DatePicker selectsRange={true} startDate={startDate} endDate={endDate} onChange={(update) => setDateRange(update)} placeholderText="Select range" className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500" dateFormat="yyyy-MM-dd" isClearable />
              </div>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">Status</label>
              <select value={filterCompliant} onChange={(e) => setFilterCompliant(e.target.value as any)} className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500">
                <option value="all">All</option>
                <option value="compliant">Compliant Only</option>
                <option value="violation">Violations Only</option>
              </select>
            </div>
          </div>
        </div>

        <div className="bg-white rounded-xl shadow-lg overflow-hidden">
          {loading ? (
            <div className="flex justify-center py-12"><Loader2 className="w-8 h-8 animate-spin text-blue-600" /></div>
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead className="bg-gray-50">
                    <tr>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">ID</th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Station</th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Source</th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Date & Time</th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Detected</th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Missing</th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Status</th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Alert</th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="bg-white divide-y divide-gray-200">
                    {filteredInspections.map((inspection) => (
                      <tr key={inspection.id} className="hover:bg-gray-50">
                        <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900">#{inspection.id}</td>
                        <td className="px-6 py-4 whitespace-nowrap">
                          <div className="text-sm font-medium text-gray-900">{inspection.station?.name || 'Unknown'}</div>
                          <div className="text-sm text-gray-500">{inspection.station?.code}</div>
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">{getSourceName(inspection.camera_id)}</td>
                        <td className="px-6 py-4 whitespace-nowrap">
                          <div className="text-sm text-gray-900">{new Date(inspection.created_at).toLocaleDateString()}</div>
                          <div className="text-sm text-gray-500">{new Date(inspection.created_at).toLocaleTimeString()}</div>
                        </td>
                        <td className="px-6 py-4">
                          <div className="flex flex-wrap gap-1">
                            {inspection.detected_items && inspection.detected_items.length > 0 ? (
                              inspection.detected_items.map((item, i) => <span key={i} className="px-2 py-1 bg-green-100 text-green-800 text-xs rounded-full">{item}</span>)
                            ) : <span className="text-gray-400 text-xs">—</span>}
                          </div>
                        </td>
                        <td className="px-6 py-4">
                          <div className="flex flex-wrap gap-1">
                            {inspection.missing_items.map((item, i) => <span key={i} className="px-2 py-1 bg-red-100 text-red-800 text-xs rounded-full">{item}</span>)}
                          </div>
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap">
                          <div className="flex items-center">
                            {getComplianceIcon(inspection.is_compliant)}
                            <span className="ml-2 text-sm text-gray-900">{inspection.is_compliant ? 'Compliant' : 'Violation'}</span>
                          </div>
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap">
                          {inspection.alert_sent ? <span className="px-2 py-1 bg-yellow-100 text-yellow-800 text-xs rounded-full">Sent</span> : <span className="text-gray-400 text-xs">No</span>}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm">
                          <button onClick={() => handleViewDetails(inspection)} className="text-blue-600 hover:text-blue-900"><Eye className="w-5 h-5" /></button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {/* Pagination unchanged */}
              <div className="bg-white px-4 py-3 flex items-center justify-between border-t border-gray-200 sm:px-6">
                <div className="flex-1 flex justify-between sm:hidden">
                  <button onClick={() => setCurrentPage(p => Math.max(1, p - 1))} disabled={currentPage === 1} className="relative inline-flex items-center px-4 py-2 border border-gray-300 text-sm font-medium rounded-md text-gray-700 bg-white hover:bg-gray-50 disabled:opacity-50">Previous</button>
                  <button onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))} disabled={currentPage === totalPages} className="ml-3 relative inline-flex items-center px-4 py-2 border border-gray-300 text-sm font-medium rounded-md text-gray-700 bg-white hover:bg-gray-50 disabled:opacity-50">Next</button>
                </div>
                <div className="hidden sm:flex-1 sm:flex sm:items-center sm:justify-between">
                  <div>
                    <p className="text-sm text-gray-700">
                      Showing <span className="font-medium">{((currentPage - 1) * itemsPerPage) + 1}</span> to{' '}
                      <span className="font-medium">{Math.min(currentPage * itemsPerPage, filteredInspections.length)}</span>{' '}
                      of <span className="font-medium">{filteredInspections.length}</span> results
                    </p>
                  </div>
                  <div>
                    <nav className="relative z-0 inline-flex rounded-md shadow-sm -space-x-px">
                      <button onClick={() => setCurrentPage(1)} disabled={currentPage === 1} className="relative inline-flex items-center px-2 py-2 rounded-l-md border border-gray-300 bg-white text-sm font-medium text-gray-500 hover:bg-gray-50 disabled:opacity-50">
                        <ChevronLeft className="h-5 w-5" /><ChevronLeft className="h-5 w-5 -ml-3" />
                      </button>
                      <button onClick={() => setCurrentPage(p => Math.max(1, p - 1))} disabled={currentPage === 1} className="relative inline-flex items-center px-2 py-2 border border-gray-300 bg-white text-sm font-medium text-gray-500 hover:bg-gray-50 disabled:opacity-50">
                        <ChevronLeft className="h-5 w-5" />
                      </button>
                      <span className="relative inline-flex items-center px-4 py-2 border border-gray-300 bg-white text-sm font-medium text-gray-700">
                        Page {currentPage} of {totalPages}
                      </span>
                      <button onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))} disabled={currentPage === totalPages} className="relative inline-flex items-center px-2 py-2 border border-gray-300 bg-white text-sm font-medium text-gray-500 hover:bg-gray-50 disabled:opacity-50">
                        <ChevronRight className="h-5 w-5" />
                      </button>
                      <button onClick={() => setCurrentPage(totalPages)} disabled={currentPage === totalPages} className="relative inline-flex items-center px-2 py-2 rounded-r-md border border-gray-300 bg-white text-sm font-medium text-gray-500 hover:bg-gray-50 disabled:opacity-50">
                        <ChevronRight className="h-5 w-5" /><ChevronRight className="h-5 w-5 -ml-3" />
                      </button>
                    </nav>
                  </div>
                </div>
              </div>
            </>
          )}
        </div>

        {showModal && selectedInspection && (
          <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
            <div className="bg-white rounded-xl shadow-xl max-w-3xl w-full max-h-[90vh] overflow-y-auto">
              <div className="p-6">
                <div className="flex justify-between items-center mb-6">
                  <h2 className="text-2xl font-bold text-gray-900">Inspection Details #{selectedInspection.id}</h2>
                  <button onClick={() => setShowModal(false)} className="text-gray-400 hover:text-gray-600"><XCircle className="w-6 h-6" /></button>
                </div>
                <div className="space-y-6">
                  <div className={`p-4 rounded-lg ${selectedInspection.is_compliant ? 'bg-green-50 border border-green-200' : 'bg-red-50 border border-red-200'}`}>
                    <div className="flex items-center">
                      {selectedInspection.is_compliant ? <CheckCircle className="w-6 h-6 text-green-600 mr-3" /> : <AlertTriangle className="w-6 h-6 text-red-600 mr-3" />}
                      <div>
                        <h3 className={`font-semibold ${selectedInspection.is_compliant ? 'text-green-800' : 'text-red-800'}`}>
                          {selectedInspection.is_compliant ? 'PPE Compliant' : 'PPE Violation Detected'}
                        </h3>
                        <p className="text-sm text-gray-600">{new Date(selectedInspection.created_at).toLocaleString()}</p>
                      </div>
                    </div>
                  </div>
                  <div className="bg-gray-50 p-4 rounded-lg">
                    <h4 className="font-medium mb-3 flex items-center"><MapPin className="w-4 h-4 mr-2 text-gray-500" />Station & Source Information</h4>
                    <div className="grid grid-cols-2 gap-4">
                      <div><p className="text-sm text-gray-500">Station Name</p><p className="font-medium">{selectedInspection.station?.name}</p></div>
                      <div><p className="text-sm text-gray-500">Source</p><p className="font-medium">{getSourceName(selectedInspection.camera_id)}</p></div>
                      <div><p className="text-sm text-gray-500">Station Code</p><p className="font-medium">{selectedInspection.station?.code}</p></div>
                      <div><p className="text-sm text-gray-500">Location</p><p className="font-medium">{selectedInspection.station?.location || 'N/A'}</p></div>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-6">
                    <div><h4 className="font-medium mb-3">Detected Items</h4><div className="bg-green-50 p-4 rounded-lg">{selectedInspection.detected_items.length > 0 ? <div className="flex flex-wrap gap-2">{selectedInspection.detected_items.map((item, i) => <span key={i} className="px-3 py-1 bg-green-200 text-green-800 rounded-full text-sm">{item}</span>)}</div> : <p className="text-gray-500 text-sm">No items detected</p>}</div></div>
                    <div><h4 className="font-medium mb-3">Missing Items</h4><div className="bg-red-50 p-4 rounded-lg">{selectedInspection.missing_items.length > 0 ? <div className="flex flex-wrap gap-2">{selectedInspection.missing_items.map((item, i) => <span key={i} className="px-3 py-1 bg-red-200 text-red-800 rounded-full text-sm">{item} ⚠️</span>)}</div> : <p className="text-gray-500 text-sm">No missing items</p>}</div></div>
                  </div>
                  <div className="border-t border-gray-200 pt-4">
                    <h4 className="font-medium mb-3">Additional Information</h4>
                    <div className="grid grid-cols-2 gap-4 text-sm">
                      <div><span className="text-gray-500">Source Type:</span><span className="ml-2 font-medium capitalize">{selectedInspection.source}</span></div>
                      <div><span className="text-gray-500">Confidence:</span><span className="ml-2 font-medium">{selectedInspection.confidence ? `${(selectedInspection.confidence * 100).toFixed(1)}%` : 'N/A'}</span></div>
                      <div><span className="text-gray-500">Processing Time:</span><span className="ml-2 font-medium">{selectedInspection.processing_time ? `${selectedInspection.processing_time.toFixed(2)}s` : 'N/A'}</span></div>
                      <div><span className="text-gray-500">Alert Sent:</span><span className="ml-2 font-medium">{selectedInspection.alert_sent ? 'Yes' : 'No'}</span></div>
                    </div>
                  </div>
                </div>
                <div className="mt-6 flex justify-end">
                  <button onClick={() => setShowModal(false)} className="px-6 py-2 bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200 transition">Close</button>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default HistoryPage;