// frontend/src/pages/SettingsPage.tsx
import React, { useState, useEffect } from 'react';
import { 
  Save, 
  Bell, 
  Shield, 
  Camera, 
  HardHat,
  AlertTriangle,
  CheckCircle,
  RefreshCw,
  Eye,
  EyeOff,
  Loader2
} from 'lucide-react';
import Navbar from '../components/common/Navbar';
import { settingsApi } from '../api/settings';
import { telegramApi } from '../api/telegram';
import { PPE_CLASSES, STATION_REQUIREMENTS } from '../types';

interface Settings {
  telegram_enabled: boolean;
  telegram_bot_token: string;
  telegram_chat_id: string;
  confidence_threshold: number;
  model_path: string;
  auto_alert: boolean;
  alert_frequency: 'immediate' | 'hourly' | 'daily';
  notification_email?: string;
}

const SettingsPage: React.FC = () => {
  const [settings, setSettings] = useState<Settings>({
    telegram_enabled: false,
    telegram_bot_token: '',
    telegram_chat_id: '',
    confidence_threshold: 0.5,
    model_path: 'yolo_model/yolo11m.pt',
    auto_alert: true,
    alert_frequency: 'immediate'
  });

  const [showToken, setShowToken] = useState(false);
  const [showChatId, setShowChatId] = useState(false);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{success: boolean; message: string} | null>(null);
  const [activeTab, setActiveTab] = useState<'general' | 'telegram' | 'model' | 'stations'>('general');

  useEffect(() => {
    loadSettings();
  }, []);

  const loadSettings = async () => {
    try {
      setLoading(true);
      const data = await settingsApi.getSettings();
      setSettings(data);
    } catch (error) {
      console.error('Failed to load settings:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleSave = async () => {
    try {
      setSaving(true);
      await settingsApi.updateSettings(settings);
      setTestResult({
        success: true,
        message: 'Settings saved successfully!'
      });
    } catch (error) {
      setTestResult({
        success: false,
        message: 'Failed to save settings'
      });
    } finally {
      setSaving(false);
      setTimeout(() => setTestResult(null), 3000);
    }
  };

  const handleTestTelegram = async () => {
    try {
      setTesting(true);
      setTestResult(null);
      const result = await telegramApi.testConnection();
      setTestResult({
        success: result.success,
        message: result.message || (result.success ? 'Connection successful!' : 'Connectin failed')
      });
    } catch (error) {
      setTestResult({
        success: false,
        message: 'Failed to connect to Telegram'
      });
    } finally {
      setTesting(false);
    }
  };

  const handleSendTestMessage = async () => {
    try {
      setTesting(true);
      const result = await telegramApi.sendTestMessage();
      setTestResult({
        success: true,
        message: result.message || 'Test message sent! Check your Telegram'
      });
    } catch (error) {
      setTestResult({
        success: false,
        message: 'Failed to send test message'
      });
    } finally {
      setTesting(false);
    }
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
    <div className="min-h-screen bg-gray-50">
      <Navbar />
      
      <div className="max-w-4xl mx-auto px-4 py-8">
        {/* Header */}
        <div className="flex justify-between items-center mb-8">
          <div>
            <h1 className="text-3xl font-bold text-gray-900">Settings</h1>
            <p className="text-gray-600 mt-2">
              Configure system parameters and integrations
            </p>
          </div>
          <button
            onClick={handleSave}
            disabled={saving}
            className="flex items-center space-x-2 px-6 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition disabled:opacity-50"
          >
            {saving ? (
              <>
                <Loader2 className="w-5 h-5 animate-spin" />
                <span>Saving...</span>
              </>
            ) : (
              <>
                <Save className="w-5 h-5" />
                <span>Save Changes</span>
              </>
            )}
          </button>
        </div>

        {/* Success/Error Message */}
        {testResult && (
          <div className={`mb-6 p-4 rounded-lg flex items-center space-x-2 ${
            testResult.success ? 'bg-green-50 text-green-700' : 'bg-red-50 text-red-700'
          }`}>
            {testResult.success ? (
              <CheckCircle className="w-5 h-5" />
            ) : (
              <AlertTriangle className="w-5 h-5" />
            )}
            <span>{testResult.message}</span>
          </div>
        )}

        {/* Tabs */}
        <div className="bg-white rounded-xl shadow-lg overflow-hidden">
          <div className="border-b border-gray-200">
            <nav className="flex space-x-8 px-6" aria-label="Tabs">
              <button
                onClick={() => setActiveTab('general')}
                className={`py-4 px-1 border-b-2 font-medium text-sm ${
                  activeTab === 'general'
                    ? 'border-blue-500 text-blue-600'
                    : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
                }`}
              >
                <Shield className="w-5 h-5 inline-block mr-2" />
                General
              </button>
              <button
                onClick={() => setActiveTab('telegram')}
                className={`py-4 px-1 border-b-2 font-medium text-sm ${
                  activeTab === 'telegram'
                    ? 'border-blue-500 text-blue-600'
                    : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
                }`}
              >
                <Bell className="w-5 h-5 inline-block mr-2" />
                Telegram Bot
              </button>
              <button
                onClick={() => setActiveTab('model')}
                className={`py-4 px-1 border-b-2 font-medium text-sm ${
                  activeTab === 'model'
                    ? 'border-blue-500 text-blue-600'
                    : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
                }`}
              >
                <Camera className="w-5 h-5 inline-block mr-2" />
                YOLO Model
              </button>
              <button
                onClick={() => setActiveTab('stations')}
                className={`py-4 px-1 border-b-2 font-medium text-sm ${
                  activeTab === 'stations'
                    ? 'border-blue-500 text-blue-600'
                    : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
                }`}
              >
                <HardHat className="w-5 h-5 inline-block mr-2" />
                Stations
              </button>
            </nav>
          </div>

          <div className="p-6">
            {/* General Settings */}
            {activeTab === 'general' && (
              <div className="space-y-6">
                <div>
                  <h3 className="text-lg font-medium mb-4">General Configuration</h3>
                  <div className="space-y-4">
                    <div className="flex items-center justify-between p-4 bg-gray-50 rounded-lg">
                      <div>
                        <p className="font-medium">Automatic Alerts</p>
                        <p className="text-sm text-gray-500">Send alerts automatically when violations are detected</p>
                      </div>
                      <label className="relative inline-flex items-center cursor-pointer">
                        <input
                          type="checkbox"
                          checked={settings.auto_alert}
                          onChange={(e) => setSettings({...settings, auto_alert: e.target.checked})}
                          className="sr-only peer"
                        />
                        <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-blue-300 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-blue-600"></div>
                      </label>
                    </div>

                    {settings.auto_alert && (
                      <div className="ml-8">
                        <label className="block text-sm font-medium text-gray-700 mb-2">
                          Alert Frequency
                        </label>
                        <select
                          value={settings.alert_frequency}
                          onChange={(e) => setSettings({...settings, alert_frequency: e.target.value as any})}
                          className="w-full md:w-64 px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                        >
                          <option value="immediate">Immediate</option>
                          <option value="hourly">Hourly Summary</option>
                          <option value="daily">Daily Summary</option>
                        </select>
                      </div>
                    )}

                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-2">
                        Notification Email (Optional)
                      </label>
                      <input
                        type="email"
                        value={settings.notification_email || ''}
                        onChange={(e) => setSettings({...settings, notification_email: e.target.value})}
                        placeholder="admin@example.com"
                        className="w-full md:w-96 px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                      />
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Telegram Settings */}
            {activeTab === 'telegram' && (
              <div className="space-y-6">
                <div>
                  <h3 className="text-lg font-medium mb-4">Telegram Bot Configuration</h3>
                  
                  <div className="space-y-4">
                    <div className="flex items-center justify-between p-4 bg-gray-50 rounded-lg">
                      <div>
                        <p className="font-medium">Enable Telegram Bot</p>
                        <p className="text-sm text-gray-500">Send alerts to Telegram channel</p>
                      </div>
                      <label className="relative inline-flex items-center cursor-pointer">
                        <input
                          type="checkbox"
                          checked={settings.telegram_enabled}
                          onChange={(e) => setSettings({...settings, telegram_enabled: e.target.checked})}
                          className="sr-only peer"
                        />
                        <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-blue-300 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-blue-600"></div>
                      </label>
                    </div>

                    {settings.telegram_enabled && (
                      <>
                        <div>
                          <label className="block text-sm font-medium text-gray-700 mb-2">
                            Bot Token
                          </label>
                          <div className="relative">
                            <input
                              type={showToken ? 'text' : 'password'}
                              value={settings.telegram_bot_token}
                              onChange={(e) => setSettings({...settings, telegram_bot_token: e.target.value})}
                              placeholder="1234567890:ABCdefGHIjklMNOpqrsTUVwxyz"
                              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 pr-10"
                            />
                            <button
                              onClick={() => setShowToken(!showToken)}
                              className="absolute right-3 top-2.5 text-gray-400 hover:text-gray-600"
                            >
                              {showToken ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                            </button>
                          </div>
                          <p className="text-xs text-gray-500 mt-1">
                            Get from <a href="https://t.me/BotFather" target="_blank" rel="noopener noreferrer" className="text-blue-600 hover:underline">@BotFather</a>
                          </p>
                        </div>

                        <div>
                          <label className="block text-sm font-medium text-gray-700 mb-2">
                            Chat ID
                          </label>
                          <div className="relative">
                            <input
                              type={showChatId ? 'text' : 'password'}
                              value={settings.telegram_chat_id}
                              onChange={(e) => setSettings({...settings, telegram_chat_id: e.target.value})}
                              placeholder="-123456789"
                              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 pr-10"
                            />
                            <button
                              onClick={() => setShowChatId(!showChatId)}
                              className="absolute right-3 top-2.5 text-gray-400 hover:text-gray-600"
                            >
                              {showChatId ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                            </button>
                          </div>
                          <p className="text-xs text-gray-500 mt-1">
                            Get from <a href="https://t.me/userinfobot" target="_blank" rel="noopener noreferrer" className="text-blue-600 hover:underline">@userinfobot</a>
                          </p>
                        </div>

                        <div className="flex space-x-4 pt-4">
                          <button
                            onClick={handleTestTelegram}
                            disabled={testing}
                            className="flex items-center space-x-2 px-4 py-2 bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200 transition disabled:opacity-50"
                          >
                            {testing ? (
                              <Loader2 className="w-4 h-4 animate-spin" />
                            ) : (
                              <RefreshCw className="w-4 h-4" />
                            )}
                            <span>Test Connection</span>
                          </button>
                          <button
                            onClick={handleSendTestMessage}
                            disabled={testing}
                            className="flex items-center space-x-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition disabled:opacity-50"
                          >
                            <Bell className="w-4 h-4" />
                            <span>Send Test Message</span>
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* Model Settings */}
            {activeTab === 'model' && (
              <div className="space-y-6">
                <h3 className="text-lg font-medium mb-4">YOLO Model Configuration</h3>
                
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Model Path
                  </label>
                  <input
                    type="text"
                    value={settings.model_path}
                    onChange={(e) => setSettings({...settings, model_path: e.target.value})}
                    className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                  <p className="text-xs text-gray-500 mt-1">
                    Path to YOLO model file (.pt)
                  </p>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Confidence Threshold: {settings.confidence_threshold}
                  </label>
                  <input
                    type="range"
                    min="0.1"
                    max="0.9"
                    step="0.05"
                    value={settings.confidence_threshold}
                    onChange={(e) => setSettings({...settings, confidence_threshold: parseFloat(e.target.value)})}
                    className="w-full"
                  />
                  <div className="flex justify-between text-xs text-gray-500 mt-1">
                    <span>Lower (more detections)</span>
                    <span>Higher (fewer false positives)</span>
                  </div>
                </div>

                <div className="bg-gray-50 p-4 rounded-lg">
                  <h4 className="font-medium mb-2">Available Classes</h4>
                  <div className="grid grid-cols-2 md:grid-cols-3 gap-2">
                    {PPE_CLASSES.map((cls, index) => (
                      <div key={index} className="flex items-center space-x-2 text-sm">
                        <span className="w-2 h-2 bg-blue-600 rounded-full"></span>
                        <span>{cls}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* Stations Settings */}
            {activeTab === 'stations' && (
              <div className="space-y-6">
                <h3 className="text-lg font-medium mb-4">Station PPE Requirements</h3>
                
                {Object.entries(STATION_REQUIREMENTS).map(([station, requirements]) => (
                  <div key={station} className="border border-gray-200 rounded-lg p-4">
                    <h4 className="font-medium capitalize mb-3">
                      {station.replace(/_/g, ' ')}
                    </h4>
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
                      {PPE_CLASSES.filter(c => c !== 'person').map(item => (
                        <label key={item} className="flex items-center space-x-2">
                          <input
                            type="checkbox"
                            checked={
                              Array.isArray(requirements)
                              ? requirements.includes(item)
                              : requirements.normal.includes(item)
                            }
                            onChange={() => {
                              // This would update the requirements
                              console.log('Toggle', item, 'for', station);
                            }}
                            className="rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                          />
                          <span className="text-sm">{item}</span>
                        </label>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default SettingsPage;