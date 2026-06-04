// frontend/src/types/index.ts

// User types
export interface User {
  id: number;
  username: string;
  full_name?: string;
  is_active: boolean;
  created_at: string;
}

export interface LoginCredentials {
  username: string;
  password: string;
}

export interface AuthResponse {
  access_token: string;
  token_type: string;
}

// Station types
export interface Station {
  id: number;
  name: string;
  code: string;
  location: string;
  description?: string;
  requirements: string[];
  is_active: boolean;
  created_at: string;
  updated_at?: string;
}

export interface StationCreate {
  name: string;
  code: string;
  location: string;
  description?: string;
  requirements: string[];
}

export interface StationUpdate {
  name?: string;
  location?: string;
  description?: string;
  requirements?: string[];
  is_active?: boolean;
}

// Detection/Inspection types
export interface Inspection {
  id: number;
  station_id: number;
  station?: Station;
  detected_items: string[];
  missing_items: string[];
  people_count: number;
  is_compliant: boolean;
  image_path?: string;
  video_path?: string;
  screenshot_path?: string;
  source: string;
  confidence?: number;
  processing_time?: number;
  alert_sent: boolean;
  alert_time?: string;
  created_at: string;
  camera_id?: number;
}

export interface DetectionResponse {
  success: boolean;
  inspection_id?: number;
  detected_items: string[];
  missing_items: string[];
  is_compliant: boolean;
  people_count: number;
  annotated_image?: string;
  alert_sent: boolean;
  message?: string;
}

export interface CameraCaptureRequest {
  image: string;
  station_code: string;
}

// Dashboard types
export interface DashboardStats {
  total_inspections: number;
  compliant_count: number;
  violation_count: number;
  compliance_rate: number;
  alerts_sent: number;
  active_stations: number;
  people_detected: number;
  trend_data?: TrendData[];
}

export interface TrendData {
  date: string;
  total: number;
  compliant: number;
}

export interface StationStats {
  station_id: number;
  station_name: string;
  station_code: string;
  inspections: number;
  violations: number;
  compliance_rate: number;
  common_violations: ViolationItem[];
}

export interface ViolationItem {
  item: string;
  count: number;
}

export interface RecentActivity {
  id: number;
  station_name: string;
  station_code: string;
  result: 'compliant' | 'violation';
  missing_items: string[];
  detected_items: string[];
  timestamp: string;
  image_thumbnail?: string;
  alert_sent: boolean;
}

// Report types
export type ReportType = 'daily' | 'weekly' | 'monthly' | 'custom';

export interface ReportRequest {
  report_type: ReportType;
  start_date?: string;
  end_date?: string;
  station_ids?: number[];
  format: 'pdf' | 'excel' | 'csv';
}

export interface ReportResponse {
  success: boolean;
  report_url?: string;
  message?: string;
  summary?: ReportSummary;
}

export interface ReportSummary {
  total_inspections: number;
  compliant: number;
  violations: number;
  compliance_rate: number;
  start_date: string;
  end_date: string;
  report_type: string;
}

// Alert types
export interface Alert {
  id: number;
  inspection_id: number;
  station_id: number;
  message: string;
  missing_items: string[];
  screenshot_path?: string;
  telegram_message_id?: string;
  is_sent: boolean;
  created_at: string;
  sent_at?: string;
}

// API Response types
export interface ApiResponse<T> {
  data: T;
  message?: string;
  success: boolean;
}

export interface PaginatedResponse<T> {
  items: T[];
  total: number;
  page: number;
  limit: number;
}

// Chart data types
export interface ChartDataPoint {
  name: string;
  value: number;
  color?: string;
}

// Form types
export interface DateRange {
  startDate: Date;
  endDate: Date;
}

// Filter types
export interface InspectionFilter {
  station_id?: number;
  start_date?: string;
  end_date?: string;
  compliant?: boolean;
  alert_sent?: boolean;
}

// Add these new types at the bottom of types/index.ts

export interface VideoFrameResult {
  type: 'frame' | 'complete' | 'error';
  frame?: number;
  timestamp?: number;
  total_frames?: number;
  fps?:number;
  // frame_interval?: number;
  progress?: number;               // percentage 0-100
  annotated_frame?: string;        // base64 jpg
  detected_items?: string[];
  missing_items?: string[];
  is_compliant?: boolean;
  people_count?: number;
  inspection_id?: number;
  total_inspections?: number;
  violations?: number;
  compliant?: number;
  message?: string;
}

export interface VideoDetectionSummary {
  total_inspections: number;
  violations: number;
  compliant: number;
}

// Constants
export const PPE_CLASSES = [
        "denim_jacket",
        "face_mask",
        "good_strap",
        "motorcycle_helmets",
        "person",
        "safety_belt",
        "safety_boots",
        "safety_gloves",
        "safety_goggles",
        "safety_helmet",
        "weld_helmet"
];

export const STATION_REQUIREMENTS = {
  site_entrance: {
    normal: ["safety_helmet", "good_strap", "safety_boots"],
    motorcycle_rider: ["motorcycle_helmets", "safety_boots"]
  },

  cutting_station: [
    "safety_helmet",
    "good_strap",
    "safety_boots",
    "safety_gloves",
    "weld_helmet"
  ],

  cleaning_station: [
    "safety_boots",
    "good_strap",
    "face_mask"
  ],

  working_at_height: [
    "safety_helmet",
    "safety_belt",
    "good_strap",
    "safety_boots"
  ]
};