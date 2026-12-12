"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Tag,
  Plus,
  Pencil,
  Trash2,
  X,
  Upload,
  CheckCircle2,
  PauseCircle,
  Loader2,
  Sparkles,
  MapPin,
  Eye,
  FileText,
  Calendar,
  Users,
  Scissors,
} from "lucide-react";
import apiClient from "@/lib/api-client";
import { useBranch } from "@/hooks/useBranch";
import ProtectedRoute from "@/components/ProtectedRoute";
import ConfirmModal from "@/components/ui/ConfirmModal";

type OfferType = "percentage" | "fixed";
type OfferTab = "Active" | "Upcoming" | "Expired";
type ModalStep = "details" | "terms" | "preview";

const READY_TO_USE_TERMS = [
  "Offer Validity: Valid only between the start date and expiry date mentioned in offer details.",
  "Offer Eligibility: Valid only for customers booking eligible services through the HairX Salon app.",
  "One-Time Use: Each customer can use this offer once unless stated otherwise in offer details.",
  "Non-Transferable: This offer cannot be transferred to another customer.",
  "No Cash Exchange: This offer or discount cannot be converted into cash.",
  "Other Offers: Cannot be combined with any other discount or offer unless explicitly allowed.",
  "Selected Services: Valid only on the eligible services listed in the offer.",
  "Booking Requirement: Customer must select/apply the offer at the time of booking.",
  "Cancellation: On cancellation or reschedule, offer treatment follows the salon cancellation policy.",
  "Salon Rights: Salon may modify, pause, or cancel the offer for future use without affecting confirmed bookings.",
  "Final Price: Final payable amount after discount is shown before booking confirmation.",
  "Customer Limit: Offer becomes unavailable automatically once the redemption limit is reached.",
  "Support & Disputes: Contact the salon owner or HairX Salon support for offer-related queries.",
];

interface BranchService {
  _id: string;
  name: string;
  category?: string;
  price?: number;
}

interface SalonOffer {
  _id: string;
  title: string;
  subtitle?: string;
  details?: string;
  tag?: string;
  ctaText?: string;
  imageUrl?: string;
  promoCode?: string;
  offerType?: OfferType;
  discountValue?: number;
  discountPercentage?: number;
  minBill?: number;
  maxDiscount?: number | null;
  applicableServiceIds?: string[];
  customerLimit?: number | null;
  usedCount?: number;
  oneTimePerCustomer?: boolean;
  termsAndConditions?: string[];
  customTermsNote?: string;
  city?: string;
  isActive: boolean;
  startDate?: string | null;
  endDate?: string | null;
  clickCount?: number;
  computedStatus?: string;
}

interface OfferForm {
  title: string;
  subtitle: string;
  details: string;
  tag: string;
  offerType: OfferType;
  discountValue: string;
  promoCode: string;
  minBill: string;
  maxDiscount: string;
  applicableServiceIds: string[];
  customerLimit: string;
  oneTimePerCustomer: boolean;
  termsAndConditions: string[];
  customTermsNote: string;
  city: string;
  imageUrl: string;
  startDate: string;
  endDate: string;
  isActive: boolean;
}

const EMPTY_FORM: OfferForm = {
  title: "",
  subtitle: "",
  details: "",
  tag: "SALON OFFER",
  offerType: "percentage",
  discountValue: "20",
  promoCode: "",
  minBill: "",
  maxDiscount: "",
  applicableServiceIds: [],
  customerLimit: "",
  oneTimePerCustomer: true,
  termsAndConditions: [...READY_TO_USE_TERMS],
  customTermsNote: "",
  city: "",
  imageUrl: "",
  startDate: "",
  endDate: "",
  isActive: true,
};

function toDateInput(val?: string | null): string {
  if (!val) return "";
  const d = new Date(val);
  return Number.isNaN(d.getTime()) ? "" : d.toISOString().slice(0, 10);
}

