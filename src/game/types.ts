export type GamePhase = 'title' | 'playing' | 'dayEnd' | 'paused';

export type CameraPreset = 'counter' | 'closeup' | 'shop';

export type TeaStrengthKey = 'acik' | 'orta' | 'demli' | 'koyu';

export type UpgradeId = 'semaver' | 'rize' | 'gumus' | 'simit';

export interface TeaStrengthSpec {
  key: TeaStrengthKey;
  label: string;
  targetRatio: number; // dem / (dem + su)
  minRatio: number;
  maxRatio: number;
  hex: string;
  description: string;
}

export interface TeaCupState {
  dem: number; // 0..100 units
  water: number; // 0..100 units
  sugar: number; // 0..4 cubes
  lemon: boolean;
  stirred: number; // 0..100 %
  hasSimit: boolean;
}

export interface CustomerOrder {
  id: number;
  name: string;
  greeting: string;
  strength: TeaStrengthKey;
  sugar: number; // 0..3
  lemon: boolean;
  simit: boolean;
  patience: number; // remaining seconds
  maxPatience: number;
  basePrice: number;
  appearanceIndex: number;
  seatIndex: number; // -1 walking, 0 front counter, 1..2 queue
}

export interface DaySummary {
  day: number;
  served: number;
  missed: number;
  perfectCount: number;
  revenue: number;
  tips: number;
  bestCombo: number;
}

export interface ServeFeedback {
  id: number;
  customerName: string;
  verdict: string;
  earned: number;
  tip: number;
  accuracy: number; // 0..100
  isPerfect: boolean;
  isBad: boolean;
  note: string;
}

export interface UpgradesState {
  semaver: number; // 0..3
  rize: number; // 0..3
  gumus: number; // 0..3
  simit: number; // 0..3
}

export interface PersistentData {
  money: number;
  day: number;
  totalServed: number;
  bestDayRevenue: number;
  bestCombo: number;
  upgrades: UpgradesState;
  muted: boolean;
}

export interface HudSnapshot {
  phase: GamePhase;
  day: number;
  timeProgress: number; // 0..1 (morning -> dusk)
  dayServed: number;
  dayTarget: number;
  dayRevenue: number;
  dayTips: number;
  dayMissed: number;
  money: number;
  combo: number;
  demStock: number; // 0..100
  waterStock: number; // 0..100
  steeping: number; // 0..1 (0 = ready, >0 = brewing fresh tea)
  cup: TeaCupState;
  activeOrder: CustomerOrder | null;
  queueCount: number;
  pouring: 'none' | 'dem' | 'water' | 'stir';
  feedback: ServeFeedback | null;
  summary: DaySummary | null;
  upgrades: UpgradesState;
  cameraPreset: CameraPreset;
  muted: boolean;
  hoveredPart: string | null;
  bestDayRevenue: number;
  totalServed: number;
  toast: string | null;
}

export interface TeaEvaluation {
  accuracy: number;
  verdict: string;
  note: string;
  isPerfect: boolean;
  isBad: boolean;
  strengthLabel: string;
  ratio: number;
  fill: number;
}
