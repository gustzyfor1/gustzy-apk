export type UserRole = 'Admin' | 'Staff';

export type SuitePage =
  | 'dashboard'
  | 'invoices'
  | 'quotes'
  | 'clients'
  | 'services'
  | 'reports'
  | 'users'
  | 'logs'
  | 'settings';

export type DocumentType = 'Invoice' | 'Quotation';

export type DocumentStatus =
  | 'Draft'
  | 'Sent'
  | 'Partial'
  | 'Paid'
  | 'Overdue'
  | 'Cancelled'
  | 'Accepted'
  | 'Rejected'
  | 'Converted';

export interface UserSession {
  id: string;
  username: string;
  name: string;
  role: UserRole;
}

export interface CompanySettings {
  CompanyName: string;
  Tagline: string;
  Address: string;
  Phone: string;
  Email: string;
  Website: string;
  TaxId: string;
  BankName: string;
  BankAccount: string;
  BankHolder: string;
  InvoicePrefix: string;
  QuotePrefix: string;
  TaxPct: string;
  DefaultDueDays: string;
  QuoteValidDays: string;
  CurrencySymbol: string;
  DefaultTerms: string;
  DefaultNotes: string;
  FooterNote: string;
  SignerName: string;
  SignerTitle: string;
  HasLogo?: boolean;
}

export interface PublicInfo {
  name: string;
  tagline: string;
  logo: string;
}

export interface ConnectionStatus {
  mode: 'sheets-public' | 'gas' | 'local';
  appsScriptConfigured: boolean;
  appsScriptHost: string;
  spreadsheetId: string;
  spreadsheetTitle?: string;
  spreadsheetUrl?: string;
  lastSyncedAt?: string;
  syncedTabs?: string[];
  localAdminClaimed: boolean;
  envManaged: boolean;
}

export interface DashboardMonth {
  key: string;
  billed: number;
  received: number;
}

export interface DocumentSummary {
  ID: string;
  Number: string;
  Type: DocumentType;
  Date: string;
  DueDate: string;
  ClientName: string;
  Subject: string;
  Total: number;
  Paid?: number;
  Balance: number;
  Status: DocumentStatus;
}

export interface DashboardData {
  today: string;
  kpi: {
    billed: number;
    received: number;
    outstanding: number;
    overdueCount: number;
    overdueAmount: number;
    invoiceCount: number;
    quoteOpen: number;
    clientCount: number;
  };
  months: DashboardMonth[];
  recent: DocumentSummary[];
  upcoming: DocumentSummary[];
}

export interface ClientRecord {
  ID: string;
  Name: string;
  Company: string;
  Email: string;
  Phone: string;
  Address: string;
  NPWP: string;
  Notes: string;
  CreatedAt?: string;
  UpdatedAt?: string;
  billed?: number;
  due?: number;
  invoices?: number;
}

export interface ServiceRecord {
  ID: string;
  Category: string;
  Name: string;
  Description: string;
  Unit: string;
  Price: number;
  Active: boolean;
}

export interface DocumentFull {
  ID: string;
  Number: string;
  Type: DocumentType;
  Date: string;
  DueDate: string;
  ClientID: string;
  ClientName: string;
  Subject: string;
  Subtotal: number;
  DiscountPct: number;
  DiscountAmt: number;
  TaxPct: number;
  TaxAmt: number;
  Total: number;
  Paid: number;
  Balance: number;
  Status: DocumentStatus;
  Notes: string;
  Terms: string;
  PdfUrl?: string;
  PdfId?: string;
  SourceID?: string;
  CreatedBy?: string;
  CreatedAt?: string;
  UpdatedAt?: string;
}

export interface DocumentItem {
  DocID?: string;
  Line: number;
  Description: string;
  Qty: number;
  Unit: string;
  Price: number;
  Amount: number;
}

export interface DocumentItemInput {
  description: string;
  qty: string | number;
  unit: string;
  price: string | number;
}

export interface PaymentRecord {
  ID: string;
  DocID: string;
  Date: string;
  Amount: number;
  Method: string;
  Reference: string;
  Note: string;
  CreatedBy?: string;
  CreatedAt?: string;
}

export interface DocumentDetailResponse {
  doc: DocumentFull;
  items: DocumentItem[];
  payments: PaymentRecord[];
  client: ClientRecord | null;
}

export interface ReportSummary {
  count: number;
  billed: number;
  tax: number;
  discount: number;
  received: number;
  outstanding: number;
  overdue: number;
  clients: { name: string; billed: number; due: number; count: number }[];
  months: DashboardMonth[];
  methods: { method: string; amount: number }[];
}

export interface UserRecord {
  ID: string;
  Username: string;
  Name: string;
  Email: string;
  Role: UserRole;
  Active: boolean;
  CreatedAt: string;
  LastLogin: string;
}

export interface LogRecord {
  Time: string;
  User: string;
  Action: string;
  Detail: string;
}

export interface SystemCheckItem {
  name: string;
  ok: boolean;
  detail: string;
}
