import { createContext, useContext } from 'react';
import type { ToastInput } from './Toast';

export interface ToastApi {
  success(message: string): void;
  error(message: string): void;
  show(input: ToastInput): void;
}

export const ToastContext = createContext<ToastApi | null>(null);

export function useToast(): ToastApi {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used inside <ToastProvider>');
  return ctx;
}
