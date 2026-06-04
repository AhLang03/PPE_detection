// frontend/src/pages/StationsPage.tsx
import React, { useState, useEffect } from 'react';
import {
  Plus,
  Edit2,
  Trash2,
  MapPin,
  HardHat,
  CheckCircle,
  XCircle,
  Save,
  X,
  Loader2,
  Search,
  Shield
} from 'lucide-react';
import Navbar from '../components/common/Navbar';
import { stationsApi } from '../api/stations';
import { Station, StationCreate } from '../types';

// Your 11 PPE classes from your model
const PPE_CLASSES = [
  { id: "denim_jacket", name: "Denim Jacket", icon: "🧥", category: "Clothing", color: "blue" },

  { id: "face_mask", name: "Face Mask", icon: "😷", category: "Respiratory", color: "red" },

  { id: "good_strap", name: "Good Strap", icon: "🔗", category: "Safety Gear", color: "purple" },

  { id: "motorcycle_helmets", name: "Motorcycle Helmet", icon: "🏍️", category: "Head Protection", color: "orange" },

  { id: "person", name: "Person", icon: "👤", category: "Detection", color: "slate" },

  { id: "safety_belt", name: "Safety Belt", icon: "🦺", category: "Fall Protection", color: "indigo" },

  { id: "safety_boots", name: "Safety Boots", icon: "👢", category: "Footwear", color: "amber" },

  { id: "safety_gloves", name: "Safety Gloves", icon: "🧤", category: "Hand Protection", color: "green" },

  { id: "safety_goggles", name: "Safety Goggles", icon: "🥽", category: "Eye Protection", color: "cyan" },

  { id: "safety_helmet", name: "Safety Helmet", icon: "⛑️", category: "Head Protection", color: "orange" },

  { id: "weld_helmet", name: "Weld Helmet", icon: "⚒️", category: "Eye Protection", color: "gray" }
];

// Helper functions
const isOrCondition = (item: string): boolean => item.includes("_or_");

const getOrConditionDisplay = (item: string): string => {
  const options = item.split("_or_");
  return options.map(opt => PPE_CLASSES.find(p => p.id === opt)?.name || opt).join(" or ");
};

const getPpeColor = (item: string): string => {
  const ppe = PPE_CLASSES.find(p => p.id === item);
  if (!ppe) return "gray";
  
  const colors: Record<string, string> = {
    amber: "bg-amber-50 text-amber-700 border-amber-200",
    blue: "bg-blue-50 text-blue-700 border-blue-200",
    cyan: "bg-cyan-50 text-cyan-700 border-cyan-200",
    purple: "bg-purple-50 text-purple-700 border-purple-200",
    orange: "bg-orange-50 text-orange-700 border-orange-200",
    indigo: "bg-indigo-50 text-indigo-700 border-indigo-200",
    gray: "bg-gray-50 text-gray-700 border-gray-200",
    slate: "bg-slate-50 text-slate-700 border-slate-200",
    green: "bg-green-50 text-green-700 border-green-200",
    red: "bg-red-50 text-red-700 border-red-200"
  };
  return colors[ppe.color] || colors.gray;
};

// Pre-defined stations
const DEFAULT_STATIONS = [
  {
    name: "Site Entrance",
    code: "ENT",
    location: "Main Building Entrance",
    description:
      "Base PPE: safety_helmet, good_strap, safety_boots. If motorcycle_helmet is worn, only safety_boots is required.",
    requirements: ["person", "safety_helmet", "good_strap", "safety_boots"], // list all normally needed
  },
  {
    name: "Cleaning Station",
    code: "CLN",
    location: "Building B - Level 2",
    description: "Chemical handling area. Respiratory protection mandatory.",
    requirements: ["person", "safety_helmet", "good_strap", "safety_boots", "face_mask"],
  },
  {
    name: "Cutting Station",
    code: "CUT",
    location: "Building A - Level 1",
    description: "Metal fabrication and welding. Full protective gear required.",
    requirements: [
      "person",
      "denim_jacket",
      "safety_helmet",
      "good_strap",
      "safety_boots",
      "safety_gloves",
      "weld_helmet",
    ],
  },
  {
    name: "Working at Height",
    code: "HGT",
    location: "Building A - Level 3",
    description: "Elevated work platforms. Fall arrest mandatory.",
    requirements: ["person", "safety_helmet", "good_strap", "safety_boots", "safety_belt"],
  },
];

