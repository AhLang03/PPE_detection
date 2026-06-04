// frontend/src/components/dashboard/RecentDetections.tsx
import React, { useEffect, useState } from 'react';

interface Detection {
  id: number;
  station_name: string;
  result: string;
  missing_items: string[];
  timestamp: string;
}

interface RecentDetectionsProps {
  limit?: number;
}

const RecentDetections: React.FC<RecentDetectionsProps> = ({ limit = 10 }) => {
  const [detections, setDetections] = useState<Detection[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const fetchRecent = async () => {
      try {
        // In RecentDetections.tsx, the fetch URL should be:
        const response = await fetch(`/api/dashboard/recent-activity?limit=${limit}`);
        if (!response.ok) throw new Error('Failed to fetch');
        const data = await response.json();
        setDetections(data);
      } catch (err) {
        setError('Could not load recent detections');
        console.error(err);
      } finally {
        setLoading(false);
      }
    };
    fetchRecent();
  }, [limit]);

  if (loading) return <div className="animate-pulse">Loading recent detections...</div>;
  if (error) return <div className="text-red-500">{error}</div>;
  if (detections.length === 0) return <div className="text-gray-500">No recent detections</div>;

  return (
    <div className="overflow-x-auto">
      <table className="min-w-full divide-y divide-gray-200">
        <thead className="bg-gray-50">
          <tr>
            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Station</th>
            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Result</th>
            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Missing Items</th>
            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Time</th>
          </tr>
        </thead>
        <tbody className="bg-white divide-y divide-gray-200">
          {detections.map((det) => (
            <tr key={det.id}>
              <td className="px-6 py-4 whitespace-nowrap">{det.station_name}</td>
              <td className="px-6 py-4 whitespace-nowrap">
                <span className={`px-2 py-1 rounded-full text-xs ${
                  det.result === 'Compliant' ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'
                }`}>
                  {det.result}
                </span>
              </td>
              <td className="px-6 py-4">{det.missing_items.join(', ') || 'None'}</td>
              <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                {new Date(det.timestamp).toLocaleString()}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
};

export default RecentDetections;