"use client";

import { useState, useEffect } from "react";
import { AlertTriangle, Info, X } from "lucide-react";

export interface ConfirmModalProps {
  isOpen: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: "danger" | "primary" | "info";
  hideCancel?: boolean;
  promptPlaceholder?: string;
  promptDefaultValue?: string;
  onConfirm: (inputValue?: string) => void;
  onCancel: () => void;
}

export default function ConfirmModal({
  isOpen,
  title,
  message,
  confirmLabel = "Confirm",
  cancelLabel = "Cancel",
  variant = "danger",
  hideCancel = false,
  promptPlaceholder,
  promptDefaultValue = "",
  onConfirm,
  onCancel,
}: ConfirmModalProps) {
  const [inputVal, setInputVal] = useState(promptDefaultValue);

  useEffect(() => {
    if (isOpen) setInputVal(promptDefaultValue);
  }, [isOpen, promptDefaultValue]);

  if (!isOpen) return null;

  const confirmBtnClass =
    variant === "danger"
      ? "bg-rose-600 hover:bg-rose-700 text-white"
      : "bg-[#0071e3] hover:bg-[#0062c4] text-white";

  return (
    <div
      className="fixed inset-0 z-[100] bg-slate-900/45 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={onCancel}
    >
      <div
        className="bg-white rounded-2xl w-full max-w-sm p-6 shadow-2xl border border-slate-100 animate-slide-up"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 mb-3">
          <div className="flex items-center gap-2.5">
            <div
              className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                variant === "danger"
                  ? "bg-rose-50 text-rose-600"
                  : "bg-blue-50 text-[#0071e3]"
              }`}
            >
              {variant === "danger" ? <AlertTriangle size={18} /> : <Info size={18} />}
            </div>
            <h3 className="text-sm font-extrabold text-slate-900">{title}</h3>
          </div>
          <button
            onClick={onCancel}
            className="text-slate-400 hover:text-slate-600 p-1 rounded-lg"
            aria-label="Close"
          >
            <X size={16} />
          </button>
        </div>

        <p className="text-xs font-medium text-slate-600 leading-relaxed mb-4">
          {message}
        </p>

        {promptPlaceholder !== undefined && (
          <input
            type="text"
            value={inputVal}
            onChange={(e) => setInputVal(e.target.value)}
            placeholder={promptPlaceholder}
            autoFocus
            className="w-full mb-4 px-3 py-2 text-xs font-medium text-slate-800 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-[#0071e3]"
          />
        )}

        <div className="flex items-center justify-end gap-2.5">
          {!hideCancel && (
            <button
              onClick={onCancel}
              className="px-4 py-2 text-xs font-bold text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors"
            >
              {cancelLabel}
            </button>
          )}
          <button
            onClick={() => onConfirm(promptPlaceholder !== undefined ? inputVal : undefined)}
            className={`px-4 py-2 text-xs font-bold rounded-xl transition-colors ${confirmBtnClass}`}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
