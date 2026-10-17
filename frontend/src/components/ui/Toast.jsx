import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';

const ToastContext = createContext(null);

// Toast manager singleton - works both inside and outside React components
class ToastManager {
  constructor() {
    this.toasts = [];
    this.listeners = [];
    this.maxToasts = 5;
    this.defaultDuration = 4000;
  }

  subscribe(listener) {
    this.listeners.push(listener);
    return () => {
      const index = this.listeners.indexOf(listener);
      if (index > -1) {
        this.listeners.splice(index, 1);
      }
    };
  }

  notify() {
    this.listeners.forEach(listener => listener(this.toasts));
  }

  enqueue(payload) {
    const key = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
    const variant = payload.variant || 'info';
    const duration = payload.duration ?? this.defaultDuration;

    const newToast = {
      key,
      title: payload.title,
      message: payload.message,
      variant,
      duration,
      onClose: payload.onClose
    };

    // Enforce max toasts limit
    this.toasts = [...this.toasts, newToast];
    if (this.toasts.length > this.maxToasts) {
      this.toasts = this.toasts.slice(-this.maxToasts);
    }

    this.notify();

    // Auto-dismiss timer
    setTimeout(() => {
      this.dismiss(key);
      if (payload.onClose) payload.onClose();
    }, duration);

    return key;
  }

  dismiss(key) {
    this.toasts = this.toasts.filter(t => t.key !== key);
    this.notify();
  }

  dismissAll() {
    this.toasts = [];
    this.notify();
  }
}

// Create singleton instance
const toastManager = new ToastManager();

/**
 * Toast variant types
 * - success: Green (emerald) — for success messages
 * - info: Blue — for informational messages (default)
 * - warning: Amber — for warnings / cautions
 * - danger: Red — for errors / destructive confirmations
 */
const VARIANT_CLASSES = {
  success: 'bg-emerald-500 text-black border-emerald-400',
  info: 'bg-blue-500 text-white border-blue-400',
  warning: 'bg-amber-500 text-black border-amber-400',
  danger: 'bg-red-500 text-white border-red-400'
};

export const ToastProvider = ({ children }) => {
  const [toasts, setToasts] = useState([]);

  useEffect(() => {
    const subscription = toastManager.subscribe(setToasts);
    // Initial sync
    setToasts(toastManager.toasts);
    return subscription;
  }, []);

  // Expose manager methods for external use
  const value = {
    toasts,
    enqueue: toastManager.enqueue.bind(toastManager),
    dismiss: toastManager.dismiss.bind(toastManager),
    dismissAll: toastManager.dismissAll.bind(toastManager)
  };

  return (
    <ToastContext.Provider value={value}>
      {children}
      <ToastContainer toasts={toasts} onDismiss={toastManager.dismiss.bind(toastManager)} />
    </ToastContext.Provider>
  );
};

/**
 * Hook for consuming the toast API in any component
 */
export const useToast = () => {
  const context = useContext(ToastContext);
  if (!context) {
    // Fallback to singleton manager for non-component usage
    return {
      toasts: [],
      enqueue: toastManager.enqueue.bind(toastManager),
      dismiss: toastManager.dismiss.bind(toastManager),
      dismissAll: toastManager.dismissAll.bind(toastManager)
    };
  }
  return context;
};

/**
 * ToastContainer — Renders all active toasts as a floating stack
 */
const ToastContainer = ({ toasts, onDismiss }) => {
  if (!toasts.length) return null;

  return (
    <div className="fixed top-4 right-4 z-[9999] flex flex-col gap-2 pointer-events-none w-full max-w-sm">
      {toasts.map(toast => (
        <ToastItem
          key={toast.key}
          toast={toast}
          onDismiss={() => onDismiss(toast.key)}
        />
      ))}
    </div>
  );
};

/**
 * Individual ToastItem — Self-contained dismissible toast with icon, title, message, close button
 */
