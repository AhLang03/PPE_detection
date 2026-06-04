// frontend/src/api/reports.ts
import apiClient from './client';
import { ReportRequest, ReportResponse, ReportSummary } from '../types';

export const reportsApi = {
  /**
   * Generate a new report based on criteria
   * @param request Report configuration
   * @returns Report response with download URL and summary
   */
  generateReport: async (request: ReportRequest): Promise<ReportResponse> => {
    const response = await apiClient.post<ReportResponse>('/api/reports/generate', request);
    return response.data;
  },

  /**
   * Download a generated report
   * @param filename Name of the report file
   * @returns Blob of the report file
   */
  downloadReport: async (filename: string): Promise<Blob> => {
    const response = await apiClient.get(`/api/reports/download/${filename}`, {
      responseType: 'blob'
    });
    return response.data;
  },

  /**
   * Get list of available reports
   * @returns List of report metadata
   */
  getReportsList: async (): Promise<{ filename: string; created_at: string; size: number }[]> => {
    const response = await apiClient.get('/api/reports/list');
    return response.data;
  },

  /**
   * Delete a report file
   * @param filename Name of the report file to delete
   */
  deleteReport: async (filename: string): Promise<void> => {
    await apiClient.delete(`/api/reports/${filename}`);
  },

  /**
   * Get report summary without generating full report
   * @param request Report configuration
   * @returns Summary statistics
   */
  getReportSummary: async (request: Partial<ReportRequest>): Promise<ReportSummary> => {
    const response = await apiClient.post<ReportSummary>('/api/reports/summary', request);
    return response.data;
  },

  /**
   * Schedule automatic report generation
   * @param schedule Schedule configuration
   */
  scheduleReport: async (schedule: {
    report_type: string;
    frequency: 'daily' | 'weekly' | 'monthly';
    recipients?: string[];
    format?: 'pdf' | 'excel' | 'csv';
  }): Promise<{ id: string; message: string }> => {
    const response = await apiClient.post('/api/reports/schedule', schedule);
    return response.data;
  },

  /**
   * Get scheduled reports
   */
  getScheduledReports: async (): Promise<any[]> => {
    const response = await apiClient.get('/api/reports/scheduled');
    return response.data;
  },

  /**
   * Delete scheduled report
   * @param scheduleId ID of the scheduled report
   */
  deleteScheduledReport: async (scheduleId: string): Promise<void> => {
    await apiClient.delete(`/api/reports/scheduled/${scheduleId}`);
  },

  /**
   * Export data in specific format
   * @param data Data to export
   * @param format Export format
   */
  exportData: async (data: any, format: 'csv' | 'excel' | 'json'): Promise<Blob> => {
    const response = await apiClient.post(`/api/reports/export?format=${format}`, data, {
      responseType: 'blob'
    });
    return response.data;
  },

  /**
   * Get report templates
   */
  getTemplates: async (): Promise<{ id: string; name: string; description: string }[]> => {
    const response = await apiClient.get('/api/reports/templates');
    return response.data;
  },

  /**
   * Create custom report template
   * @param template Template configuration
   */
  createTemplate: async (template: {
    name: string;
    description?: string;
    config: any;
  }): Promise<{ id: string; message: string }> => {
    const response = await apiClient.post('/api/reports/templates', template);
    return response.data;
  },

  /**
   * Update report template
   * @param templateId Template ID
   * @param template Template updates
   */
  updateTemplate: async (templateId: string, template: any): Promise<void> => {
    await apiClient.put(`/api/reports/templates/${templateId}`, template);
  },

  /**
   * Delete report template
   * @param templateId Template ID
   */
  deleteTemplate: async (templateId: string): Promise<void> => {
    await apiClient.delete(`/api/reports/templates/${templateId}`);
  },

  /**
   * Get report statistics
   * @param params Filter parameters
   */
  getReportStats: async (params?: {
    start_date?: string;
    end_date?: string;
    station_id?: number;
  }): Promise<{
    total_reports: number;
    reports_by_type: Record<string, number>;
    average_generation_time: number;
  }> => {
    const response = await apiClient.get('/api/reports/stats', { params });
    return response.data;
  },

  /**
   * Compare reports
   * @param reportIds IDs of reports to compare
   */
  compareReports: async (reportIds: string[]): Promise<any> => {
    const response = await apiClient.post('/api/reports/compare', { report_ids: reportIds });
    return response.data;
  },

  /**
   * Send report via email
   * @param filename Report filename
   * @param email Email address
   */
  emailReport: async (filename: string, email: string): Promise<{ message: string }> => {
    const response = await apiClient.post('/api/reports/email', { filename, email });
    return response.data;
  },

  /**
   * Get report generation status
   * @param jobId Report generation job ID
   */
  getReportStatus: async (jobId: string): Promise<{
    status: 'pending' | 'processing' | 'completed' | 'failed';
    progress?: number;
    download_url?: string;
    error?: string;
  }> => {
    const response = await apiClient.get(`/api/reports/status/${jobId}`);
    return response.data;
  },

  /**
   * Cancel report generation
   * @param jobId Report generation job ID
   */
  cancelReportGeneration: async (jobId: string): Promise<void> => {
    await apiClient.post(`/api/reports/cancel/${jobId}`);
  },

  /**
   * Get available report formats
   */
  getAvailableFormats: async (): Promise<{
    formats: Array<{
      id: string;
      name: string;
      extension: string;
      mime_type: string;
    }>;
  }> => {
    const response = await apiClient.get('/api/reports/formats');
    return response.data;
  },

  /**
   * Validate report data before generation
   * @param request Report request
   */
  validateReportRequest: async (request: Partial<ReportRequest>): Promise<{
    valid: boolean;
    errors?: string[];
    warnings?: string[];
  }> => {
    const response = await apiClient.post('/api/reports/validate', request);
    return response.data;
  },

  /**
   * Get report preview (first page)
   * @param filename Report filename
   */
  getReportPreview: async (filename: string): Promise<string> => {
    const response = await apiClient.get(`/api/reports/preview/${filename}`, {
      responseType: 'blob'
    });
    return URL.createObjectURL(response.data);
  },

  /**
   * Archive old reports
   * @param days Older than days
   */
  archiveReports: async (days: number): Promise<{
    archived_count: number;
    archive_path: string;
  }> => {
    const response = await apiClient.post('/api/reports/archive', { days });
    return response.data;
  },

  /**
   * Restore archived report
   * @param archivePath Path to archived report
   */
  restoreReport: async (archivePath: string): Promise<{ message: string }> => {
    const response = await apiClient.post('/api/reports/restore', { archive_path: archivePath });
    return response.data;
  },

  /**
   * Get report metadata
   * @param filename Report filename
   */
  getReportMetadata: async (filename: string): Promise<{
    filename: string;
    created_at: string;
    size: number;
    pages?: number;
    author?: string;
    description?: string;
    tags?: string[];
  }> => {
    const response = await apiClient.get(`/api/reports/metadata/${filename}`);
    return response.data;
  }
};

