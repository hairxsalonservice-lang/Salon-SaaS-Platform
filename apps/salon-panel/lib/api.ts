// ============================================================
// types/api.ts
// TypeScript types for all salon-api models, payloads & responses
// ============================================================

// ── Response wrappers ────────────────────

export interface ApiResponse<T = unknown> {
  success: boolean;
  message?: string;
  data: T;
}

export interface ApiError {
  success: false;
  message: string;
  errors?: { field: string; message: string }[];
}

export interface PaginatedResponse<T> {
  success: boolean;
  data: T[];
  pagination: {
    total: number;
    page: number;
    limit: number;
    pages: number;
  };
}

// ── Auth ──────────────────────────────────

export type UserRole = "owner" | "manager" | "staff" | "customer";

export interface BackendUser {
  id: string;
  _id?: string;
  name: string;
  email: string;
  phone?: string;
  role: UserRole;
  salonId?: string;
  branchId?: string;
  isActive: boolean;
  extraPermissions?: string[];
  deniedPermissions?: string[];
  createdAt: string;
  updatedAt: string;
}

export interface LoginPayload {
  email: string;
  password: string;
}

export interface RegisterPayload {
  name: string;
  email: string;
  password: string;
  phone?: string;
}

export interface LoginResponse {
  user: BackendUser;
  accessToken: string;
  refreshToken: string;
  salon?: Salon;
}

// ── Salon ────────────────────────────────

export interface Salon {
  _id: string;
  name: string;
  description?: string;
  logo?: string;
  coverImage?: string;
  images?: string[];
  owner: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CreateSalonPayload {
  name: string;
  description?: string;
  logo?: string;
}

export interface UpdateSalonPayload {
  name?: string;
  description?: string;
  logo?: string;
}

// ── Branch ───────────────────────────────

export interface Branch {
  _id: string;
  name: string;
  salonId?: string;
  salon?: string;
  address: {
    street: string;
    city: string;
    state: string;
    pincode: string;
  };
  contactPhone: string;
  contactEmail?: string;
  workingHours: {
    day: number;
    isOpen: boolean;
    openTime: string;
    closeTime: string;
  }[];
  slotDurationMinutes: number;
  advanceBookingDays?: number;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CreateBranchPayload {
  name: string;
  address: { street: string; city: string; state: string; pincode: string };
  contactPhone: string;
  contactEmail?: string;
  workingHours: { day: number; isOpen: boolean; openTime: string; closeTime: string }[];
  slotDurationMinutes?: number;
  advanceBookingDays?: number;
}

export type UpdateBranchPayload = Partial<CreateBranchPayload>;

// ── Staff ────────────────────────────────

export interface Staff {
  _id: string;
  name: string;
  email: string;
  phone?: string;
  role: { _id: string; name: "manager" | "staff" };
  branchId: string;
  salonId: string;
  specializations?: string[];
  isActive: boolean;
  extraPermissions?: string[];
  deniedPermissions?: string[];
  createdAt: string;
  updatedAt: string;
}

export interface CreateStaffPayload {
  name: string;
  email: string;
  password: string;
  phone?: string;
  role: "manager" | "staff";
  specializations?: string[];
}

export interface UpdateStaffPayload {
  name?: string;
  phone?: string;
  newBranchId?: string;
  newRole?: "manager" | "staff";
  isActive?: boolean;
}

export interface UpdatePermissionsPayload {
  extraPermissions?: string[];
  deniedPermissions?: string[];
}

// ── Service ──────────────────────────────

export interface Service {
  _id: string;
  name: string;
  description?: string;
  category: string;
  price: number; // paise (50000 = ₹500)
  durationMinutes: number; // minutes
  branchId?: string;
  salonId?: string;
  eligibleStaff: string[];
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CreateServicePayload {
  name: string;
  description?: string;
  category: string;
  price: number;
  durationMinutes: number;
  eligibleStaff?: string[];
  isActive?: boolean;
}

export type UpdateServicePayload = Partial<CreateServicePayload>;

export interface AssignStaffPayload {
  staffIds: string[];
}

// ── Staff Leave / Availability ───────────

export type LeaveType = "SINGLE" | "RANGE" | "RECURRING";

export type LeaveStatus = "PENDING" | "APPROVED" | "REJECTED";

export interface StaffLeave {
  _id: string;
  staffId: string;
  branchId: string;
  salonId: string;
  createdBy?: string;
  type: LeaveType;
  date?: string; // SINGLE (YYYY-MM-DD)
  startDate?: string; // RANGE / RECURRING
  endDate?: string;
  weekdays?: number[]; // RECURRING: 0=Sun … 6=Sat
  allDay?: boolean;
  startTime?: string; // HH:MM
  endTime?: string;
  reason?: string;
  isActive: boolean;
  status: LeaveStatus;
  reviewedBy?: string;
  reviewedAt?: string;
  rejectionReason?: string | null;
  cancelledBy?: string;
  cancelledAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface CreateLeavePayload {
  type: LeaveType;
  date?: string;
  startDate?: string;
  endDate?: string;
  weekdays?: number[];
  startTime?: string;
  endTime?: string;
  reason?: string;
}

export type UpdateLeavePayload = Partial<CreateLeavePayload>;

// ── Attendance ──────────────────────────────

export interface Attendance {
  _id: string;
  staffId: string | { _id: string; name: string; email?: string };
  branchId: string;
  salonId: string;
  date: string;
  punchInTime: string;
  punchOutTime?: string | null;
  status: "ACTIVE" | "COMPLETED" | "AUTO_CLOSED";
  totalMinutes: number;
  isLate: boolean;
  lateByMinutes: number;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface AttendanceSummary {
  staffId: string;
  staffName: string;
  staffEmail?: string;
  totalDays: number;
  totalHours: number;
  avgHoursPerDay: number;
  lateDays: number;
  latePercentage: number;
}

// ── Slot ─────────────────────────────────

export type SlotStatus = "AVAILABLE" | "BOOKED" | "BLOCKED" | "COMPLETED";

export interface Slot {
  _id: string;
  staff: string | Staff;
  branch: string;
  salon: string;
  date: string;
  startTime: string;
  endTime: string;
  status: SlotStatus;
  blockReason?: string;
  createdAt: string;
  updatedAt: string;
}

export interface GenerateSlotsPayload {
  staffId: string;
  startDate: string;
  endDate: string;
}

export interface BlockCheckPayload {
  staffId: string;
  date: string;
}

export interface BlockBulkPayload {
  staffId: string;
  date: string;
  reason: string;
  bookedSlotAction: "cancel" | "reassign";
  reassignStaffId?: string;
}

// ── Appointment ──────────────────────────

export type AppointmentStatus =
  | "PENDING"
  | "CONFIRMED"
  | "IN_PROGRESS"
  | "COMPLETED"
  | "CANCELLED"
  | "NO_SHOW";

export interface Appointment {
  _id: string;
  customer: string | BackendUser;
  staff: string | Staff;
  service: string | Service;
  slot: string | Slot;
  branch: string | Branch;
  salon: string | Salon;
  status: AppointmentStatus;
  paymentMethod?: "cash" | "card" | "upi" | "other" | "not_recorded";
  customerNotes?: string;
  rating?: number;
  ratingComment?: string;
  rescheduleHistory?: {
    fromSlot: string;
    toSlot: string;
    reason: string;
    rescheduledAt: string;
  }[];
  createdAt: string;

