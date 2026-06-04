// frontend/src/components/stations/StationSelector.tsx
import React, { useState, useEffect, useRef } from 'react';
import { MapPin, ChevronDown, Check, HardHat } from 'lucide-react';
import { Station } from '../../types';

interface StationSelectorProps {
  stations: Station[];
  selectedStation: Station | null;
  onSelect: (station: Station) => void;
  disabled?: boolean;
  className?: string;
  placeholder?: string;
}

const StationSelector: React.FC<StationSelectorProps> = ({
  stations,
  selectedStation,
  onSelect,
  disabled = false,
  className = '',
  placeholder = 'Select a station'
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleSelect = (station: Station) => {
    onSelect(station);
    setIsOpen(false);
  };

  const activeStations = stations.filter(s => s.is_active);

  return (
    <div className={`relative ${className}`} ref={dropdownRef}>
      {/* Selector Button */}
      <button
        type="button"
        onClick={() => !disabled && setIsOpen(!isOpen)}
        disabled={disabled}
        className={`w-full flex items-center justify-between px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 ${
          disabled ? 'bg-gray-100 cursor-not-allowed' : 'bg-white hover:bg-gray-50'
        }`}
      >
        <div className="flex items-center space-x-2">
          <MapPin className="w-5 h-5 text-gray-400" />
          {selectedStation ? (
            <div className="text-left">
              <div className="font-medium text-gray-900">{selectedStation.name}</div>
              <div className="text-xs text-gray-500">{selectedStation.code}</div>
            </div>
          ) : (
            <span className="text-gray-500">{placeholder}</span>
          )}
        </div>
        <ChevronDown className={`w-5 h-5 text-gray-400 transition-transform ${
          isOpen ? 'transform rotate-180' : ''
        }`} />
      </button>

      {/* Dropdown */}
      {isOpen && (
        <div className="absolute z-50 w-full mt-1 bg-white border border-gray-200 rounded-lg shadow-lg max-h-96 overflow-y-auto">
          <div className="p-2">
            {activeStations.length === 0 ? (
              <div className="text-center py-8 text-gray-500">
                <HardHat className="w-8 h-8 mx-auto mb-2 opacity-30" />
                <p className="text-sm">No active stations</p>
              </div>
            ) : (
              activeStations.map((station) => (
                <button
                  key={station.id}
                  onClick={() => handleSelect(station)}
                  className={`w-full flex items-center justify-between px-3 py-2 rounded-lg hover:bg-gray-100 transition ${
                    selectedStation?.id === station.id ? 'bg-blue-50' : ''
                  }`}
                >
                  <div className="flex items-center space-x-3">
                    <MapPin className={`w-4 h-4 ${
                      selectedStation?.id === station.id ? 'text-blue-600' : 'text-gray-400'
                    }`} />
                    <div className="text-left">
                      <div className="font-medium text-gray-900">{station.name}</div>
                      <div className="text-xs text-gray-500">{station.code}</div>
                    </div>
                  </div>
                  {selectedStation?.id === station.id && (
                    <Check className="w-4 h-4 text-blue-600" />
                  )}
                </button>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default StationSelector;