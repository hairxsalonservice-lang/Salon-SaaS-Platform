"use client";

import { useEffect, useState } from "react";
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
} from "lucide-react";
import apiClient from "@/lib/api-client";
import { useBranch } from "@/hooks/useBranch";

interface SalonOffer {
  _id: string;
  title: string;
  subtitle?: string;
  details?: string;
  tag?: string;
  ctaText?: string;
  imageUrl?: string;
  promoCode?: string;
  discountPercentage?: number;
  city?: string;
  isActive: boolean;
  startDate?: string | null;
  endDate?: string | null;
  clickCount?: number;
}

interface OfferForm {
  title: string;
  subtitle: string;
  details: string;
  tag: string;
  discountPercentage: string;
  promoCode: string;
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
  discountPercentage: "15",
  promoCode: "",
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

export default function OffersPage() {
  const { branches } = useBranch();
  const branchCities = Array.from(
    new Set(
      (branches || [])
        .map((b: any) => b?.address?.city?.trim())
        .filter((c: unknown): c is string => Boolean(c))
    )
  );
  const [offers, setOffers] = useState<SalonOffer[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<OfferForm>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);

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

  const openCreate = () => {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setModalOpen(true);
  };

  const openEdit = (offer: SalonOffer) => {
    setEditingId(offer._id);
    setForm({
      title: offer.title || "",
      subtitle: offer.subtitle || "",
      details: offer.details || "",
      tag: offer.tag || "SALON OFFER",
      discountPercentage: String(offer.discountPercentage ?? 10),
      promoCode: offer.promoCode || "",
      city: offer.city || "",
      imageUrl: offer.imageUrl || "",
      startDate: toDateInput(offer.startDate),
      endDate: toDateInput(offer.endDate),
      isActive: offer.isActive !== false,
    });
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

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const pct = Number(form.discountPercentage);
    if (!form.title.trim()) {
      setError("Offer title is required");
      return;
    }
    if (!Number.isFinite(pct) || pct < 1 || pct > 90) {
      setError("Discount percentage must be between 1 and 90");
      return;
    }

    const payload = {
      title: form.title.trim(),
      subtitle: form.subtitle.trim(),
      details: form.details.trim(),
      tag: form.tag.trim() || "SALON OFFER",
      discountPercentage: Math.round(pct),
      promoCode: form.promoCode.trim().toUpperCase(),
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
      setOffers((prev) =>
        prev.map((o) =>
          o._id === offer._id ? { ...o, isActive: !o.isActive } : o
        )
      );
    } catch (err: any) {
      setError(err?.response?.data?.message || "Failed to update offer status");
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm("Delete this offer?")) return;
    try {
      await apiClient.delete(`/salon-offers/${id}`);
      setOffers((prev) => prev.filter((o) => o._id !== id));
    } catch (err: any) {
      setError(err?.response?.data?.message || "Failed to delete offer");
    }
  };

  return (
    <div className="p-6 max-w-6xl mx-auto space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#1d1d1f]">Salon Offers</h1>
          <p className="text-sm text-[#6e6e73] mt-0.5">
            Create promotional offers shown on the Customer App home carousel and automatically deducted at checkout.
          </p>
        </div>
        <button
          onClick={openCreate}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#1d1d1f] text-white text-sm font-medium hover:opacity-90 transition-opacity"
        >
          <Plus size={16} />
          Add Offer
        </button>
      </div>

      {error && (
        <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm">
          {error}
        </div>
      )}

      {loading ? (
        <div className="flex items-center justify-center py-20 text-[#6e6e73]">
          <Loader2 className="animate-spin mr-2" size={18} />
          Loading offers...
        </div>
      ) : offers.length === 0 ? (
        <div className="bg-white border border-[#e5e5ea] rounded-2xl p-12 text-center">
          <div className="w-12 h-12 rounded-2xl bg-[#f5f5f7] flex items-center justify-center mx-auto mb-3 text-[#6e6e73]">
            <Sparkles size={22} />
          </div>
          <h2 className="text-base font-semibold text-[#1d1d1f]">No offers yet</h2>
          <p className="text-sm text-[#6e6e73] mt-1 max-w-md mx-auto">
            Add your first salon offer to promote discounts on the customer home screen and automatically apply them to bookings.
          </p>
          <button
            onClick={openCreate}
            className="mt-4 inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#0071e3] text-white text-sm font-medium"
          >
            <Plus size={16} />
            Create First Offer
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {offers.map((offer) => (
            <div
              key={offer._id}
              className="bg-white border border-[#e5e5ea] rounded-2xl overflow-hidden flex flex-col"
            >
              {offer.imageUrl ? (
                <img
                  src={offer.imageUrl}
                  alt={offer.title}
                  className="w-full h-36 object-cover bg-[#f5f5f7]"
                />
              ) : (
                <div className="w-full h-36 bg-[#f5f5f7] flex items-center justify-center text-[#86868b]">
                  <Tag size={28} />
                </div>
              )}
              <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                <div>
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700">
                      {offer.discountPercentage || 0}% OFF
                    </span>
                    <button
                      onClick={() => handleToggleActive(offer)}
                      className={`inline-flex items-center gap-1 text-[11px] font-medium px-2 py-0.5 rounded-full ${
                        offer.isActive
                          ? "bg-blue-50 text-blue-700"
                          : "bg-[#f5f5f7] text-[#6e6e73]"
                      }`}
                    >
                      {offer.isActive ? (
                        <>
                          <CheckCircle2 size={12} /> Active
                        </>
                      ) : (
                        <>
                          <PauseCircle size={12} /> Paused
                        </>
                      )}
                    </button>
                  </div>
                  <h3 className="font-semibold text-[#1d1d1f] text-[15px] line-clamp-1">
                    {offer.title}
                  </h3>
                  {offer.subtitle && (
                    <p className="text-xs text-[#6e6e73] mt-1 line-clamp-2">
                      {offer.subtitle}
                    </p>
                  )}
                  <div className="mt-2 flex flex-wrap gap-2 text-[11px] text-[#6e6e73]">
                    {offer.city && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#f5f5f7] text-[#1d1d1f]">
                        <MapPin size={10} />
                        {offer.city}
                      </span>
                    )}
                    {offer.promoCode && (
                      <span className="px-2 py-0.5 rounded bg-[#f5f5f7] font-mono font-semibold text-[#1d1d1f]">
                        {offer.promoCode}
                      </span>
                    )}
                    {(offer.startDate || offer.endDate) && (
                      <span>
                        {toDateInput(offer.startDate) || "Now"} →{" "}
                        {toDateInput(offer.endDate) || "Ongoing"}
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex items-center justify-between pt-3 border-t border-[#e5e5ea]">
                  <span className="text-[11px] text-[#86868b]">
                    {offer.clickCount ?? 0} views
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      onClick={() => openEdit(offer)}
                      className="p-1.5 rounded-lg text-[#6e6e73] hover:bg-[#f5f5f7] hover:text-[#1d1d1f]"
                      title="Edit"
                    >
                      <Pencil size={15} />
                    </button>
                    <button
                      onClick={() => handleDelete(offer._id)}
                      className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50"
                      title="Delete"
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white border border-[#e5e5ea] rounded-2xl w-full max-w-lg max-h-[90vh] overflow-y-auto p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold text-[#1d1d1f]">
                {editingId ? "Edit Offer" : "Create Salon Offer"}
              </h2>
              <button
                onClick={() => setModalOpen(false)}
                className="p-1 rounded-lg text-[#6e6e73] hover:bg-[#f5f5f7]"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-[#6e6e73] mb-1">
                  Offer Title *
                </label>
                <input
                  type="text"
                  required
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                  placeholder="e.g. Weekend Glow 20% Off"
                  className="w-full px-3 py-2 rounded-xl border border-[#d2d2d7] bg-white text-[#1d1d1f] text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#6e6e73] mb-1">
                  Subtitle / Description
                </label>
                <input
                  type="text"
                  value={form.subtitle}
                  onChange={(e) => setForm({ ...form, subtitle: e.target.value })}
                  placeholder="e.g. Valid on all haircuts & facials"
                  className="w-full px-3 py-2 rounded-xl border border-[#d2d2d7] bg-white text-[#1d1d1f] text-sm"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#6e6e73] mb-1">
                    Discount % (1–90) *
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={90}
                    required
                    value={form.discountPercentage}
                    onChange={(e) =>
                      setForm({ ...form, discountPercentage: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-[#d2d2d7] bg-white text-[#1d1d1f] text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#6e6e73] mb-1">
                    Promo Code (optional)
                  </label>
                  <input
                    type="text"
                    value={form.promoCode}
                    onChange={(e) =>
                      setForm({ ...form, promoCode: e.target.value.toUpperCase() })
                    }
                    placeholder="e.g. GLOW20"
                    className="w-full px-3 py-2 rounded-xl border border-[#d2d2d7] bg-white text-[#1d1d1f] text-sm font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#6e6e73] mb-1">
                    Start Date (optional)
                  </label>
                  <input
                    type="date"
                    value={form.startDate}
                    onChange={(e) => setForm({ ...form, startDate: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-[#d2d2d7] bg-white text-[#1d1d1f] text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#6e6e73] mb-1">
                    End Date (optional)
                  </label>
                  <input
                    type="date"
                    value={form.endDate}
                    onChange={(e) => setForm({ ...form, endDate: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-[#d2d2d7] bg-white text-[#1d1d1f] text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#6e6e73] mb-1">
                  Target City
                </label>
                <select
                  value={form.city}
                  onChange={(e) => setForm({ ...form, city: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-[#d2d2d7] bg-white text-[#1d1d1f] text-sm"
                >
                  <option value="">All My Branch Cities</option>
                  {branchCities.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                  {form.city && !branchCities.includes(form.city) && (
                    <option value={form.city}>{form.city}</option>
                  )}
                </select>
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
                    placeholder="https://... or upload an image"
                    className="flex-1 px-3 py-2 rounded-xl border border-[#d2d2d7] bg-white text-[#1d1d1f] text-sm"
                  />
                  <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#f5f5f7] text-[#1d1d1f] text-xs font-medium cursor-pointer hover:bg-[#e8e8ed]">
                    {uploading ? (
                      <Loader2 size={14} className="animate-spin" />
                    ) : (
                      <Upload size={14} />
                    )}
                    Upload
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleImageUpload}
                      className="hidden"
                      disabled={uploading}
                    />
                  </label>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#6e6e73] mb-1">
                  Terms & Details (optional)
                </label>
                <textarea
                  rows={2}
                  value={form.details}
                  onChange={(e) => setForm({ ...form, details: e.target.value })}
                  placeholder="Any offer terms..."
                  className="w-full px-3 py-2 rounded-xl border border-[#d2d2d7] bg-white text-[#1d1d1f] text-sm"
                />
              </div>

              <label className="flex items-center gap-2 text-sm text-[#1d1d1f] cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.isActive}
                  onChange={(e) => setForm({ ...form, isActive: e.target.checked })}
                  className="rounded"
                />
                Active (visible on Customer App & auto-applied at checkout)
              </label>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-sm text-[#6e6e73] hover:bg-[#f5f5f7]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving || uploading}
                  className="px-4 py-2 rounded-xl bg-[#0071e3] text-white text-sm font-medium disabled:opacity-50"
                >
                  {saving ? "Saving..." : editingId ? "Update Offer" : "Publish Offer"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
