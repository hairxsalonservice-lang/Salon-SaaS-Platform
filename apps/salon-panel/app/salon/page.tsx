"use client";
/* eslint-disable @next/next/no-img-element */

import { useState, useEffect, useCallback } from "react";
import { useSelector, useDispatch } from "react-redux";
import { useRouter } from "next/navigation";
import { RootState } from "@/store";
import { loginSuccess } from "@/store/slices/authSlice";
import ProtectedRoute from "@/components/ProtectedRoute";
import Modal from "@/components/ui/Modal";
import apiClient from "@/lib/api-client";
import { Skeleton } from "@/components/ui/Skeleton";
import {
  Building2,
  Mail,
  Phone,
  User,
  GitBranch,
  MapPin,
  Clock,
  Calendar,
  Image as ImageIcon,
  RefreshCw,
  Pencil,
  AlertCircle,
  CheckCircle2,
  XCircle,
  Copy,
  Check,
  ArrowRight,
  Hash,
} from "lucide-react";

interface OwnerSummary {
  _id: string;
  name?: string;
  email?: string;
  ownerCode?: string;
}

interface BranchSummary {
  _id: string;
  name: string;
  branchCode?: string;
  address?: {
    street?: string;
    city?: string;
    state?: string;
    pincode?: string;
  };
  contactPhone?: string;
  contactEmail?: string;
  slotDurationMinutes?: number;
  advanceBookingDays?: number;
  isActive?: boolean;
}

interface SalonDetail {
  _id: string;
  publicId?: string;
  name: string;
  description?: string;
  logo?: string | null;
  coverImage?: string | null;
  images?: string[];
  contactEmail?: string;
  contactPhone?: string;
  owner?: OwnerSummary | string;
  branches?: BranchSummary[];
  isActive: boolean;
  deactivatedByAdmin?: boolean;
  adminDeactivationReason?: string | null;
  createdAt?: string;
  updatedAt?: string;
}

