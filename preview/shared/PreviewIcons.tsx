import React from 'react';
import {
  Activity,
  ArrowRight,
  Award,
  BookOpen,
  CalendarCheck,
  Check,
  ChevronDown,
  ChevronRight,
  Clock,
  Coins,
  Compass,
  Cpu,
  CreditCard,
  Eye,
  EyeOff,
  Film,
  Flame,
  Gift,
  HeartHandshake,
  Home,
  Image,
  Info,
  Layers,
  LayoutGrid,
  Lock,
  LogIn,
  LogOut,
  Mail,
  Menu,
  Moon,
  Palette,
  Play,
  Plus,
  RefreshCw,
  Settings,
  Shield,
  Sparkles,
  Sun,
  Terminal,
  User,
  UserPlus,
  Video,
  Wand2,
  X,
  Zap,
} from 'lucide-react';
import { PreviewId } from './themes';

export const PV_ICON_MAP = {
  home: Home,
  image: Image,
  video: Video,
  film: Film,
  wand: Wand2,
  book: BookOpen,
  coins: Coins,
  card: CreditCard,
  shield: Shield,
  settings: Settings,
  guide: Compass,
  support: HeartHandshake,
  about: Info,
  user: User,
  login: LogIn,
  logout: LogOut,
  register: UserPlus,
  mail: Mail,
  lock: Lock,
  eye: Eye,
  eyeOff: EyeOff,
  sparkles: Sparkles,
  zap: Zap,
  flame: Flame,
  play: Play,
  plus: Plus,
  check: Check,
  arrowRight: ArrowRight,
  chevronRight: ChevronRight,
  chevronDown: ChevronDown,
  clock: Clock,
  cpu: Cpu,
  activity: Activity,
  layers: Layers,
  grid: LayoutGrid,
  menu: Menu,
  close: X,
  sun: Sun,
  moon: Moon,
  calendar: CalendarCheck,
  gift: Gift,
  award: Award,
  palette: Palette,
  terminal: Terminal,
  refresh: RefreshCw,
};

export type PvIconName = keyof typeof PV_ICON_MAP;

interface PvIconProps {
  name: PvIconName;
  previewId: PreviewId;
  size?: number;
  className?: string;
}

const STROKE_BY_PREVIEW: Record<PreviewId, number> = {
  preview1: 2.1,
  preview2: 1.6,
  preview3: 2.2,
  preview4: 1.5,
  preview5: 1.35,
  preview6: 1.75,
  preview7: 1.9,
  preview8: 1.65,
  preview9: 2.3,
  preview10: 1.6,
};

export const PvIcon: React.FC<PvIconProps> = ({
  name,
  previewId,
  size = 18,
  className = '',
}) => {
  const IconComp = PV_ICON_MAP[name];
  return (
    <IconComp
      size={size}
      strokeWidth={STROKE_BY_PREVIEW[previewId]}
      className={`pv-icon pv-icon--${previewId} ${className}`}
      aria-hidden="true"
    />
  );
};
