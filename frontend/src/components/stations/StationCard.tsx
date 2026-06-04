// frontend/src/components/stations/StationCard.tsx
import React from 'react';
import { MapPin, HardHat, CheckCircle, XCircle, Edit2, Trash2 } from 'lucide-react';
import { Station } from '../../types';

interface StationCardProps {
  station: Station;
  onEdit?: (station: Station) => void;
  onDelete?: (id: number) => void;
  onToggleActive?: (station: Station) => void;
}

const StationCard: React.FC<StationCardProps> = ({
  station,
  onEdit,
  onDelete,
  onToggleActive
}) => {
  return (
    <div className={`bg-white rounded-xl shadow-lg overflow-hidden border-2 ${
      station.is_active ? 'border-green-200' : 'border-gray-200 opacity-75'
    }`}>
      {/* Header */}
      <div className={`p-4 ${
        station.is_active ? 'bg-green-50' : 'bg-gray-50'
      } border-b flex justify-between items-start`}>
        <div>
          <h3 className="font-semibold text-lg">{station.name}</h3>
          <p className="text-sm text-gray-600">Code: {station.code}</p>
        </div>
        <div className="flex items-center space-x-2">
          {onEdit && (
            <button
              onClick={() => onEdit(station)}
              className="p-1 hover:bg-white rounded-lg text-blue-600"
              title="Edit station"
            >
              <Edit2 className="w-4 h-4" />
            </button>
          )}
          {onDelete && (
            <button
              onClick={() => onDelete(station.id)}
              className="p-1 hover:bg-white rounded-lg text-red-600"
              title="Delete station"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          )}
          {onToggleActive && (
            <button
              onClick={() => onToggleActive(station)}
              className={`p-1 hover:bg-white rounded-lg ${
                station.is_active ? 'text-green-600' : 'text-gray-400'
              }`}
              title={station.is_active ? 'Deactivate station' : 'Activate station'}
            >
              {station.is_active ? (
                <CheckCircle className="w-4 h-4" />
              ) : (
                <XCircle className="w-4 h-4" />
              )}
            </button>
          )}
        </div>
      </div>

      {/* Content */}
      <div className="p-4 space-y-3">
        {/* Location */}
        <div className="flex items-start space-x-2">
          <MapPin className="w-4 h-4 text-gray-400 mt-1" />
          <div>
            <p className="text-sm text-gray-600">Location</p>
            <p className="font-medium">{station.location}</p>
          </div>
        </div>

        {/* Description */}
        {station.description && (
          <p className="text-sm text-gray-600 bg-gray-50 p-2 rounded">
            {station.description}
          </p>
        )}

        {/* Requirements */}
        <div>
          <div className="flex items-center space-x-2 mb-2">
            <HardHat className="w-4 h-4 text-gray-400" />
            <span className="text-sm text-gray-600">Required PPE:</span>
          </div>
          <div className="flex flex-wrap gap-2">
            {station.requirements.map((req, idx) => (
              <span
                key={idx}
                className="px-2 py-1 bg-blue-100 text-blue-800 text-xs rounded-full"
              >
                {req}
              </span>
            ))}
          </div>
        </div>

        {/* Footer */}
        <div className="pt-2 flex items-center justify-between text-sm border-t">
          <span className="text-gray-500">
            Created: {new Date(station.created_at).toLocaleDateString()}
          </span>
          <span className={`px-2 py-1 rounded-full text-xs ${
            station.is_active 
              ? 'bg-green-100 text-green-800' 
              : 'bg-gray-100 text-gray-600'
          }`}>
            {station.is_active ? 'Active' : 'Inactive'}
          </span>
        </div>
      </div>
    </div>
  );
};

export default StationCard;