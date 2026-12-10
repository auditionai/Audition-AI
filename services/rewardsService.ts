import { supabase, getSupabaseAuthHeader } from './supabaseClient';
import { invalidateUserProfileCache } from './economyService';
import {
  DEFAULT_REFERRAL_CONFIG,
  DEFAULT_TOPUP_MILESTONES_CONFIG,
  normalizeReferralConfig,
  normalizeTopupMilestonesConfig,
  type ReferralConfig,
  type TopupMilestonesConfig,
} from '../shared/rewardsConfig';

export interface TopupStatsSummary {
  totalPaidVnd: number;
  totalSavedVnd: number;
  paidCount: number;
  firstPaidAt: string | null;
  lastPaidAt: string | null;
}

export interface TopupClaimRecord {
  milestone_key: string;
  period_key: string;
  reward_vcoin: number;
  created_at: string;
}

export interface PaymentHistoryItem {
  id: string;
  order_code: string;
  package_id?: string | null;
  amount_vnd: number;
  original_amount_vnd?: number | null;
  discount_amount_vnd?: number | null;
  topup_giftcode?: string | null;
  vcoin_received: number;
  status: string;
  payment_method?: string | null;
  paid_at?: string | null;
  created_at: string;
}

export interface ReferralStatsSummary {
  totalReferredCount: number;
  paidReferredCount: number;
  thisMonthReferredCount: number;
  totalReferralVcoin: number;
  thisMonthReferralVcoin: number;
  monthKey: string;
  monthlyBonusClaimed: boolean;
}

export interface ReferralRewardItem {
  id: string;
  referred_user_id?: string | null;
  reward_type: 'commission' | 'monthly_bonus' | 'milestone' | string;
  source_key: string;
  amount_vnd?: number | null;
  reward_vcoin: number;
  status: 'credited' | 'pending' | 'cancelled' | string;
  note?: string | null;
  created_at: string;
}

export interface RewardsSummaryResponse {
  referralCode: string;
  bookmarkClaimedAt: string | null;
  topupConfig: TopupMilestonesConfig;
  referralConfig: ReferralConfig;
  topupStats: TopupStatsSummary;
  topupClaims: TopupClaimRecord[];
  paymentHistory: PaymentHistoryItem[];
  referralStats: ReferralStatsSummary;
  referralRewards: ReferralRewardItem[];
}

const PENDING_REF_STORAGE_KEY = 'auditionai_pending_ref_code';
const ACCOUNT_TAB_INTENT_KEY = 'auditionai_account_tab_intent';

export const setAccountTabIntent = (tab: 'overview' | 'topup_history' | 'referral' | 'settings') => {
  try {
    window.sessionStorage.setItem(ACCOUNT_TAB_INTENT_KEY, tab);
  } catch {
    // ignore
  }
};

export const consumeAccountTabIntent = (): 'overview' | 'topup_history' | 'referral' | 'settings' | null => {
  try {
    const val = window.sessionStorage.getItem(ACCOUNT_TAB_INTENT_KEY);
    if (val) {
      window.sessionStorage.removeItem(ACCOUNT_TAB_INTENT_KEY);
      if (val === 'giftcode') return 'overview';
      if (val === 'security') return 'settings';
      if (['overview', 'topup_history', 'referral', 'settings'].includes(val)) {
        return val as any;
      }
    }
  } catch {
    // ignore
  }
  return null;
};

export const captureReferralCodeFromUrl = () => {
  if (typeof window === 'undefined') return;
  try {
    const url = new URL(window.location.href);
    const paramRef = url.searchParams.get('ref')?.trim();
    const pathMatch = url.pathname.match(/^\/r\/([a-zA-Z0-9_-]{4,32})\/?$/);
    const code = (paramRef || pathMatch?.[1] || '').trim().toLowerCase();
    if (code) {
      window.localStorage.setItem(PENDING_REF_STORAGE_KEY, code);
    }
  } catch {
    // ignore
  }
};