function getOfferStatus(offer: SalonOffer): string {
  if (offer.computedStatus) return offer.computedStatus;
  if (!offer.isActive) return "Paused";
  const limit = Number(offer.customerLimit);
  const used = Number(offer.usedCount) || 0;
  if (Number.isFinite(limit) && limit > 0 && used >= limit) {
    return "Limit Reached / Expired";
  }
  const now = new Date();
  if (offer.endDate && now > new Date(offer.endDate)) return "Expired";
  if (offer.startDate && now < new Date(offer.startDate)) return "Upcoming";
  return "Active";
}

function formatOfferBadge(offer: {
  offerType?: OfferType;
  discountValue?: number;
  discountPercentage?: number;
}) {
  const type = offer.offerType === "fixed" ? "fixed" : "percentage";
  const val =
    offer.discountValue !== undefined && offer.discountValue !== null
      ? Number(offer.discountValue)
      : Number(offer.discountPercentage) || 0;
  return type === "fixed" ? `₹${val} OFF` : `${val}% OFF`;
}

export default function OffersPage() {
  const { branches, selectedBranch } = useBranch();
  const branchCities = Array.from(
    new Set(
      (branches || [])
        .map((b: any) => b?.address?.city?.trim())
        .filter((c: unknown): c is string => Boolean(c))
    )
  );

  const [offers, setOffers] = useState<SalonOffer[]>([]);
  const [services, setServices] = useState<BranchService[]>([]);
  const [activeTab, setActiveTab] = useState<OfferTab>("Active");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [modalStep, setModalStep] = useState<ModalStep>("details");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<OfferForm>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [deleteTargetId, setDeleteTargetId] = useState<string | null>(null);

  const fetchOffers = async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await apiClient.get("/salon-offers");
      setOffers(res.data?.data || []);
    } catch (err: any) {
      setError(err?.response?.data?.message || "Failed to load salon offers");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchOffers();
  }, []);

  useEffect(() => {
    const branchId = selectedBranch?._id || branches?.[0]?._id;
    if (!branchId) return;
    apiClient
      .get(`/branches/${branchId}/services`)
      .then((res) => {
        setServices(res.data?.data?.services || []);
      })
      .catch(() => {});
  }, [selectedBranch?._id, branches]);

  const tabCounts = useMemo(() => {
    const counts: Record<OfferTab, number> = { Active: 0, Upcoming: 0, Expired: 0 };
    for (const o of offers) {
      const st = getOfferStatus(o);
      if (st === "Upcoming") counts.Upcoming += 1;
      else if (st === "Expired" || st === "Limit Reached / Expired") counts.Expired += 1;
      else counts.Active += 1; // Active + Paused shown in Active tab for quick resume
    }
    return counts;
  }, [offers]);

  const filteredOffers = useMemo(() => {
    return offers.filter((o) => {
      const st = getOfferStatus(o);
      if (activeTab === "Upcoming") return st === "Upcoming";
      if (activeTab === "Expired") return st === "Expired" || st === "Limit Reached / Expired";
      return st === "Active" || st === "Paused";
    });
  }, [offers, activeTab]);

  const openCreate = () => {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setModalStep("details");
    setError(null);
    setModalOpen(true);
  };

  const openEdit = (offer: SalonOffer) => {
    setEditingId(offer._id);
    const type: OfferType = offer.offerType === "fixed" ? "fixed" : "percentage";
    const val =
      offer.discountValue !== undefined && offer.discountValue !== null
        ? offer.discountValue
        : offer.discountPercentage ?? 10;

    setForm({
      title: offer.title || "",
      subtitle: offer.subtitle || "",
      details: offer.details || "",
      tag: offer.tag || "SALON OFFER",
      offerType: type,
      discountValue: String(val),
      promoCode: offer.promoCode || "",
      minBill: offer.minBill ? String(offer.minBill) : "",
      maxDiscount: offer.maxDiscount ? String(offer.maxDiscount) : "",
      applicableServiceIds: Array.isArray(offer.applicableServiceIds)
        ? offer.applicableServiceIds.map(String)
        : [],
      customerLimit: offer.customerLimit ? String(offer.customerLimit) : "",
      oneTimePerCustomer: offer.oneTimePerCustomer !== false,
      termsAndConditions:
        Array.isArray(offer.termsAndConditions) && offer.termsAndConditions.length > 0
          ? offer.termsAndConditions
          : [...READY_TO_USE_TERMS],
      customTermsNote: offer.customTermsNote || "",
      city: offer.city || "",
      imageUrl: offer.imageUrl || "",
      startDate: toDateInput(offer.startDate),
      endDate: toDateInput(offer.endDate),
      isActive: offer.isActive !== false,
    });
    setModalStep("details");
    setError(null);
    setModalOpen(true);
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      setUploading(true);
      const data = new FormData();
      data.append("file", file);
      data.append("folder", "banners");
      const res = await apiClient.post("/upload/single", data, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      const url = res.data?.data?.url;
      if (url) setForm((prev) => ({ ...prev, imageUrl: url }));
    } catch (err: any) {
      setError(err?.response?.data?.message || "Image upload failed");
    } finally {
      setUploading(false);
    }
  };

  const validateClientForm = (): string | null => {
    if (!form.title.trim()) return "Offer name is required";
    const val = Number(form.discountValue);
    if (!Number.isFinite(val) || val <= 0) return "Discount value must be greater than 0";
    if (form.offerType === "percentage" && val > 100) {
      return "Percentage discount cannot exceed 100%";
    }
    const minBill = form.minBill ? Number(form.minBill) : 0;
    if (form.offerType === "fixed" && minBill > 0 && val > minBill) {
      return "Fixed discount cannot exceed the minimum bill amount";
    }
    if (form.promoCode.trim() && (/\s/.test(form.promoCode.trim()) || !/^[A-Za-z0-9_-]+$/.test(form.promoCode.trim()))) {
      return "Coupon code must use only letters, numbers, hyphens, or underscores without spaces";
    }
    if (form.startDate && form.endDate && new Date(form.endDate) < new Date(form.startDate)) {
      return "Expiry date cannot be before start date";
    }
    if (form.customerLimit && (!Number.isInteger(Number(form.customerLimit)) || Number(form.customerLimit) < 1)) {
      return "Customer limit must be a positive whole number";
    }
    return null;
  };

  const handleSubmit = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setError(null);
    const validationErr = validateClientForm();
    if (validationErr) {
      setError(validationErr);
      return;
    }

    const val = Number(form.discountValue);
    const payload = {
      title: form.title.trim(),
      subtitle: form.subtitle.trim(),
      details: form.details.trim(),
      tag: form.tag.trim() || "SALON OFFER",
      offerType: form.offerType,
      discountValue: val,
      discountPercentage: form.offerType === "percentage" ? Math.round(val) : 0,
      promoCode: form.promoCode.trim().toUpperCase(),
      minBill: form.minBill ? Number(form.minBill) : 0,
      maxDiscount: form.maxDiscount ? Number(form.maxDiscount) : null,
      applicableServiceIds: form.applicableServiceIds,
      customerLimit: form.customerLimit ? parseInt(form.customerLimit, 10) : null,
      oneTimePerCustomer: form.oneTimePerCustomer,
      termsAndConditions: form.termsAndConditions,
      customTermsNote: form.customTermsNote.trim(),
      city: form.city.trim(),
      imageUrl: form.imageUrl.trim(),
      startDate: form.startDate || null,
      endDate: form.endDate || null,
      isActive: form.isActive,
    };

    try {
      setSaving(true);
      if (editingId) {
        await apiClient.put(`/salon-offers/${editingId}`, payload);
      } else {
        await apiClient.post("/salon-offers", payload);
      }
      setModalOpen(false);
      await fetchOffers();
    } catch (err: any) {
      setError(err?.response?.data?.message || "Failed to save offer");
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (offer: SalonOffer) => {
    try {
      await apiClient.put(`/salon-offers/${offer._id}`, {
        isActive: !offer.isActive,
      });
      await fetchOffers();
    } catch (err: any) {
      setError(err?.response?.data?.message || "Failed to update offer status");
    }
  };

  const handleDelete = (id: string) => {
    setDeleteTargetId(id);
  };

  const confirmDeleteOffer = async () => {
    if (!deleteTargetId) return;
    const id = deleteTargetId;
    setDeleteTargetId(null);
    try {
      await apiClient.delete(`/salon-offers/${id}`);
      setOffers((prev) => prev.filter((o) => o._id !== id));
    } catch (err: any) {
      setError(err?.response?.data?.message || "Failed to delete offer");
    }
  };

  const toggleService = (serviceId: string) => {
    setForm((prev) => {
      const exists = prev.applicableServiceIds.includes(serviceId);
      return {
        ...prev,
        applicableServiceIds: exists
          ? prev.applicableServiceIds.filter((id) => id !== serviceId)
          : [...prev.applicableServiceIds, serviceId],
      };
    });
  };

  const toggleTerm = (term: string) => {
    setForm((prev) => {
      const exists = prev.termsAndConditions.includes(term);
      return {
        ...prev,
        termsAndConditions: exists
          ? prev.termsAndConditions.filter((t) => t !== term)
          : [...prev.termsAndConditions, term],
      };
    });
  };

  return (
    <ProtectedRoute page="offers">
      <div className="p-6 max-w-6xl mx-auto space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#1d1d1f]">My Offers</h1>
          <p className="text-sm text-[#6e6e73] mt-0.5">
            Create, preview, publish, and manage salon discount offers with eligibility rules &amp; terms.
          </p>
        </div>
        <button
          onClick={openCreate}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#5E35B1] text-white text-sm font-medium hover:opacity-90 transition-opacity"
        >
          <Plus size={16} />
          Create Offer
        </button>
      </div>

      {/* 3 Status Tabs: Active, Upcoming, Expired */}
      <div className="flex items-center gap-2 border-b border-gray-200 pb-3">
        {(["Active", "Upcoming", "Expired"] as OfferTab[]).map((tab) => {
          const isSelected = activeTab === tab;
          return (
            <button
              key={tab}
              onClick={() => setActiveTab(tab)}
              className={`px-4 py-2 rounded-xl text-sm font-medium transition-colors ${
                isSelected
                  ? "bg-[#5E35B1] text-white"
                  : "bg-gray-100 text-[#6e6e73] hover:bg-gray-200"
              }`}
            >
              {tab} ({tabCounts[tab]})
            </button>
          );
        })}
      </div>

      {error && !modalOpen && (
        <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm">
          {error}
        </div>
      )}

      {loading ? (
        <div className="flex items-center justify-center py-20 text-[#6e6e73]">
          <Loader2 className="animate-spin mr-2" size={20} />
          Loading offers...
        </div>
      ) : filteredOffers.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-gray-300 bg-white p-12 text-center">
          <Sparkles className="mx-auto text-[#5E35B1] mb-3" size={28} />
          <h3 className="font-semibold text-[#1d1d1f]">No {activeTab.toLowerCase()} offers</h3>
          <p className="text-sm text-[#6e6e73] mt-1 max-w-md mx-auto">
            Create an offer with custom percentage or fixed discounts, minimum bill rules, and terms.
          </p>
          <button
            onClick={openCreate}
            className="mt-4 inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#5E35B1] text-white text-sm font-medium"
          >
            <Plus size={15} /> Create Offer
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredOffers.map((offer) => {
            const status = getOfferStatus(offer);
            const badgeColor =
              status === "Active"
                ? "bg-emerald-50 text-emerald-700"
                : status === "Upcoming"
                ? "bg-indigo-50 text-indigo-700"
                : status === "Paused"
                ? "bg-amber-50 text-amber-700"
                : "bg-rose-50 text-rose-700";

            return (
              <div
                key={offer._id}
                className="rounded-2xl border border-gray-200 bg-white overflow-hidden shadow-sm flex flex-col"
              >
                <div className="relative h-36 bg-gradient-to-br from-[#5E35B1] to-[#2B1B58] flex items-center justify-center">
                  {offer.imageUrl ? (
                    <img
                      src={offer.imageUrl}
                      alt={offer.title}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <Tag className="text-white/40" size={36} />
                  )}
                  <span className="absolute top-3 left-3 px-2.5 py-1 rounded-full text-xs font-bold bg-white text-[#5E35B1] shadow">
                    {formatOfferBadge(offer)}
                  </span>
                  <span className={`absolute top-3 right-3 px-2.5 py-1 rounded-full text-[11px] font-semibold ${badgeColor}`}>
                    {status}
                  </span>
                </div>

                <div className="p-4 flex-1 flex flex-col justify-between space-y-3">
                  <div>
                    <h3 className="font-semibold text-[#1d1d1f] line-clamp-1">{offer.title}</h3>
                    {offer.subtitle && (
                      <p className="text-xs text-[#6e6e73] mt-0.5 line-clamp-2">{offer.subtitle}</p>
                    )}

                    <div className="mt-2.5 flex flex-wrap gap-1.5 text-[11px] text-[#6e6e73]">
                      {offer.promoCode && (
                        <span className="px-2 py-0.5 rounded bg-purple-50 text-[#5E35B1] font-mono font-semibold">
                          {offer.promoCode}
                        </span>
                      )}
                      {Number(offer.minBill) > 0 && (
                        <span className="px-2 py-0.5 rounded bg-gray-100">
                          Min ₹{offer.minBill}
                        </span>
                      )}
                      {Number(offer.maxDiscount) > 0 && (
                        <span className="px-2 py-0.5 rounded bg-gray-100">
                          Max ₹{offer.maxDiscount}
                        </span>
                      )}
                      {offer.customerLimit ? (
                        <span className="px-2 py-0.5 rounded bg-gray-100">
                          {offer.usedCount || 0}/{offer.customerLimit} used
                        </span>
                      ) : null}
                      {offer.city && (
                        <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded bg-gray-100">
                          <MapPin size={10} /> {offer.city}
                        </span>
                      )}
                    </div>

                    {(offer.startDate || offer.endDate) && (
                      <p className="text-[11px] text-[#6e6e73] mt-2 flex items-center gap-1">
                        <Calendar size={11} />
                        {offer.startDate ? toDateInput(offer.startDate) : "Now"} →{" "}
                        {offer.endDate ? toDateInput(offer.endDate) : "No expiry"}
                      </p>
                    )}
                  </div>

                  <div className="pt-2 border-t border-gray-100 flex items-center justify-between gap-2">
                    <button
                      onClick={() => handleToggleActive(offer)}
                      className="inline-flex items-center gap-1 text-xs font-medium text-[#6e6e73] hover:text-[#1d1d1f]"
                    >
                      {offer.isActive ? (
                        <>
                          <PauseCircle size={14} /> Pause
                        </>
                      ) : (
                        <>
                          <CheckCircle2 size={14} className="text-emerald-600" /> Resume
                        </>
                      )}
                    </button>
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => openEdit(offer)}
                        className="p-1.5 rounded-lg hover:bg-gray-100 text-[#6e6e73]"
                        title="Edit"
                      >
                        <Pencil size={14} />
                      </button>
                      <button
                        onClick={() => handleDelete(offer._id)}
                        className="p-1.5 rounded-lg hover:bg-rose-50 text-rose-600"
                        title="Delete"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-2xl max-h-[90vh] overflow-y-auto shadow-xl">
            <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100">
              <div>
                <h2 className="text-lg font-semibold text-[#1d1d1f]">
                  {editingId ? "Edit Offer" : "Create Offer"}
                </h2>
                <div className="flex items-center gap-2 mt-2">
                  {(
                    [
                      { id: "details", label: "1. Offer Details" },
                      { id: "terms", label: "2. Terms & Conditions" },
                      { id: "preview", label: "3. Preview" },
                    ] as { id: ModalStep; label: string }[]
                  ).map((step) => (
                    <button
                      key={step.id}
                      type="button"
                      onClick={() => setModalStep(step.id)}
                      className={`px-3 py-1 rounded-lg text-xs font-medium ${
                        modalStep === step.id
                          ? "bg-[#5E35B1] text-white"
                          : "bg-gray-100 text-[#6e6e73]"
                      }`}
                    >
                      {step.label}
                    </button>
                  ))}
                </div>
              </div>
              <button onClick={() => setModalOpen(false)} className="p-1 rounded-lg hover:bg-gray-100">
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-6 space-y-4">
              {error && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm">
                  {error}
                </div>
              )}

              {modalStep === "details" && (
                <div className="space-y-4">
                  {/* Offer Type */}
                  <div>
                    <label className="block text-xs font-medium text-[#6e6e73] mb-1.5">
                      Offer Type *
                    </label>
                    <div className="grid grid-cols-2 gap-3">
                      <button
                        type="button"
                        onClick={() => setForm({ ...form, offerType: "percentage" })}
                        className={`px-4 py-2.5 rounded-xl border text-sm font-medium ${
                          form.offerType === "percentage"
                            ? "border-[#5E35B1] bg-purple-50 text-[#5E35B1]"
                            : "border-gray-200 text-[#6e6e73]"
                        }`}
                      >
                        % Discount Percentage
                      </button>
                      <button
                        type="button"
                        onClick={() => setForm({ ...form, offerType: "fixed" })}
                        className={`px-4 py-2.5 rounded-xl border text-sm font-medium ${
                          form.offerType === "fixed"
                            ? "border-[#5E35B1] bg-purple-50 text-[#5E35B1]"
                            : "border-gray-200 text-[#6e6e73]"
                        }`}
                      >
                        ₹ Fixed Discount
                      </button>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[#6e6e73] mb-1">
                      Offer Name *
                    </label>
                    <input
                      type="text"
                      required
                      value={form.title}
                      onChange={(e) => setForm({ ...form, title: e.target.value })}
                      placeholder="e.g. 20% OFF on Hair Services"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-sm"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-[#6e6e73] mb-1">
                        {form.offerType === "percentage" ? "Discount (%) *" : "Discount (₹) *"}
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={form.offerType === "percentage" ? 100 : undefined}
                        required
                        value={form.discountValue}
                        onChange={(e) => setForm({ ...form, discountValue: e.target.value })}
                        className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#6e6e73] mb-1">
                        Coupon Code
                      </label>
                      <input
                        type="text"
                        value={form.promoCode}
                        onChange={(e) =>
                          setForm({
                            ...form,
                            promoCode: e.target.value.toUpperCase().replace(/\s/g, ""),
                          })
                        }
                        placeholder="HAIR20"
                        className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-sm font-mono uppercase"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-[#6e6e73] mb-1">
                        Minimum Bill (₹)
                      </label>
                      <input
                        type="number"
                        min={0}
                        value={form.minBill}
                        onChange={(e) => setForm({ ...form, minBill: e.target.value })}
                        placeholder="300"
                        className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#6e6e73] mb-1">
                        Maximum Discount Cap (₹)
                      </label>
                      <input
                        type="number"
                        min={1}
                        value={form.maxDiscount}
                        onChange={(e) => setForm({ ...form, maxDiscount: e.target.value })}
                        placeholder="100"
                        className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-sm"
                      />
                    </div>
                  </div>

                  {/* Applicable Services */}
                  {services.length > 0 && (
                    <div>
                      <label className="block text-xs font-medium text-[#6e6e73] mb-1.5">
                        Applicable Services (leave empty for all services)
                      </label>
                      <div className="flex flex-wrap gap-2 max-h-32 overflow-y-auto p-2.5 rounded-xl border border-gray-200">
                        {services.map((svc) => {
                          const selected = form.applicableServiceIds.includes(svc._id);
                          return (
                            <button
                              key={svc._id}
                              type="button"
                              onClick={() => toggleService(svc._id)}
                              className={`px-3 py-1.5 rounded-full text-xs font-medium border transition-colors ${
                                selected
                                  ? "bg-[#5E35B1] text-white border-[#5E35B1]"
                                  : "bg-gray-50 text-[#1d1d1f] border-gray-200"
                              }`}
                            >
                              {svc.name}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-[#6e6e73] mb-1">
                        Start Date
                      </label>
                      <input
                        type="date"
                        value={form.startDate}
                        onChange={(e) => setForm({ ...form, startDate: e.target.value })}
                        className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#6e6e73] mb-1">
                        Expiry Date
                      </label>
                      <input
                        type="date"
                        value={form.endDate}
                        onChange={(e) => setForm({ ...form, endDate: e.target.value })}
                        className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-sm"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-[#6e6e73] mb-1">
                        Customer Redemption Limit
                      </label>
                      <input
                        type="number"
                        min={1}
                        value={form.customerLimit}
                        onChange={(e) => setForm({ ...form, customerLimit: e.target.value })}
                        placeholder="e.g. 1000"
                        className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#6e6e73] mb-1">City</label>
                      {branchCities.length > 0 ? (
                        <select
                          value={form.city}
                          onChange={(e) => setForm({ ...form, city: e.target.value })}
                          className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-sm bg-white"
                        >
                          <option value="">All branch cities ({branchCities.join(", ")})</option>
                          {branchCities.map((c) => (
                            <option key={c} value={c}>
                              {c}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <input
                          type="text"
                          value={form.city}
                          onChange={(e) => setForm({ ...form, city: e.target.value })}
                          placeholder="e.g. Bhubaneswar"
                          className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-sm"
                        />
                      )}
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[#6e6e73] mb-1">
                      Offer Subtitle
                    </label>
                    <input
                      type="text"
                      value={form.subtitle}
                      onChange={(e) => setForm({ ...form, subtitle: e.target.value })}
                      placeholder="Short description shown on offer card"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-sm"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[#6e6e73] mb-1">
                      Banner Image
                    </label>
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={form.imageUrl}
                        onChange={(e) => setForm({ ...form, imageUrl: e.target.value })}
                        placeholder="https://... or upload below"
                        className="flex-1 px-3.5 py-2.5 rounded-xl border border-gray-200 text-sm"
                      />
                      <label className="inline-flex items-center gap-1.5 px-3 py-2.5 rounded-xl border border-gray-200 text-xs font-medium cursor-pointer hover:bg-gray-50">
                        {uploading ? <Loader2 className="animate-spin" size={14} /> : <Upload size={14} />}
                        Upload
                        <input type="file" accept="image/*" onChange={handleImageUpload} className="hidden" />
                      </label>
                    </div>
                  </div>
                </div>
              )}

              {modalStep === "terms" && (
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <p className="text-xs text-[#6e6e73]">
                      Select the Terms &amp; Conditions to display to customers before booking:
                    </p>
                    <label className="inline-flex items-center gap-2 text-xs font-medium text-[#1d1d1f]">
                      <input
                        type="checkbox"
                        checked={form.oneTimePerCustomer}
                        onChange={(e) =>
                          setForm({ ...form, oneTimePerCustomer: e.target.checked })
                        }
                      />
                      One-time per customer
                    </label>
                  </div>

                  <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                    {READY_TO_USE_TERMS.map((term, i) => {
                      const checked = form.termsAndConditions.includes(term);
                      return (
                        <label
                          key={i}
                          className="flex items-start gap-2.5 p-2.5 rounded-xl border border-gray-200 text-xs text-[#1d1d1f] cursor-pointer hover:bg-gray-50"
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleTerm(term)}
                            className="mt-0.5"
                          />
                          <span>{term}</span>
                        </label>
                      );
                    })}
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[#6e6e73] mb-1">
                      Custom Note (optional)
                    </label>
                    <textarea
                      rows={2}
                      value={form.customTermsNote}
                      onChange={(e) => setForm({ ...form, customTermsNote: e.target.value })}
                      placeholder="Add any extra salon-specific rule..."
                      className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-sm"
                    />
                  </div>
                </div>
              )}

              {modalStep === "preview" && (
                <div className="space-y-4">
                  <div className="rounded-2xl overflow-hidden border border-gray-200">
                    <div className="p-5 bg-gradient-to-br from-[#5E35B1] to-[#2B1B58] text-white">
                      <span className="inline-block px-2.5 py-1 rounded-full bg-white/15 text-[11px] font-semibold">
                        {form.tag || "SALON OFFER"}
                      </span>
                      <div className="mt-3 text-3xl font-bold">
                        {formatOfferBadge({
                          offerType: form.offerType,
                          discountValue: Number(form.discountValue) || 0,
                        })}
                      </div>
                      <div className="text-base font-medium mt-1">
                        {form.title || "Untitled Offer"}
                      </div>
                      {form.promoCode && (
                        <div className="mt-3 inline-block px-3 py-1 rounded-lg bg-white text-[#5E35B1] font-mono text-xs font-bold">
                          CODE: {form.promoCode}
                        </div>
                      )}
                    </div>
                    <div className="p-4 bg-white space-y-2.5 text-xs text-[#1d1d1f]">
                      <div className="flex items-center justify-between">
                        <span className="text-[#6e6e73] flex items-center gap-1.5">
                          <Calendar size={13} /> Valid Dates
                        </span>
                        <span className="font-medium">
                          {form.startDate || "Immediate"} → {form.endDate || "No expiry"}
                        </span>
                      </div>
                      {form.minBill && (
                        <div className="flex items-center justify-between">
                          <span className="text-[#6e6e73]">Minimum Bill</span>
                          <span className="font-medium">₹{form.minBill}</span>
                        </div>
                      )}
                      {form.maxDiscount && (
                        <div className="flex items-center justify-between">
                          <span className="text-[#6e6e73]">Maximum Discount</span>
                          <span className="font-medium">₹{form.maxDiscount}</span>
                        </div>
                      )}
                      {form.customerLimit && (
                        <div className="flex items-center justify-between">
                          <span className="text-[#6e6e73] flex items-center gap-1.5">
                            <Users size={13} /> Customer Limit
                          </span>
                          <span className="font-medium">{form.customerLimit} redemptions</span>
                        </div>
                      )}
                      <div className="flex items-center justify-between">
                        <span className="text-[#6e6e73] flex items-center gap-1.5">
                          <Scissors size={13} /> Applicable Services
                        </span>
                        <span className="font-medium">
                          {form.applicableServiceIds.length === 0
                            ? "All Services"
                            : `${form.applicableServiceIds.length} selected`}
                        </span>
                      </div>
                      <div className="pt-2 border-t border-gray-100">
                        <div className="font-semibold flex items-center gap-1.5 mb-1.5">
                          <FileText size={13} /> Terms &amp; Conditions ({form.termsAndConditions.length})
                        </div>
                        <ul className="list-disc pl-4 space-y-1 text-[11px] text-[#6e6e73] max-h-28 overflow-y-auto">
                          {form.termsAndConditions.map((t, idx) => (
                            <li key={idx}>{t}</li>
                          ))}
                          {form.customTermsNote && <li>{form.customTermsNote}</li>}
                        </ul>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              <div className="pt-3 flex items-center justify-between gap-2 border-t border-gray-100">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-gray-200 text-sm text-[#6e6e73]"
                >
                  Cancel
                </button>
                <div className="flex items-center gap-2">
                  {modalStep === "details" && (
                    <button
                      type="button"
                      onClick={() => setModalStep("terms")}
                      className="px-4 py-2 rounded-xl bg-[#5E35B1] text-white text-sm font-medium"
                    >
                      Next: Terms &amp; Conditions →
                    </button>
                  )}
                  {modalStep === "terms" && (
                    <button
                      type="button"
                      onClick={() => setModalStep("preview")}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#5E35B1] text-white text-sm font-medium"
                    >
                      <Eye size={14} /> Preview Offer →
                    </button>
                  )}
                  {modalStep === "preview" && (
                    <button
                      type="submit"
                      disabled={saving}
                      className="inline-flex items-center gap-2 px-5 py-2 rounded-xl bg-[#5E35B1] text-white text-sm font-medium disabled:opacity-60"
                    >
                      {saving && <Loader2 className="animate-spin" size={14} />}
                      {editingId ? "Update Offer" : "Publish Offer"}
                    </button>
                  )}
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmModal
        isOpen={Boolean(deleteTargetId)}
        title="Delete Offer"
        message="Are you sure you want to delete this offer? This action cannot be undone."
        confirmLabel="Delete Offer"
        onConfirm={confirmDeleteOffer}
        onCancel={() => setDeleteTargetId(null)}
      />
    </div>
    </ProtectedRoute>
  );
}