function formatDate(dateStr?: string): string {
  if (!dateStr) return "—";
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return dateStr;
  return d.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export default function SalonDetailsPage() {
  const dispatch = useDispatch();
  const router = useRouter();
  const { user, salon: reduxSalon, token } = useSelector(
    (state: RootState) => state.auth,
  );

  const [salon, setSalon] = useState<SalonDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState(false);

  // Edit modal state (owner only)
  const [editOpen, setEditOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [form, setForm] = useState({
    name: "",
    description: "",
    contactEmail: "",
    contactPhone: "",
  });

  const isOwner = user?.role === "owner";

  const fetchSalonDetails = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      let targetSalonId =
        reduxSalon?._id ||
        (user as { salonId?: string } | null)?.salonId ||
        null;

      if (!targetSalonId) {
        const listRes = await apiClient.get("/salons");
        const salons = listRes.data?.data?.salons || [];
        if (salons.length > 0) {
          targetSalonId = salons[0]._id;
        }
      }

      if (!targetSalonId) {
        setError("No salon found for your account.");
        setSalon(null);
        return;
      }

      const { data } = await apiClient.get(`/salons/${targetSalonId}`);
      const loaded: SalonDetail | undefined = data?.data?.salon || data?.data;
      if (!loaded) {
        setError("Could not load salon details.");
        return;
      }
      setSalon(loaded);
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data
          ?.message || "Failed to load salon details.";
      setError(msg);
    } finally {
      setLoading(false);
    }
  }, [reduxSalon?._id, user]);

  useEffect(() => {
    fetchSalonDetails();
  }, [fetchSalonDetails]);

  const handleCopyId = async (value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedId(true);
      setTimeout(() => setCopiedId(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const openEditModal = () => {
    if (!salon) return;
    setForm({
      name: salon.name || "",
      description: salon.description || "",
      contactEmail: salon.contactEmail || "",
      contactPhone: salon.contactPhone || "",
    });
    setSaveError(null);
    setEditOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!salon) return;
    setSaving(true);
    setSaveError(null);
    try {
      const payload: Record<string, string> = {
        name: form.name.trim(),
      };
      if (form.description.trim()) payload.description = form.description.trim();
      if (form.contactEmail.trim())
        payload.contactEmail = form.contactEmail.trim();
      if (form.contactPhone.trim())
        payload.contactPhone = form.contactPhone.trim();

      const { data } = await apiClient.patch(`/salons/${salon._id}`, payload);
      const updated = data?.data?.salon || data?.data;
      if (updated) {
        setSalon((prev) => (prev ? { ...prev, ...updated } : updated));
        if (user && token && reduxSalon) {
          dispatch(
            loginSuccess({
              user,
              token,
              salon: { ...reduxSalon, ...updated },
            }),
          );
        }
      }
      setEditOpen(false);
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data
          ?.message || "Failed to update salon details.";
      setSaveError(msg);
    } finally {
      setSaving(false);
    }
  };

  const ownerObj: OwnerSummary | null =
    salon?.owner && typeof salon.owner === "object" ? salon.owner : null;

  const galleryImages =
    salon?.images && salon.images.length > 0
      ? salon.images
      : salon?.coverImage
        ? [salon.coverImage]
        : [];

  const branches = salon?.branches || [];

  return (
    <ProtectedRoute page="salon">
      <div className="mx-auto max-w-6xl space-y-6 p-4 sm:p-6">
        {/* Header */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-zinc-900 dark:text-white">
              Salon Details
            </h1>
            <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
              Complete overview of your salon brand, contact info, owner, branches, and gallery.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={fetchSalonDetails}
              disabled={loading}
              className="inline-flex items-center gap-2 rounded-lg border border-zinc-200 bg-white px-3.5 py-2 text-sm font-medium text-zinc-700 transition hover:bg-zinc-50 disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
              Refresh
            </button>
            {isOwner && salon && (
              <button
                type="button"
                onClick={openEditModal}
                className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-indigo-700"
              >
                <Pencil className="h-4 w-4" />
                Edit Details
              </button>
            )}
          </div>
        </div>

        {/* Error */}
        {error && (
          <div className="flex items-center gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-300">
            <AlertCircle className="h-5 w-5 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* Loading skeleton */}
        {loading && !salon && (
          <div className="space-y-4">
            <Skeleton className="h-48 w-full rounded-2xl" />
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <Skeleton className="h-56 w-full rounded-2xl" />
              <Skeleton className="h-56 w-full rounded-2xl" />
            </div>
          </div>
        )}

        {/* Main Content */}
        {salon && (
          <>
            {/* Brand Hero Card */}
            <div className="overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
              {salon.coverImage ? (
                <div className="relative h-40 w-full bg-zinc-100 dark:bg-zinc-800 sm:h-48">
                  <img
                    src={salon.coverImage}
                    alt={`${salon.name} cover`}
                    className="h-full w-full object-cover"
                  />
                </div>
              ) : (
                <div className="h-24 w-full bg-gradient-to-r from-indigo-600/20 via-purple-600/15 to-sky-500/20" />
              )}

              <div className="p-5 sm:p-6">
                <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                  <div className="flex items-start gap-4">
                    {salon.logo ? (
                      <img
                        src={salon.logo}
                        alt={`${salon.name} logo`}
                        className="h-16 w-16 shrink-0 rounded-xl border border-zinc-200 object-cover dark:border-zinc-700"
                      />
                    ) : (
                      <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-xl bg-indigo-600/10 text-indigo-600 dark:bg-indigo-500/20 dark:text-indigo-400">
                        <Building2 className="h-8 w-8" />
                      </div>
                    )}

                    <div>
                      <div className="flex flex-wrap items-center gap-2.5">
                        <h2 className="text-xl font-bold text-zinc-900 dark:text-white">
                          {salon.name}
                        </h2>
                        {salon.isActive && !salon.deactivatedByAdmin ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 px-2.5 py-0.5 text-xs font-medium text-emerald-600 dark:text-emerald-400">
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Active
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-full bg-red-500/10 px-2.5 py-0.5 text-xs font-medium text-red-600 dark:text-red-400">
                            <XCircle className="h-3.5 w-3.5" />
                            Inactive
                          </span>
                        )}
                      </div>

                      {salon.publicId && (
                        <button
                          type="button"
                          onClick={() => handleCopyId(salon.publicId!)}
                          className="mt-1 inline-flex items-center gap-1.5 text-xs text-zinc-500 hover:text-zinc-800 dark:text-zinc-400 dark:hover:text-zinc-200"
                          title="Copy Salon Public ID"
                        >
                          <Hash className="h-3.5 w-3.5" />
                          <span className="font-mono">{salon.publicId}</span>
                          {copiedId ? (
                            <Check className="h-3.5 w-3.5 text-emerald-500" />
                          ) : (
                            <Copy className="h-3.5 w-3.5" />
                          )}
                        </button>
                      )}

                      <p className="mt-2 max-w-2xl text-sm text-zinc-600 dark:text-zinc-300">
                        {salon.description || "No description provided yet."}
                      </p>
                    </div>
                  </div>
                </div>

                {salon.deactivatedByAdmin && salon.adminDeactivationReason && (
                  <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800 dark:border-amber-900/50 dark:bg-amber-950/40 dark:text-amber-300">
                    <strong>Deactivation Reason:</strong> {salon.adminDeactivationReason}
                  </div>
                )}
              </div>
            </div>

            {/* Info Grid */}
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              {/* Contact & Owner Card */}
              <div className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm dark:border-zinc-800 dark:bg-zinc-900 sm:p-6">
                <h3 className="text-base font-semibold text-zinc-900 dark:text-white">
                  Contact &amp; Ownership
                </h3>
                <dl className="mt-4 space-y-3.5 text-sm">
                  <div className="flex items-start justify-between gap-4 border-b border-zinc-100 pb-3 dark:border-zinc-800">
                    <dt className="flex items-center gap-2 text-zinc-500 dark:text-zinc-400">
                      <Mail className="h-4 w-4" />
                      Contact Email
                    </dt>
                    <dd className="font-medium text-zinc-900 dark:text-zinc-100">
                      {salon.contactEmail || "—"}
                    </dd>
                  </div>

                  <div className="flex items-start justify-between gap-4 border-b border-zinc-100 pb-3 dark:border-zinc-800">
                    <dt className="flex items-center gap-2 text-zinc-500 dark:text-zinc-400">
                      <Phone className="h-4 w-4" />
                      Contact Phone
                    </dt>
                    <dd className="font-medium text-zinc-900 dark:text-zinc-100">
                      {salon.contactPhone || "—"}
                    </dd>
                  </div>

                  <div className="flex items-start justify-between gap-4 border-b border-zinc-100 pb-3 dark:border-zinc-800">
                    <dt className="flex items-center gap-2 text-zinc-500 dark:text-zinc-400">
                      <User className="h-4 w-4" />
                      Owner
                    </dt>
                    <dd className="text-right font-medium text-zinc-900 dark:text-zinc-100">
                      <div>{ownerObj?.name || "—"}</div>
                      {ownerObj?.email && (
                        <div className="text-xs font-normal text-zinc-500 dark:text-zinc-400">
                          {ownerObj.email}
                        </div>
                      )}
                      {ownerObj?.ownerCode && (
                        <div className="mt-0.5 font-mono text-xs text-indigo-600 dark:text-indigo-400">
                          {ownerObj.ownerCode}
                        </div>
                      )}
                    </dd>
                  </div>

                  <div className="flex items-start justify-between gap-4 border-b border-zinc-100 pb-3 dark:border-zinc-800">
                    <dt className="flex items-center gap-2 text-zinc-500 dark:text-zinc-400">
                      <Calendar className="h-4 w-4" />
                      Created
                    </dt>
                    <dd className="font-medium text-zinc-900 dark:text-zinc-100">
                      {formatDate(salon.createdAt)}
                    </dd>
                  </div>

                  <div className="flex items-start justify-between gap-4">
                    <dt className="flex items-center gap-2 text-zinc-500 dark:text-zinc-400">
                      <Clock className="h-4 w-4" />
                      Last Updated
                    </dt>
                    <dd className="font-medium text-zinc-900 dark:text-zinc-100">
                      {formatDate(salon.updatedAt)}
                    </dd>
                  </div>
                </dl>
              </div>

              {/* Branches Summary Card */}
              <div className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm dark:border-zinc-800 dark:bg-zinc-900 sm:p-6">
                <div className="flex items-center justify-between">
                  <h3 className="flex items-center gap-2 text-base font-semibold text-zinc-900 dark:text-white">
                    <GitBranch className="h-4 w-4 text-indigo-500" />
                    Branches ({branches.length})
                  </h3>
                  <button
                    type="button"
                    onClick={() => router.push("/branches")}
                    className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 hover:text-indigo-500 dark:text-indigo-400"
                  >
                    Manage branches
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>

                {branches.length === 0 ? (
                  <p className="mt-4 text-sm text-zinc-500 dark:text-zinc-400">
                    No branches added yet.
                  </p>
                ) : (
                  <div className="mt-4 space-y-3">
                    {branches.map((branch) => (
                      <div
                        key={branch._id}
                        className="rounded-xl border border-zinc-100 bg-zinc-50/70 p-3.5 dark:border-zinc-800 dark:bg-zinc-800/50"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span className="font-medium text-zinc-900 dark:text-white">
                              {branch.name}
                            </span>
                            {branch.branchCode && (
                              <span className="rounded bg-zinc-200/70 px-1.5 py-0.5 font-mono text-[11px] text-zinc-700 dark:bg-zinc-700 dark:text-zinc-300">
                                {branch.branchCode}
                              </span>
                            )}
                          </div>
                          <span
                            className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
                              branch.isActive !== false
                                ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                                : "bg-red-500/10 text-red-600 dark:text-red-400"
                            }`}
                          >
                            {branch.isActive !== false ? "Active" : "Inactive"}
                          </span>
                        </div>

                        <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-zinc-500 dark:text-zinc-400">
                          {branch.address && (
                            <span className="inline-flex items-center gap-1">
                              <MapPin className="h-3.5 w-3.5" />
                              {[
                                branch.address.city,
                                branch.address.state,
                                branch.address.pincode,
                              ]
                                .filter(Boolean)
                                .join(", ") || branch.address.street}
                            </span>
                          )}
                          {branch.contactPhone && (
                            <span className="inline-flex items-center gap-1">
                              <Phone className="h-3.5 w-3.5" />
                              {branch.contactPhone}
                            </span>
                          )}
                          {branch.slotDurationMinutes && (
                            <span className="inline-flex items-center gap-1">
                              <Clock className="h-3.5 w-3.5" />
                              {branch.slotDurationMinutes}m slots
                            </span>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Gallery Preview Card */}
            <div className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm dark:border-zinc-800 dark:bg-zinc-900 sm:p-6">
              <div className="flex items-center justify-between">
                <h3 className="flex items-center gap-2 text-base font-semibold text-zinc-900 dark:text-white">
                  <ImageIcon className="h-4 w-4 text-indigo-500" />
                  Gallery ({galleryImages.length})
                </h3>
                <button
                  type="button"
                  onClick={() => router.push("/gallery")}
                  className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 hover:text-indigo-500 dark:text-indigo-400"
                >
                  Manage gallery
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>

              {galleryImages.length === 0 ? (
                <p className="mt-4 text-sm text-zinc-500 dark:text-zinc-400">
                  No gallery images uploaded yet.
                </p>
              ) : (
                <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
                  {galleryImages.map((url, idx) => (
                    <div
                      key={`${url}-${idx}`}
                      className="aspect-square overflow-hidden rounded-xl border border-zinc-200 bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-800"
                    >
                      <img
                        src={url}
                        alt={`${salon.name} gallery ${idx + 1}`}
                        className="h-full w-full object-cover"
                      />
                    </div>
                  ))}
                </div>
              )}
            </div>
          </>
        )}

        {/* Edit Salon Modal */}
        {editOpen && (
          <Modal
            onClose={() => setEditOpen(false)}
            title="Edit Salon Details"
          >
          <form onSubmit={handleSave} className="space-y-4">
            {saveError && (
              <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-700 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-300">
                {saveError}
              </div>
            )}

            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                Salon Name *
              </label>
              <input
                type="text"
                required
                minLength={2}
                maxLength={100}
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 focus:border-indigo-500 focus:outline-none dark:border-zinc-700 dark:bg-zinc-800 dark:text-white"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                Description
              </label>
              <textarea
                rows={3}
                maxLength={500}
                value={form.description}
                onChange={(e) =>
                  setForm({ ...form, description: e.target.value })
                }
                className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 focus:border-indigo-500 focus:outline-none dark:border-zinc-700 dark:bg-zinc-800 dark:text-white"
              />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                  Contact Email
                </label>
                <input
                  type="email"
                  value={form.contactEmail}
                  onChange={(e) =>
                    setForm({ ...form, contactEmail: e.target.value })
                  }
                  className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 focus:border-indigo-500 focus:outline-none dark:border-zinc-700 dark:bg-zinc-800 dark:text-white"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                  Contact Phone
                </label>
                <input
                  type="text"
                  value={form.contactPhone}
                  onChange={(e) =>
                    setForm({ ...form, contactPhone: e.target.value })
                  }
                  className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 focus:border-indigo-500 focus:outline-none dark:border-zinc-700 dark:bg-zinc-800 dark:text-white"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditOpen(false)}
                className="rounded-lg border border-zinc-300 px-4 py-2 text-sm font-medium text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
              >
                {saving ? "Saving..." : "Save Changes"}
              </button>
            </div>
          </form>
          </Modal>
        )}
      </div>
    </ProtectedRoute>
  );
}
