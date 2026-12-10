export interface TopupMilestoneItem {
  key: string;
  label: string;
  thresholdVnd: number;
  rewardVcoin: number;
  periodDays: number; // 0 = all-time cumulative, > 0 = rolling window in days
}

export interface TopupMilestonesConfig {
  enabled: boolean;
  milestones: TopupMilestoneItem[];
  updatedAt?: string;
}

export interface ReferralMilestoneItem {
  key: string;
  label: string;
  requiredInvites: number;
  requiredPaidInvites: number;
  rewardVcoin: number;
}

export interface ReferralConfig {
  enabled: boolean;
  commissionPercent: number;
  monthlyTargetCount: number;
  monthlyBonusVcoin: number;
  bookmarkRewardVcoin: number;
  milestones: ReferralMilestoneItem[];
  updatedAt?: string;
}

export const DEFAULT_TOPUP_MILESTONES_CONFIG: TopupMilestonesConfig = {
  enabled: true,
  milestones: [
    { key: '200k', label: 'Mốc nạp 200K', thresholdVnd: 200_000, rewardVcoin: 30, periodDays: 0 },
    { key: '500k', label: 'Mốc nạp 500K', thresholdVnd: 500_000, rewardVcoin: 80, periodDays: 0 },
    { key: '1m', label: 'Mốc nạp 1 triệu', thresholdVnd: 1_000_000, rewardVcoin: 200, periodDays: 0 },
    { key: '5m', label: 'Mốc nạp 5 triệu', thresholdVnd: 5_000_000, rewardVcoin: 1200, periodDays: 0 },
    { key: '10m', label: 'Mốc nạp 10 triệu', thresholdVnd: 10_000_000, rewardVcoin: 3000, periodDays: 0 },
    { key: '50m', label: 'Mốc nạp 50 triệu', thresholdVnd: 50_000_000, rewardVcoin: 20000, periodDays: 0 },
  ],
};

export const DEFAULT_REFERRAL_CONFIG: ReferralConfig = {
  enabled: true,
  commissionPercent: 10,
  monthlyTargetCount: 10,
  monthlyBonusVcoin: 100,
  bookmarkRewardVcoin: 10,
  milestones: [
    { key: 'ref_3', label: 'Mời 3 bạn', requiredInvites: 3, requiredPaidInvites: 1, rewardVcoin: 30 },
    { key: 'ref_10', label: 'Mời 10 bạn', requiredInvites: 10, requiredPaidInvites: 3, rewardVcoin: 120 },
    { key: 'ref_25', label: 'Mời 25 bạn', requiredInvites: 25, requiredPaidInvites: 8, rewardVcoin: 350 },
  ],
};

export const normalizeTopupMilestonesConfig = (raw: any): TopupMilestonesConfig => {
  const rawList = Array.isArray(raw?.milestones) && raw.milestones.length > 0
    ? raw.milestones
    : DEFAULT_TOPUP_MILESTONES_CONFIG.milestones;

  return {
    enabled: raw?.enabled !== false,
    milestones: rawList
      .map((m: any, idx: number) => ({
        key: String(m?.key || `m_${idx + 1}`).trim() || `m_${idx + 1}`,
        label: String(m?.label || `Mốc ${idx + 1}`).trim(),
        thresholdVnd: Math.max(1000, Math.floor(Number(m?.thresholdVnd || 100000))),
        rewardVcoin: Math.max(1, Math.floor(Number(m?.rewardVcoin || 10))),
        periodDays: Math.max(0, Math.floor(Number(m?.periodDays || 0))),
      }))
      .sort((a: TopupMilestoneItem, b: TopupMilestoneItem) => a.thresholdVnd - b.thresholdVnd),
    updatedAt: typeof raw?.updatedAt === 'string' ? raw.updatedAt : undefined,
  };
};

export const normalizeReferralConfig = (raw: any): ReferralConfig => {
  const rawList = Array.isArray(raw?.milestones) && raw.milestones.length > 0
    ? raw.milestones
    : DEFAULT_REFERRAL_CONFIG.milestones;

  return {
    enabled: raw?.enabled !== false,
    commissionPercent: Math.max(0, Math.min(50, Math.floor(Number(raw?.commissionPercent ?? 10)))),
    monthlyTargetCount: Math.max(1, Math.floor(Number(raw?.monthlyTargetCount ?? 10))),
    monthlyBonusVcoin: Math.max(0, Math.floor(Number(raw?.monthlyBonusVcoin ?? 100))),
    bookmarkRewardVcoin: Math.max(1, Math.floor(Number(raw?.bookmarkRewardVcoin ?? 10))),
    milestones: rawList
      .map((m: any, idx: number) => ({
        key: String(m?.key || `ref_${idx + 1}`).trim() || `ref_${idx + 1}`,
        label: String(m?.label || `Mời ${idx + 1} bạn`).trim(),
        requiredInvites: Math.max(1, Math.floor(Number(m?.requiredInvites || 1))),
        requiredPaidInvites: Math.max(0, Math.floor(Number(m?.requiredPaidInvites || 0))),
        rewardVcoin: Math.max(1, Math.floor(Number(m?.rewardVcoin || 10))),
      }))
      .sort((a: ReferralMilestoneItem, b: ReferralMilestoneItem) => a.requiredInvites - b.requiredInvites),
    updatedAt: typeof raw?.updatedAt === 'string' ? raw.updatedAt : undefined,
  };
};