const callRewardsAction = async <T = any>(payload: Record<string, unknown>): Promise<T> => {
  const authHeader = await getSupabaseAuthHeader();
  const res = await fetch('/api/rewards-action', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...authHeader,
    },
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error || 'Không thể thực hiện yêu cầu.');
  }
  return data as T;
};

export const attachPendingReferralIfAny = async (): Promise<void> => {
  if (typeof window === 'undefined') return;
  try {
    const code = window.localStorage.getItem(PENDING_REF_STORAGE_KEY)?.trim();
    if (!code) return;
    await callRewardsAction({ action: 'attach_referral', referralCode: code });
    window.localStorage.removeItem(PENDING_REF_STORAGE_KEY);
  } catch {
    // keep pending code to retry later if unauthenticated
  }
};

export const fetchRewardsSummary = async (): Promise<RewardsSummaryResponse> => {
  await attachPendingReferralIfAny();
  return callRewardsAction<RewardsSummaryResponse>({ action: 'get_summary' });
};

export const claimBookmarkReward = async (): Promise<{ success: boolean; rewardVcoin: number; bookmarkClaimedAt: string; newBalance?: number }> => {
  const res = await callRewardsAction<{ success: boolean; rewardVcoin: number; bookmarkClaimedAt: string; newBalance?: number }>({
    action: 'claim_bookmark',
  });
  invalidateUserProfileCache();
  window.dispatchEvent(new Event('balance_updated'));
  return res;
};

export const claimTopupMilestoneReward = async (milestoneKey: string): Promise<{ success: boolean; rewardVcoin: number; newBalance?: number }> => {
  const res = await callRewardsAction<{ success: boolean; rewardVcoin: number; newBalance?: number }>({
    action: 'claim_topup_milestone',
    milestoneKey,
  });
  invalidateUserProfileCache();
  window.dispatchEvent(new Event('balance_updated'));
  return res;
};

export const claimReferralMilestoneReward = async (milestoneKey: string): Promise<{ success: boolean; rewardVcoin: number; newBalance?: number }> => {
  const res = await callRewardsAction<{ success: boolean; rewardVcoin: number; newBalance?: number }>({
    action: 'claim_referral_milestone',
    milestoneKey,
  });
  invalidateUserProfileCache();
  window.dispatchEvent(new Event('balance_updated'));
  return res;
};

export const getAdminTopupMilestonesConfig = async (): Promise<TopupMilestonesConfig> => {
  if (!supabase) return DEFAULT_TOPUP_MILESTONES_CONFIG;
  const { data } = await supabase
    .from('system_settings')
    .select('value')
    .eq('key', 'topup_milestones_config')
    .maybeSingle();
  return normalizeTopupMilestonesConfig(data?.value);
};

export const saveAdminTopupMilestonesConfig = async (cfg: TopupMilestonesConfig): Promise<TopupMilestonesConfig> => {
  if (!supabase) throw new Error('Supabase chưa được cấu hình');
  const normalized = { ...normalizeTopupMilestonesConfig(cfg), updatedAt: new Date().toISOString() };
  const { error } = await supabase
    .from('system_settings')
    .upsert({ key: 'topup_milestones_config', value: normalized }, { onConflict: 'key' });
  if (error) throw error;
  return normalized;
};

export const getAdminReferralConfig = async (): Promise<ReferralConfig> => {
  if (!supabase) return DEFAULT_REFERRAL_CONFIG;
  const { data } = await supabase
    .from('system_settings')
    .select('value')
    .eq('key', 'referral_config')
    .maybeSingle();
  return normalizeReferralConfig(data?.value);
};

export const saveAdminReferralConfig = async (cfg: ReferralConfig): Promise<ReferralConfig> => {
  if (!supabase) throw new Error('Supabase chưa được cấu hình');
  const normalized = { ...normalizeReferralConfig(cfg), updatedAt: new Date().toISOString() };
  const { error } = await supabase
    .from('system_settings')
    .upsert({ key: 'referral_config', value: normalized }, { onConflict: 'key' });
  if (error) throw error;
  return normalized;
};