const StationsPage: React.FC = () => {
  const [stations, setStations] = useState<Station[]>([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [editingStation, setEditingStation] = useState<Station | null>(null);
  const [saving, setSaving] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [filterActive, setFilterActive] = useState<'all' | 'active' | 'inactive'>('all');
  const [formData, setFormData] = useState<StationCreate>({
    name: '',
    code: '',
    location: '',
    description: '',
    requirements: []
  });

  useEffect(() => {
    loadStations();
    createDefaultStationsIfNeeded();
  }, []);

  const createDefaultStationsIfNeeded = async () => {
    try {
      const existingStations = await stationsApi.getStations();
      if (existingStations.length === 0) {
        for (const station of DEFAULT_STATIONS) {
          await stationsApi.createStation(station);
        }
        await loadStations();
      }
    } catch (error) {
      console.error("Failed to create default stations:", error);
    }
  };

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

  const filteredStations = stations.filter(station => {
    const matchesSearch = station.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
                          station.code.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesActive = filterActive === 'all' ? true :
                          filterActive === 'active' ? station.is_active :
                          !station.is_active;
    return matchesSearch && matchesActive;
  });

  const handleAddNew = () => {
    setEditingStation(null);
    setFormData({
      name: '',
      code: '',
      location: '',
      description: '',
      requirements: []
    });
    setShowModal(true);
  };

  const handleEdit = (station: Station) => {
    setEditingStation(station);
    let requirements = [...station.requirements];
    
    if (requirements.includes("weld_helmet") && requirements.includes("eyes-with-goggles")) {
      requirements = requirements.filter(r => r !== "weld_helmet" && r !== "eyes-with-goggles");
      if (!requirements.includes("weld_helmet_or_eyes-with-goggles")) {
        requirements.push("weld_helmet_or_eyes-with-goggles");
      }
    }
    
    setFormData({
      name: station.name,
      code: station.code,
      location: station.location,
      description: station.description || '',
      requirements: requirements
    });
    setShowModal(true);
  };

  const handleDelete = async (id: number) => {
    if (!window.confirm('Are you sure you want to delete this station?')) return;
    try {
      await stationsApi.deleteStation(id);
      await loadStations();
    } catch (error) {
      console.error('Failed to delete station:', error);
    }
  };

  const handleToggleActive = async (station: Station) => {
    try {
      await stationsApi.updateStation(station.id, { is_active: !station.is_active });
      await loadStations();
    } catch (error) {
      console.error('Failed to update station:', error);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.name || !formData.code || !formData.location) {
      alert('Please fill in all required fields');
      return;
    }
    try {
      setSaving(true);
      if (editingStation) {
        await stationsApi.updateStation(editingStation.id, formData);
      } else {
        await stationsApi.createStation(formData);
      }
      await loadStations();
      setShowModal(false);
    } catch (error) {
      console.error('Failed to save station:', error);
    } finally {
      setSaving(false);
    }
  };

  const toggleOrCondition = () => {
    const orItem = "weld_helmet_or_eyes-with-goggles";
    setFormData(prev => {
      const newRequirements = [...prev.requirements];
      if (newRequirements.includes(orItem)) {
        return { ...prev, requirements: newRequirements.filter(r => r !== orItem) };
      } else {
        return {
          ...prev,
          requirements: [
            ...newRequirements.filter(r => r !== "weld_helmet" && r !== "eyes-with-goggles"),
            orItem
          ]
        };
      }
    });
  };

  const toggleRequirement = (itemId: string) => {
    if (itemId === "weld_helmet" || itemId === "eyes-with-goggles") return;
    
    setFormData(prev => ({
      ...prev,
      requirements: prev.requirements.includes(itemId)
        ? prev.requirements.filter(r => r !== itemId)
        : [...prev.requirements, itemId]
    }));
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50">
        <Navbar />
        <div className="flex items-center justify-center h-96">
          <Loader2 className="w-8 h-8 animate-spin text-blue-600" />
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-gray-50 to-gray-100">
      <Navbar />
      
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Header Section */}
        <div className="mb-8">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div>
              <h1 className="text-3xl font-bold bg-gradient-to-r from-gray-900 to-gray-700 bg-clip-text text-transparent">
                Safety Checkpoints
              </h1>
              <p className="text-gray-500 mt-1">Manage PPE requirements for each station</p>
            </div>
            <button
              onClick={handleAddNew}
              className="inline-flex items-center gap-2 px-5 py-2.5 bg-gradient-to-r from-blue-600 to-blue-700 text-white rounded-xl font-medium hover:from-blue-700 hover:to-blue-800 transition-all shadow-lg hover:shadow-xl transform hover:-translate-y-0.5"
            >
              <Plus className="w-5 h-5" />
              <span>New Station</span>
            </button>
          </div>
        </div>

        {/* Search and Filter Bar */}
        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-4 mb-6">
          <div className="flex flex-col sm:flex-row gap-4">
            <div className="flex-1 relative">
              <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-5 h-5 text-gray-400" />
              <input
                type="text"
                placeholder="Search stations by name or code..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full pl-10 pr-4 py-2.5 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              />
            </div>
            <div className="flex gap-2">
              <button
                onClick={() => setFilterActive('all')}
                className={`px-4 py-2 rounded-xl font-medium transition-all ${filterActive === 'all' ? 'bg-blue-600 text-white shadow-md' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'}`}
              >
                All
              </button>
              <button
                onClick={() => setFilterActive('active')}
                className={`px-4 py-2 rounded-xl font-medium transition-all ${filterActive === 'active' ? 'bg-green-600 text-white shadow-md' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'}`}
              >
                Active
              </button>
              <button
                onClick={() => setFilterActive('inactive')}
                className={`px-4 py-2 rounded-xl font-medium transition-all ${filterActive === 'inactive' ? 'bg-gray-600 text-white shadow-md' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'}`}
              >
                Inactive
              </button>
            </div>
          </div>
        </div>

        {/* Stations Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {filteredStations.map(station => (
            <div
              key={station.id}
              className={`group bg-white rounded-2xl shadow-lg hover:shadow-xl transition-all duration-300 overflow-hidden border ${station.is_active ? 'border-green-200' : 'border-gray-200 opacity-75'}`}
            >
              {/* Card Header */}
              <div className={`relative p-5 ${station.is_active ? 'bg-gradient-to-r from-green-50 to-emerald-50' : 'bg-gray-50'}`}>
                <div className="flex items-start justify-between">
                  <div className="flex-1">
                    <div className="flex items-center gap-3 mb-2">
                      <div className={`p-2 rounded-xl ${station.is_active ? 'bg-green-100' : 'bg-gray-200'}`}>
                        <HardHat className={`w-6 h-6 ${station.is_active ? 'text-green-700' : 'text-gray-500'}`} />
                      </div>
                      <div>
                        <h3 className="text-xl font-bold text-gray-900">{station.name}</h3>
                        <p className="text-sm font-mono text-gray-500 mt-0.5">{station.code}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 mt-2">
                      <span className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium ${station.is_active ? 'bg-green-100 text-green-700' : 'bg-gray-200 text-gray-600'}`}>
                        {station.is_active ? <CheckCircle className="w-3 h-3" /> : <XCircle className="w-3 h-3" />}
                        {station.is_active ? 'Active' : 'Inactive'}
                      </span>
                    </div>
                  </div>
                  <div className="flex gap-1">
                    <button
                      onClick={() => handleEdit(station)}
                      className="p-2 rounded-lg hover:bg-white/80 transition-colors"
                    >
                      <Edit2 className="w-4 h-4 text-gray-500 hover:text-blue-600" />
                    </button>
                    <button
                      onClick={() => handleDelete(station.id)}
                      className="p-2 rounded-lg hover:bg-white/80 transition-colors"
                    >
                      <Trash2 className="w-4 h-4 text-gray-500 hover:text-red-600" />
                    </button>
                    <button
                      onClick={() => handleToggleActive(station)}
                      className="p-2 rounded-lg hover:bg-white/80 transition-colors"
                    >
                      {station.is_active ? (
                        <XCircle className="w-4 h-4 text-gray-500 hover:text-orange-600" />
                      ) : (
                        <CheckCircle className="w-4 h-4 text-gray-500 hover:text-green-600" />
                      )}
                    </button>
                  </div>
                </div>
              </div>

              {/* Card Content */}
              <div className="p-5 space-y-4">
                {/* Location */}
                <div className="flex items-start gap-3">
                  <MapPin className="w-5 h-5 text-gray-400 mt-0.5" />
                  <div className="flex-1">
                    <p className="text-xs font-medium text-gray-400 uppercase tracking-wide">Location</p>
                    <p className="text-gray-700 mt-0.5">{station.location}</p>
                  </div>
                </div>

                {/* Description */}
                {station.description && (
                  <div className="bg-gray-50 rounded-xl p-3">
                    <p className="text-sm text-gray-600">{station.description}</p>
                  </div>
                )}

                {/* Requirements */}
                <div>
                  <div className="flex items-center gap-2 mb-3">
                    <Shield className="w-4 h-4 text-gray-500" />
                    <span className="text-xs font-semibold text-gray-600 uppercase tracking-wide">Required PPE</span>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {station.requirements.map((req, idx) => {
                      const ppe = PPE_CLASSES.find(p => p.id === req);
                      if (isOrCondition(req)) {
                        return (
                          <span
                            key={idx}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-purple-50 text-purple-700 rounded-xl text-sm font-medium border border-purple-200"
                          >
                            <span className="text-base">🔄</span>
                            <span>{getOrConditionDisplay(req)}</span>
                          </span>
                        );
                      }
                      return (
                        <span
                          key={idx}
                          className={`inline-flex items-center gap-1.5 px-3 py-1.5 ${getPpeColor(req)} rounded-xl text-sm font-medium`}
                        >
                          <span className="text-base">{ppe?.icon || '🛡️'}</span>
                          <span>{ppe?.name || req}</span>
                        </span>
                      );
                    })}
                    {station.requirements.length === 0 && (
                      <span className="text-sm text-gray-400 italic">No requirements configured</span>
                    )}
                  </div>
                </div>

                {/* Footer */}
                <div className="pt-3 border-t border-gray-100 flex justify-between items-center text-xs text-gray-400">
                  <span>Created {new Date(station.created_at).toLocaleDateString()}</span>
                  <span className="bg-gray-100 px-2 py-1 rounded-full">{station.requirements.length} items</span>
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* Empty State */}
        {filteredStations.length === 0 && (
          <div className="bg-white rounded-2xl shadow-sm p-12 text-center">
            <div className="w-20 h-20 bg-gray-100 rounded-full flex items-center justify-center mx-auto mb-4">
              <HardHat className="w-10 h-10 text-gray-400" />
            </div>
            <h3 className="text-lg font-semibold text-gray-900 mb-2">No stations found</h3>
            <p className="text-gray-500 mb-4">
              {searchTerm ? `No results for "${searchTerm}"` : "Get started by creating your first station"}
            </p>
            <button
              onClick={handleAddNew}
              className="inline-flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-xl hover:bg-blue-700 transition"
            >
              <Plus className="w-4 h-4" />
              <span>Add Station</span>
            </button>
          </div>
        )}

        {/* Modal */}
        {showModal && (
          <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-50 p-4">
            <div className="bg-white rounded-2xl shadow-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto">
              <form onSubmit={handleSubmit}>
                <div className="p-6 border-b border-gray-100">
                  <div className="flex justify-between items-center">
                    <h2 className="text-2xl font-bold text-gray-900">
                      {editingStation ? 'Edit Station' : 'Create New Station'}
                    </h2>
                    <button
                      type="button"
                      onClick={() => setShowModal(false)}
                      className="p-2 rounded-lg hover:bg-gray-100 transition-colors"
                    >
                      <X className="w-5 h-5 text-gray-500" />
                    </button>
                  </div>
                </div>

                <div className="p-6 space-y-5">
                  {/* Name */}
                  <div>
                    <label className="block text-sm font-semibold text-gray-700 mb-2">Station Name</label>
                    <input
                      type="text"
                      value={formData.name}
                      onChange={(e) => setFormData({...formData, name: e.target.value})}
                      className="w-full px-4 py-2.5 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                      placeholder="e.g., Site Entrance"
                      required
                    />
                  </div>

                  {/* Code */}
                  <div>
                    <label className="block text-sm font-semibold text-gray-700 mb-2">Station Code</label>
                    <input
                      type="text"
                      value={formData.code}
                      onChange={(e) => setFormData({...formData, code: e.target.value.toUpperCase()})}
                      className="w-full px-4 py-2.5 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent font-mono"
                      placeholder="e.g., ENT"
                      required
                      maxLength={10}
                    />
                    <p className="text-xs text-gray-400 mt-1">Unique identifier (uppercase letters)</p>
                  </div>

                  {/* Location */}
                  <div>
                    <label className="block text-sm font-semibold text-gray-700 mb-2">Location</label>
                    <input
                      type="text"
                      value={formData.location}
                      onChange={(e) => setFormData({...formData, location: e.target.value})}
                      className="w-full px-4 py-2.5 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                      placeholder="e.g., Main Building, Floor 1"
                      required
                    />
                  </div>

                  {/* Description */}
                  <div>
                    <label className="block text-sm font-semibold text-gray-700 mb-2">Description</label>
                    <textarea
                      value={formData.description}
                      onChange={(e) => setFormData({...formData, description: e.target.value})}
                      className="w-full px-4 py-2.5 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                      rows={3}
                      placeholder="Additional information about this station..."
                    />
                  </div>

                  {/* PPE Requirements */}
                  <div>
                    <label className="block text-sm font-semibold text-gray-700 mb-3">Required PPE Items</label>
                    <div className="bg-gray-50 rounded-xl p-4 max-h-80 overflow-y-auto">
                      <div className="grid grid-cols-2 gap-2">
                        {PPE_CLASSES.map(ppe => {
                          if (ppe.id === "weld_helmet" || ppe.id === "eyes-with-goggles") return null;
                          return (
                            <label key={ppe.id} className="flex items-center gap-3 p-2 rounded-lg hover:bg-white transition-colors cursor-pointer">
                              <input
                                type="checkbox"
                                checked={formData.requirements.includes(ppe.id)}
                                onChange={() => toggleRequirement(ppe.id)}
                                className="w-4 h-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                              />
                              <span className="text-sm flex items-center gap-2">
                                <span className="text-lg">{ppe.icon}</span>
                                <span className="text-gray-700">{ppe.name}</span>
                              </span>
                            </label>
                          );
                        })}
                        <label className="flex items-center gap-3 p-2 rounded-lg hover:bg-white transition-colors cursor-pointer">
                          <input
                            type="checkbox"
                            checked={formData.requirements.includes("weld_helmet_or_eyes-with-goggles")}
                            onChange={() => toggleOrCondition()}
                            className="w-4 h-4 rounded border-gray-300 text-purple-600 focus:ring-purple-500"
                          />
                          <span className="text-sm flex items-center gap-2">
                            <span className="text-lg">🔄</span>
                            <span className="text-gray-700">Welding Helmet OR Safety Goggles</span>
                            <span className="text-xs text-purple-500">(Either one)</span>
                          </span>
                        </label>
                      </div>
                    </div>
                    <p className="text-xs text-gray-400 mt-2">Select all PPE items required at this station</p>
                  </div>
                </div>

                <div className="p-6 border-t border-gray-100 flex justify-end gap-3">
                  <button
                    type="button"
                    onClick={() => setShowModal(false)}
                    className="px-5 py-2.5 border border-gray-200 text-gray-700 rounded-xl hover:bg-gray-50 transition font-medium"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="px-5 py-2.5 bg-gradient-to-r from-blue-600 to-blue-700 text-white rounded-xl hover:from-blue-700 hover:to-blue-800 transition font-medium shadow-md disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
                  >
                    {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                    <span>{saving ? 'Saving...' : 'Save Station'}</span>
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default StationsPage;