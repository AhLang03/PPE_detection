// frontend/src/components/detection/DetectionResult.tsx
import React from 'react';
import {
  CheckCircle,
  AlertTriangle,
  User,
  Clock,
  MapPin,
  Shield,
  Eye,
  Download,
  X
} from 'lucide-react';
import { DetectionResponse, Station } from '../../types';
// import LoadingSpinner from '../common/LoadingSpinner';

interface DetectionResultProps {
  detection: DetectionResponse | null;
  // isLoading?: boolean;
  station?: Station | null;
  onClose?: () => void;
  onClear?: () => void;
  showDetails?: boolean;
}

const DetectionResult: React.FC<DetectionResultProps> = ({
  detection,
  // isLoading = false,
  station,
  onClose,
  onClear,
  showDetails = true
}) => {
  const formatRequirement = (item: string): string => {
    if (item.includes("_or_")) {
      return item.split("_or_").map(o => o.replace(/-/g, ' ').replace(/_/g, ' ')).join(" or ");
    }
    return item.replace(/-/g, ' ').replace(/_/g, ' ');
  };

  const isOrCondition = (item: string) => item.includes("_or_");

  const getItemIcon = (item: string): string => {
    if (item.includes("safety_helmet") || item.includes("weld_helmet")) return "⛑️";
    if (item.includes("safety_boots")) return "👢";
    if (item.includes("safety_gloves")) return "🧤";
    if (item.includes("safety_belt")) return "🔗";
    if (item.includes("safety_goggles")) return "🥽";
    if (item.includes("face_mask")) return "😷";
    if (item.includes("denim_jacket")) return "🧥";
    if (item.includes("good_strap")) return "🔗";
    if (item.includes("person")) return "👤";
    return "🛡️";
  };

  // // ✅ Loading state
  // if (isLoading) {
  //   return (
  //     <div className="bg-white rounded-xl shadow-lg p-8">
  //       <LoadingSpinner size="lg" text="Processing detection..." />
  //     </div>
  //   );
  // }

  // ✅ No detection — return null (nothing shown)
  if (!detection) return null;

  const isCompliant = detection.missing_items.length === 0;

  return (
    <div className="bg-white rounded-xl shadow-lg overflow-hidden">
      {/* Header */}
      <div className={`p-4 ${isCompliant ? 'bg-green-600' : 'bg-red-600'} text-white relative`}>
        {onClose && (
          <button onClick={onClose} className="absolute right-4 top-4 text-white hover:text-gray-200">
            <X className="w-5 h-5" />
          </button>
        )}
        <div className="flex items-center justify-between">
          <div className="flex items-center space-x-3">
            {isCompliant ? <CheckCircle className="w-8 h-8" /> : <AlertTriangle className="w-8 h-8" />}
            <div>
              <h3 className="font-semibold text-lg">
                {isCompliant ? 'PPE Compliant' : 'PPE Violation Detected'}
              </h3>
              <p className="text-sm opacity-90">Inspection #{detection.inspection_id}</p>
            </div>
          </div>
          {onClear && (
            <button
              onClick={onClear}
              className="text-white text-sm px-2 py-1 rounded bg-white/20 hover:bg-white/30 transition"
            >
              Clear
            </button>
          )}
        </div>
      </div>

      {/* Content */}
      <div className="p-6">
        {station && (
          <div className="mb-4 p-3 bg-gray-50 rounded-lg">
            <div className="flex items-center text-sm text-gray-600 mb-1">
              <MapPin className="w-4 h-4 mr-1" />
              <span className="font-medium">{station.name}</span>
              <span className="ml-2 text-xs text-gray-500">({station.code})</span>
            </div>
            <div className="flex items-center text-sm text-gray-600">
              <Clock className="w-4 h-4 mr-1" />
              <span>{new Date().toLocaleTimeString()}</span>
            </div>
          </div>
        )}

        <div className="mb-4 flex items-center justify-between p-3 bg-blue-50 rounded-lg">
          <div className="flex items-center text-blue-700">
            <User className="w-5 h-5 mr-2" />
            <span className="font-medium">People Detected</span>
          </div>
          <span className="text-2xl font-bold text-blue-700">{detection.people_count}</span>
        </div>

        <div className="mb-4">
          <h4 className="text-sm font-medium text-gray-700 mb-2 flex items-center">
            <Shield className="w-4 h-4 mr-1 text-green-600" />
            Detected Items
          </h4>
          <div className="flex flex-wrap gap-2">
            {detection.detected_items.map((item, i) => (
              <span key={i} className="px-3 py-1 bg-green-100 text-green-800 rounded-full text-sm flex items-center gap-1">
                <span>{getItemIcon(item)}</span>
                <span>{formatRequirement(item)}</span>
              </span>
            ))}
            {detection.detected_items.length === 0 && (
              <span className="text-sm text-gray-500">No items detected</span>
            )}
          </div>
        </div>

        {detection.missing_items.length > 0 && (
          <div className="mb-4">
            <h4 className="text-sm font-medium text-red-700 mb-2 flex items-center">
              <AlertTriangle className="w-4 h-4 mr-1" />
              Missing Required Items
            </h4>
            <div className="flex flex-wrap gap-2">
              {detection.missing_items.map((item, i) =>
                isOrCondition(item) ? (
                  <div key={i} className="px-3 py-1 bg-purple-100 text-purple-800 rounded-full text-sm font-medium flex items-center gap-1 border border-purple-200">
                    <span>🔄</span>
                    <span>{formatRequirement(item)}</span>
                    <span className="text-xs text-purple-600">(Either)</span>
                  </div>
                ) : (
                  <span key={i} className="px-3 py-1 bg-red-100 text-red-800 rounded-full text-sm font-medium flex items-center gap-1">
                    <span>{getItemIcon(item)}</span>
                    <span>{formatRequirement(item)}</span>
                    <span>⚠️</span>
                  </span>
                )
              )}
            </div>
          </div>
        )}

        {detection.alert_sent && (
          <div className="mt-4 p-3 bg-yellow-50 border border-yellow-200 rounded-lg">
            <div className="flex items-center text-yellow-800">
              <AlertTriangle className="w-4 h-4 mr-2" />
              <span className="text-sm font-medium">Telegram alert sent</span>
            </div>
          </div>
        )}

        {detection.annotated_image && showDetails && (
          <div className="mt-4">
            <h4 className="text-sm font-medium text-gray-700 mb-2">Detection Result</h4>
            <div className="border border-gray-200 rounded-lg overflow-hidden">
              <img src={`data:image/jpeg;base64,${detection.annotated_image}`} alt="Detection result" className="w-full h-auto" />
            </div>
          </div>
        )}

        {showDetails && (
          <div className="mt-4 flex space-x-2">
            {detection.annotated_image && (
              <button
                onClick={() => {
                  const link = document.createElement('a');
                  link.href = `data:image/jpeg;base64,${detection.annotated_image}`;
                  link.download = `detection_${detection.inspection_id}.jpg`;
                  link.click();
                }}
                className="flex items-center space-x-1 px-3 py-2 bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200 transition text-sm"
              >
                <Download className="w-4 h-4" />
                <span>Save Image</span>
              </button>
            )}
            <button
              onClick={() => window.open(`/history?id=${detection.inspection_id}`, '_blank')}
              className="flex items-center space-x-1 px-3 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition text-sm"
            >
              <Eye className="w-4 h-4" />
              <span>View Details</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

export default DetectionResult;