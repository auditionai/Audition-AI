import type { Feature, UserProfile, ViewId } from '../../types';

export type PreviewId =
  | 'preview1'
  | 'preview2'
  | 'preview3'
  | 'preview4'
  | 'preview5'
  | 'preview6'
  | 'preview7'
  | 'preview8'
  | 'preview9'
  | 'preview10';

export type PreviewPageKey =
  | 'landing'
  | 'login'
  | 'register'
  | 'home'
  | 'image'
  | 'prompt_image'
  | 'video'
  | 'motion'
  | 'edit'
  | 'dance_orders'
  | 'prompt_library'
  | 'gallery'
  | 'topup'
  | 'free_vcoin'
  | 'payment_gateway'
  | 'profile'
  | 'guide'
  | 'about'
  | 'support'
  | 'admin';

export interface PreviewRouteState {
  previewId: PreviewId;
  page: PreviewPageKey;
  toolId: string | null;
  pathname: string;
  search: string;
}

export interface PreviewToastItem {
  id: string;
  message: string;
  type: 'info' | 'success' | 'warning' | 'error';
}

export interface PreviewConfirmState {
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  resolve: (ok: boolean) => void;
}

export type PreviewUser = UserProfile & {
  role?: 'user' | 'admin';
  account_status?: string;
  lock_reason?: string;
  account_warning?: string;
};

export interface PreviewNavTarget {
  page: PreviewPageKey;
  toolId?: string;
  feature?: Feature;
  view?: ViewId;
}
