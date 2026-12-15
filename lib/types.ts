export type CallStatus =
  | "Connected"
  | "Not Reachable"
  | "Switched Off"
  | "Busy"
  | "Call Disconnected"
  | "Wrong Number"
  | "Invalid Number";

export type WillingnessStatus = "Yes" | "No" | "Callback Later" | "Not Sure";

export type SlotConfirmedStatus = "Confirmed" | "Not Confirmed" | "Pending" | "Declined";

export interface BeneficiaryRecord {
  id: string;
  beneficiaryName: string;
  phone: string;
  agentName: string;
  callStatus: CallStatus;
  willingness: WillingnessStatus;
  slotConfirmed: SlotConfirmedStatus;
  preferredSlotDate?: string;
  callDate: string; // ISO date string YYYY-MM-DD
  callDurationSeconds: number;
  reasonForNotAvailing?: string;
  normalizedReason: string;
  age?: number;
  gender?: "Male" | "Female" | "Other";
  district: string;
  hospitalLocation?: string;
  remarks?: string;
  uploadId?: string;
  datasetId?: string;
  folderId?: string;
  folderName?: string;
  createdAt: number;
  isManualEntry?: boolean;
  isHidden?: boolean;
  followUpRequired?: boolean;
  // Raw 1:1 row containing all uploaded Excel column headers and cell values
  rawRow?: Record<string, any>;
}

export interface SurveyFolder {
  id: string;
  name: string;
  description?: string;
  color?: string;
  createdAt: number;
  updatedAt: number;
  datasetCount?: number;
  targetBeneficiaries?: number;
  isDefault?: boolean;
}

export interface SurveyDataset {
  id: string;
  fileName: string;
  fileSize: number;
  uploadedAt: number;
  totalRecords: number;
  connectedCount: number;
  willingCount: number;
  slotConfirmedCount: number;
  notInterestedCount?: number;
  agentCount: number;
  status: "processed" | "processing" | "error";
  rawHeaders?: string[];
  columnTypes?: Record<string, "number" | "string" | "date" | "boolean">;
  folderId?: string;
  folderName?: string;
  metadata?: Record<string, any>;
}

export interface AgentPerformanceMetric {
  agentName: string;
  callsAttempted: number;
  callsConnected: number;
  willingCount: number;
  slotConfirmedCount: number;
  notInterestedCount: number;
  connectionRate: number;
  willingRate: number;
  conversionRate: number;
  avgDurationSec: number;
  lastActiveDate: string;
}

export type WidgetType =
  | "kpi"
  | "bar"
  | "horizontal_bar"
  | "line"
  | "area"
  | "pie"
  | "doughnut"
  | "table"
  | "funnel";

export type AggregationType = "count" | "sum" | "avg" | "unique_count" | "min" | "max";

export type WidgetWidth = "full" | "half" | "third" | "two-thirds";

export interface DashboardWidget {
  id: string;
  title: string;
  description?: string;
  chartType: "bar" | "horizontal_bar" | "line" | "area" | "pie" | "doughnut" | "kpi" | "table";
  xAxisKey?: string; // Column header from dataset
  yAxisKey?: string; // Numeric Column header from dataset
  aggregation: AggregationType;
  width: WidgetWidth;
  colorScheme: "indigo" | "cyan" | "emerald" | "amber" | "rose" | "purple" | "multi";
  filterColumn?: string;
  filterValue?: string;
  aiPrompt?: string;
  limit?: number; // Top N items (e.g. top 10)
  customData?: any;
}

export interface CustomDashboard {
  id: string;
  name: string;
  description?: string;
  folderId?: string;
  folderName?: string;
  datasetId?: string;
  datasetName?: string;
  isPublicDefault?: boolean;
  createdAt: number;
  updatedAt: number;
  createdBy?: string;
  widgets: DashboardWidget[];
}

export interface WidgetConfig {
  id: string;
  title: string;
  description?: string;
  type: WidgetType;
  dimensionField: keyof BeneficiaryRecord;
  metricField?: keyof BeneficiaryRecord;
  aggregation: AggregationType;
  colorScheme: "indigo" | "cyan" | "emerald" | "amber" | "rose" | "purple" | "multi";
  colSpan: 1 | 2 | 3 | 4;
  chartVariant?: "default" | "stacked" | "percent";
  filterField?: keyof BeneficiaryRecord;
  filterValue?: string;
  isDefault?: boolean;
}

export interface DashboardLayout {
  id: string;
  title: string;
  description?: string;
  updatedAt: number;
  widgets: WidgetConfig[];
}

export interface IngestionPreview {
  headers: string[];
  sampleRows: Record<string, any>[];
  totalEstimatedRows: number;
  suggestedMappings: Record<string, keyof BeneficiaryRecord>;
}

export interface FolderSummaryData {
  folderId: string;
  folderName: string;
  updatedAt: number;
  totalRecords: number;
  totalAttempts: number;
  totalConnected: number;
  totalQualified: number;
  totalConfirmedBookings: number;
  totalWilling: number;
  totalNotInterested: number;
  reasonsBreakdown: { reason: string; count: number; percentage: number }[];
  interestDistribution: { willing: number; notWilling: number; noResponse: number };
  pastDiagnosis: {
    availedYes: number;
    availedNo: number;
    diseases: { name: string; count: number }[];
  };
  genderDistribution: { ipMale: number; iwFemale: number; unspecified: number };
  ageBrackets: { bracket: string; total: number; ipMale: number; iwFemale: number; unspecified: number }[];
  annualExpenses: { average: number; positiveEntriesCount: number; totalEntriesCount: number };
  dailyCallingTrend: { date: string; attempted: number; connected: number; confirmed: number }[];
  agentLeaderboard: {
    agentName: string;
    callsAttempted: number;
    callsConnected: number;
    qualifiedCalls: number;
    confirmedBookings: number;
    willingCount: number;
    notInterestedCount: number;
    followUpCount: number;
    conversionRate: number;
  }[];
}

export type AuditActionType =
  | "UPLOAD_SHEET"
  | "DOWNLOAD_SHEET"
  | "DELETE_SHEET"
  | "BULK_DELETE_SHEETS"
  | "EDIT_SHEET"
  | "CREATE_FOLDER"
  | "RENAME_FOLDER"
  | "DELETE_FOLDER"
  | "UPDATE_TARGETS"
  | "UPDATE_ADMIN_NAME"
  | "DELETE_ADMIN"
  | "CREATE_ADMIN"
  | "ADMIN_LOGIN";

export interface AuditLogEntry {
  id: string;
  action: AuditActionType;
  actionLabel?: string;
  adminEmail: string;
  adminName: string;
  performedBy?: string;
  target?: string;
  targetName?: string;
  targetFolder?: string;
  targetId?: string;
  details: string;
  metadata?: Record<string, any>;
  timestamp: number;
}