// Helper functions for working with reports
export const reportHelpers = {
  /**
   * Format file size for display
   */
  formatFileSize: (bytes: number): string => {
    if (bytes < 1024) return bytes + ' B';
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
    if (bytes < 1024 * 1024 * 1024) return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
    return (bytes / (1024 * 1024 * 1024)).toFixed(1) + ' GB';
  },

  /**
   * Get file extension from filename
   */
  getFileExtension: (filename: string): string => {
    return filename.split('.').pop()?.toLowerCase() || '';
  },

  /**
   * Generate filename with timestamp
   */
  generateFilename: (prefix: string, extension: string): string => {
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
    return `${prefix}_${timestamp}.${extension}`;
  },

  /**
   * Parse date range from report
   */
  parseDateRange: (reportData: any): { start: Date; end: Date } | null => {
    try {
      if (reportData.summary?.start_date && reportData.summary?.end_date) {
        return {
          start: new Date(reportData.summary.start_date),
          end: new Date(reportData.summary.end_date)
        };
      }
      return null;
    } catch {
      return null;
    }
  },

  /**
   * Download report as file
   */
  downloadReport: (blob: Blob, filename: string) => {
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.URL.revokeObjectURL(url);
  },

  /**
   * Open report in new tab
   */
  openReport: (blob: Blob) => {
    const url = window.URL.createObjectURL(blob);
    window.open(url, '_blank');
    setTimeout(() => window.URL.revokeObjectURL(url), 100);
  },

  /**
   * Get report icon based on format
   */
  getReportIcon: (format: string): string => {
    switch (format.toLowerCase()) {
      case 'pdf':
        return '📄';
      case 'excel':
      case 'xlsx':
      case 'xls':
        return '📊';
      case 'csv':
        return '📋';
      case 'json':
        return '📦';
      default:
        return '📁';
    }
  },

  /**
   * Get report color based on format
   */
  getReportColor: (format: string): string => {
    switch (format.toLowerCase()) {
      case 'pdf':
        return 'text-red-600';
      case 'excel':
      case 'xlsx':
      case 'xls':
        return 'text-green-600';
      case 'csv':
        return 'text-blue-600';
      case 'json':
        return 'text-yellow-600';
      default:
        return 'text-gray-600';
    }
  }
};

// Export default
export default reportsApi;