  // Server-side (populated) fields. The panel uses these for the bookings
  // table and detail drawer; `customer` above remains for older responses.
  customerId?: string | BackendUser | null;
  customerSnapshot?: CustomerSnapshot | null;
  source?: AppointmentSource;
  createdBy?: string | { _id: string; name: string } | null;
  staffId?: string | Staff;
  serviceId?: string | Service;
  services?: (string | Service)[];
  branchId?: string | Branch;
  salonId?: string | Salon;
  slotId?: string | Slot;
  date?: string;
  startTime?: string;
  endTime?: string;
  pricePaid?: number;
  emailSent?: boolean;
  updatedAt?: string;
}

export type AppointmentSource = "APP" | "WALK_IN" | "PHONE";

export interface CustomerSnapshot {
  name?: string | null;
  phone?: string | null;
  email?: string | null;
}

export interface GuestCustomerPayload {
  name: string;
  phone: string;
  email?: string;
}

export interface StaffBookingPayload {
  slotId: string;
  serviceId?: string;
  serviceIds?: string[];
  branchId?: string;
  staffId?: string;
  customerId?: string;
  customer?: GuestCustomerPayload;
  customerNotes?: string;
  guests?: number;
  source?: "WALK_IN" | "PHONE";
}

export interface StaffCustomerLookup {
  customer: { _id: string; name: string } | null;
}

export interface BookAppointmentPayload {
  slotId: string;
  serviceId: string;
  customerNotes?: string;
}

export interface UpdateStatusPayload {
  status: AppointmentStatus;
  reason?: string;
  note?: string;
  paymentMethod?: "cash" | "card" | "upi" | "other";
}

export interface ReschedulePayload {
  newSlotId: string;
  newServiceId?: string;
  reason?: string;
}

export interface RateAppointmentPayload {
  rating: number;
  comment?: string;
}

// ── Reports ──────────────────────────────

export interface ReportOverview {
  period: { startDate: string; endDate: string };
  appointments: {
    total: number;
    completed: number;
    cancelled: number;
    pending: number;
    confirmed: number;
    noShow: number;
    completionRate: string;
  };
  revenue: { total: number; display: string };
}

export interface PopularService {
  serviceId: string;
  name: string;
  category: string;
  totalBookings: number;
  totalRevenue: number;
  revenueDisplay?: string;
}

export interface StaffPerformance {
  staffId: string;
  name: string;
  totalAppointments: number;
  totalRevenue: number;
  revenueDisplay?: string;
  avgRating: number | string;
}

export interface DailyBooking {
  date: string;
  total: number;
  completed: number;
  cancelled: number;
  revenue: number;
  revenueDisplay?: string;
}

export interface SlotUtilization {
  date: string;
  slots: {
    total: number;
    booked: number;
    available: number;
    blocked: number;
    utilizationRate: number;
  };
}

export interface ReportQueryParams {
  startDate?: string;
  endDate?: string;
  limit?: number;
  date?: string;
}

// ── Browse (public) ──────────────────────

export interface BrowseSalonParams {
  search?: string;
  page?: number;
  limit?: number;
}

export interface BrowseBranchParams {
  city?: string;
  category?: string;
  date?: string;
  search?: string;
  page?: number;
  limit?: number;
}

// ── Notifications ────────────────────────

export type NotificationType =
  | "appointment.status"
  | "leave.requested"
  | "leave.approved"
  | "leave.rejected"
  | string;

export interface BackendNotification {
  _id: string;
  recipientId: string;
  type: NotificationType;
  title: string;
  body: string;
  data?: Record<string, unknown> | null;
  isRead: boolean;
  readAt?: string | null;
  branchId?: string | null;
  salonId?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface NotificationsResponse {
  notifications: BackendNotification[];
  unreadCount: number;
}

// ── Price helpers ─────────────────────────

export function paiseToINR(paise: number): string {
  return `₹${(paise / 100).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function inrToPaise(inr: number): number {
  return Math.round(inr * 100);
}