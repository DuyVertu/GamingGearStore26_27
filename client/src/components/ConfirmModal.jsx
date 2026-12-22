import { useEffect } from 'react';
import { AlertTriangle, X, Loader2 } from 'lucide-react';

const VARIANT_STYLES = {
  danger: {
    iconWrap: 'bg-rose-50 border-rose-200 text-rose-600',
    confirmBtn: 'bg-rose-600 hover:bg-rose-700 disabled:bg-rose-400 text-white',
  },
  warning: {
    iconWrap: 'bg-amber-50 border-amber-200 text-amber-600',
    confirmBtn: 'bg-amber-500 hover:bg-amber-600 disabled:bg-amber-300 text-white',
  },
};

const ConfirmModal = ({
  isOpen = false,
  title = 'Xác nhận hành động',
  message = 'Bạn có chắc chắn muốn thực hiện hành động này?',
  confirmText = 'Xác nhận',
  cancelText = 'Hủy',
  variant = 'danger',
  loading = false,
  onConfirm,
  onCancel,
}) => {
  useEffect(() => {
    if (!isOpen) return undefined;

    const handleKeyDown = (event) => {
      if (event.key === 'Escape' && !loading) {
        event.stopPropagation();
        onCancel?.();
      }
    };

    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [isOpen, loading, onCancel]);

  if (!isOpen) return null;

  const styles = VARIANT_STYLES[variant] || VARIANT_STYLES.danger;

  const handleBackdropClick = (event) => {
    if (event.target === event.currentTarget && !loading) {
      onCancel?.();
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-modal-title"
      onClick={handleBackdropClick}
      className="fixed inset-0 z-[60] bg-slate-900/55 backdrop-blur-[1px] flex items-center justify-center p-4"
    >
      <div className="bg-white border border-slate-200 rounded-xl shadow-xl max-w-md w-full overflow-hidden">
        <div className="p-5 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-3">
              <div
                className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 ${styles.iconWrap}`}
              >
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <h3
                  id="confirm-modal-title"
                  className="text-sm font-extrabold text-slate-900 leading-snug"
                >
                  {title}
                </h3>
                <div className="text-xs text-slate-600 leading-relaxed">{message}</div>
              </div>
            </div>

            <button
              type="button"
              disabled={loading}
              onClick={() => !loading && onCancel?.()}
              aria-label="Đóng hộp thoại"
              className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed transition-all duration-200 shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="px-5 py-3.5 bg-[#f8fafc] border-t border-slate-100 flex items-center justify-end gap-2">
          <button
            type="button"
            disabled={loading}
            onClick={() => !loading && onCancel?.()}
            className="px-4 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 disabled:opacity-50 disabled:cursor-not-allowed transition-all duration-200"
          >
            {cancelText}
          </button>
          <button
            type="button"
            disabled={loading}
            onClick={() => !loading && onConfirm?.()}
            className={`inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg text-xs font-bold shadow-sm disabled:cursor-not-allowed transition-all duration-200 ${styles.confirmBtn}`}
          >
            {loading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            <span>{loading ? 'Đang xử lý...' : confirmText}</span>
          </button>
        </div>
      </div>
    </div>
  );
};

export default ConfirmModal;