const ToastItem = ({ toast, onDismiss }) => {
  const { key, title, message, variant = 'info', duration = 4000, onClose } = toast;

  // Auto-dismiss timer
  useEffect(() => {
    const timer = setTimeout(() => {
      onDismiss();
      if (onClose) onClose();
    }, duration);
    return () => clearTimeout(timer);
  }, [duration, onDismiss, onClose]);

  const variantClass = VARIANT_CLASSES[variant] || VARIANT_CLASSES.info;

  // Icons per variant
  const icons = {
    success: <svg className="w-5 h-5 flex-shrink-0" fill="currentColor" viewBox="0 0 20 20"><path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clipRule="evenodd" /></svg>,
    info: <svg className="w-5 h-5 flex-shrink-0" fill="currentColor" viewBox="0 0 20 20"><path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7-4a1 1 0 11-2 0 1 1 0 012 0zM9 9a1 1 0 000 2v3a1 1 0 001 1h1a1 1 0 100-2v-3a1 1 0 00-1-1H9z" clipRule="evenodd" /></svg>,
    warning: <svg className="w-5 h-5 flex-shrink-0" fill="currentColor" viewBox="0 0 20 20"><path fillRule="evenodd" d="M8.257 3.099c.765-1.36 2.722-1.36 3.486 0l5.58 9.92c.75 1.334-.213 2.98-1.742 2.98H4.42c-1.53 0-2.493-1.646-1.743-2.98l5.58-9.92zM11 13a1 1 0 11-2 0 1 1 0 012 0zm-1-8a1 1 0 00-1 1v3a1 1 0 002 0V6a1 1 0 002 0V6a1 1 0 00-1-1z" clipRule="evenodd" /></svg>,
    danger: <svg className="w-5 h-5 flex-shrink-0" fill="currentColor" viewBox="0 0 20 20"><path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zM8.707 7.293a1 1 0 00-1.414 1.414L8.586 10l-1.293 1.293a1 1 0 101.414 1.414L10 11.414l1.293 1.293a1 1 0 001.414-1.414L11.414 10l1.293-1.293a1 1 0 00-1.414-1.414L10 8.586 8.707 7.293z" clipRule="evenodd" /></svg>
  };

  return (
    <div
      className={`pointer-events-auto flex items-start gap-3 p-4 rounded-xl border shadow-lg animate-in slide-in-from-top duration-200 ${variantClass}`}
      role="alert"
      aria-live="polite"
    >
      <div className="flex-shrink-0 mt-0.5">
        {icons[variant] || icons.info}
      </div>
      <div className="flex-1 min-w-0">
        {title && (
          <h4 className="font-bold text-sm mb-1">{title}</h4>
        )}
        {message && (
          <p className="text-sm leading-relaxed">{message}</p>
        )}
      </div>
      <button
        onClick={() => {
          onDismiss();
          if (onClose) onClose();
        }}
        className="flex-shrink-0 p-1 rounded hover:bg-black/10 transition text-2xl leading-none opacity-60 hover:opacity-100"
        aria-label="Dismiss toast"
      >
        ×
      </button>
    </div>
  );
};

/**
 * Convenience functions for common toast patterns
 * Usage: import { toast } from '../ui/Toast'; toast.success('Saved!');
 * These work both inside and outside React components
 */
export const toast = {
  success: (message, options = {}) => {
    return toastManager.enqueue({ message, variant: 'success', ...options });
  },
  info: (message, options = {}) => {
    return toastManager.enqueue({ message, variant: 'info', ...options });
  },
  warning: (message, options = {}) => {
    return toastManager.enqueue({ message, variant: 'warning', ...options });
  },
  danger: (message, options = {}) => {
    return toastManager.enqueue({ message, variant: 'danger', ...options });
  },
  /**
   * Confirm toast — replaces window.confirm()
   * Returns a Promise that resolves to true (confirm) or false (dismiss/cancel)
   * Works both inside and outside React components
   */
  confirm: (title, message, options = {}) => {
    return new Promise((resolve) => {
      toastManager.enqueue({
        title,
        message,
        variant: 'danger',
        duration: 10000,
        onClose: () => resolve(false)
      });
    });
  }
};