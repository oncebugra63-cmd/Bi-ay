import type {
  CustomerOrder,
  PersistentData,
  TeaCupState,
  TeaEvaluation,
  TeaStrengthKey,
  TeaStrengthSpec,
  UpgradeId,
  UpgradesState,
} from './types';

export const STORAGE_KEY = 'bi_cay_save_v1';

export const TEA_STRENGTHS: Record<TeaStrengthKey, TeaStrengthSpec> = {
  acik: {
    key: 'acik',
    label: 'Açık',
    targetRatio: 0.22,
    minRatio: 0.1,
    maxRatio: 0.34,
    hex: '#d27c2c',
    description: 'Az demli, altın kehribar',
  },
  orta: {
    key: 'orta',
    label: 'Orta Demli',
    targetRatio: 0.42,
    minRatio: 0.31,
    maxRatio: 0.53,
    hex: '#aa3518',
    description: 'Dengeli, yumuşak içim',
  },
  demli: {
    key: 'demli',
    label: 'Tavşan Kanı',
    targetRatio: 0.58,
    minRatio: 0.48,
    maxRatio: 0.7,
    hex: '#841911',
    description: 'Parlak yakut kırmızısı',
  },
  koyu: {
    key: 'koyu',
    label: 'Koyu Demli',
    targetRatio: 0.78,
    minRatio: 0.66,
    maxRatio: 0.96,
    hex: '#460a08',
    description: 'Sert, yoğun Rize demi',
  },
};

export interface UpgradeDef {
  id: UpgradeId;
  name: string;
  description: string;
  baseCost: number;
  costStep: number;
  maxLevel: number;
}

export const UPGRADE_DEFS: UpgradeDef[] = [
  {
    id: 'semaver',
    name: 'Geniş Bakır Semaver',
    description: 'Daha hızlı su/dem dolumu ve geniş depo',
    baseCost: 75,
    costStep: 70,
    maxLevel: 3,
  },
  {
    id: 'rize',
    name: 'Rize Özel Harman',
    description: 'Çay başı +8 ₺ kazanç ve daha toleranslı dem ayarı',
    baseCost: 90,
    costStep: 85,
    maxLevel: 3,
  },
  {
    id: 'gumus',
    name: 'Gümüş Takım & Bahşiş',
    description: 'Daha hızlı karıştırma ve yüksek bahşiş oranı',
    baseCost: 85,
    costStep: 75,
    maxLevel: 3,
  },
  {
    id: 'simit',
    name: 'Sıcak Simit Tezgahı',
    description: 'Taze simit ikramlarında ekstra kazanç',
    baseCost: 110,
    costStep: 90,
    maxLevel: 3,
  },
];

export function getUpgradeCost(id: UpgradeId, currentLevel: number): number {
  const def = UPGRADE_DEFS.find((u) => u.id === id)!;
  return def.baseCost + currentLevel * def.costStep;
}

export const CUSTOMER_PROFILES: Array<{
  name: string;
  greeting: string;
}> = [
  { name: 'Ahmet Amca', greeting: 'Selamın aleyküm usta, bi çay ver.' },
  { name: 'Elif Hanım', greeting: 'Kolay gelsin, taze dem var mı?' },
  { name: 'Kerem', greeting: 'İnce bellide şöyle sıcak bir tane!' },
  { name: 'Zeynep Teyze', greeting: 'Yavrum elin dert görmesin.' },
  { name: 'Murat Usta', greeting: 'İş molası, çayın iyisi burada.' },
  { name: 'Defne', greeting: 'Günaydın, mis gibi kokuyor!' },
  { name: 'Hakan Bey', greeting: 'Bir yorgunluk çayı alayım.' },
  { name: 'Seda', greeting: 'Kıvamı tam olsun lütfen.' },
  { name: 'Osman Dayı', greeting: 'Eski usul, şöyle dumanı üstünde.' },
  { name: 'Deniz', greeting: 'Dışarıda serin hava, iyi gider.' },
  { name: 'Ayşe', greeting: 'Hemen içip çıkacağım ustacım.' },
  { name: 'Emre', greeting: 'Rize çayıysa tadından yenmez.' },
];

export const DEFAULT_PERSISTENT: PersistentData = {
  money: 0,
  day: 1,
  totalServed: 0,
  bestDayRevenue: 0,
  bestCombo: 0,
  upgrades: {
    semaver: 0,
    rize: 0,
    gumus: 0,
    simit: 0,
  },
  muted: false,
};

export function loadPersistentData(): PersistentData {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_PERSISTENT, upgrades: { ...DEFAULT_PERSISTENT.upgrades } };
    const parsed = JSON.parse(raw) as Partial<PersistentData>;
    return {
      money: typeof parsed.money === 'number' && Number.isFinite(parsed.money) ? parsed.money : 0,
      day: typeof parsed.day === 'number' && parsed.day >= 1 ? Math.floor(parsed.day) : 1,
      totalServed: typeof parsed.totalServed === 'number' ? parsed.totalServed : 0,
      bestDayRevenue: typeof parsed.bestDayRevenue === 'number' ? parsed.bestDayRevenue : 0,
      bestCombo: typeof parsed.bestCombo === 'number' ? parsed.bestCombo : 0,
      upgrades: {
        semaver: clampLevel(parsed.upgrades?.semaver),
        rize: clampLevel(parsed.upgrades?.rize),
        gumus: clampLevel(parsed.upgrades?.gumus),
        simit: clampLevel(parsed.upgrades?.simit),
      },
      muted: Boolean(parsed.muted),
    };
  } catch {
    return { ...DEFAULT_PERSISTENT, upgrades: { ...DEFAULT_PERSISTENT.upgrades } };
  }
}

export function savePersistentData(data: PersistentData): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // ignore storage quota / privacy mode errors
  }
}

function clampLevel(val: unknown): number {
  if (typeof val !== 'number' || !Number.isFinite(val)) return 0;
  return Math.max(0, Math.min(3, Math.floor(val)));
}

export function createEmptyCup(): TeaCupState {
  return {
    dem: 0,
    water: 0,
    sugar: 0,
    lemon: false,
    stirred: 0,
    hasSimit: false,
  };
}

export function getCupLiquidMetrics(cup: TeaCupState): {
  total: number;
  fill: number;
  ratio: number;
  hex: string;
  label: string;
} {
  const total = cup.dem + cup.water;
  const fill = Math.min(1, total / 100);
  const ratio = total > 0.5 ? cup.dem / total : 0;

  if (total < 4) {
    return {
      total,
      fill,
      ratio: 0,
      hex: '#c9b8a3',
      label: 'Boş Bardak',
    };
  }

  // Smooth perceptual color ramp from clear hot water -> amber -> tavşan kanı ruby -> dark mahogany
  const hex = computeTeaColorHex(ratio, cup.lemon);
  let label = 'Sıcak Su';
  if (ratio < 0.08) label = 'Sıcak Su';
  else if (ratio < 0.31) label = 'Açık';
  else if (ratio < 0.49) label = 'Orta Demli';
  else if (ratio < 0.7) label = 'Tavşan Kanı';
  else label = 'Koyu Demli';

  return { total, fill, ratio, hex, label };
}

export function computeTeaColorHex(ratio: number, hasLemon: boolean): string {
  // Stops: 0.0 (water), 0.22 (acik), 0.42 (orta), 0.58 (tavsan kani), 0.85 (koyu)
  const stops = [
    { r: 0.0, rgb: [224, 214, 198] },
    { r: 0.16, rgb: [222, 152, 54] },
    { r: 0.34, rgb: [194, 86, 26] },
    { r: 0.56, rgb: [142, 26, 16] },
    { r: 0.78, rgb: [82, 12, 10] },
    { r: 1.0, rgb: [42, 6, 5] },
  ];

  const t = Math.max(0, Math.min(1, ratio));
  let a = stops[0];
  let b = stops[stops.length - 1];
  for (let i = 0; i < stops.length - 1; i++) {
    if (t >= stops[i].r && t <= stops[i + 1].r) {
      a = stops[i];
      b = stops[i + 1];
      break;
    }
  }
  const span = Math.max(0.0001, b.r - a.r);
  const f = (t - a.r) / span;
  let r = a.rgb[0] + (b.rgb[0] - a.rgb[0]) * f;
  let g = a.rgb[1] + (b.rgb[1] - a.rgb[1]) * f;
  let bl = a.rgb[2] + (b.rgb[2] - a.rgb[2]) * f;

  // Lemon brightens Turkish tea slightly toward warm amber
  if (hasLemon && t > 0.1) {
    r = r * 0.88 + 230 * 0.12;
    g = g * 0.82 + 168 * 0.18;
    bl = bl * 0.88 + 56 * 0.12;
  }

  return `#${toHex(r)}${toHex(g)}${toHex(bl)}`;
}

function toHex(v: number): string {
  return Math.max(0, Math.min(255, Math.round(v)))
    .toString(16)
    .padStart(2, '0');
}

export function evaluateTea(
  cup: TeaCupState,
  order: CustomerOrder,
  upgrades: UpgradesState,
): TeaEvaluation {
  const { total, fill, ratio, label } = getCupLiquidMetrics(cup);
  const spec = TEA_STRENGTHS[order.strength];
  const notes: string[] = [];

  if (total < 30) {
    return {
      accuracy: 10,
      verdict: 'Bardak Yarım',
      note: 'Daha fazla dem ve sıcak su ekle.',
      isPerfect: false,
      isBad: true,
      strengthLabel: label,
      ratio,
      fill,
    };
  }

  let score = 100;

  // Fill accuracy (sweet spot 72% .. 98%)
  if (fill < 0.72) {
    const miss = (0.72 - fill) * 90;
    score -= miss;
    notes.push('Biraz az dolmuş');
  }

  // Strength ratio accuracy (Rize upgrade grants forgiving window)
  const toleranceBonus = upgrades.rize * 0.025;
  const dist = Math.abs(ratio - spec.targetRatio);
  const perfectWindow = 0.095 + toleranceBonus;
  if (dist > perfectWindow) {
    const penalty = (dist - perfectWindow) * 145;
    score -= penalty;
    if (ratio < spec.targetRatio) notes.push('Biraz açık olmuş');
    else notes.push('Biraz koyu olmuş');
  }

  // Sugar accuracy
  if (cup.sugar !== order.sugar) {
    const sDiff = Math.abs(cup.sugar - order.sugar);
    score -= sDiff * 18;
    notes.push(
      cup.sugar < order.sugar ? 'Şekeri eksik kalmış' : 'Şekeri fazla kaçmış',
    );
  } else if (order.sugar > 0 && cup.stirred < 45) {
    score -= 14;
    notes.push('Kaşıkla karıştırılmamış');
  }

  // Lemon accuracy
  if (order.lemon && !cup.lemon) {
    score -= 16;
    notes.push('Limon unutulmuş');
  } else if (!order.lemon && cup.lemon) {
    score -= 10;
    notes.push('Limon istenmemişti');
  }

  // Simit accuracy
  if (order.simit && !cup.hasSimit) {
    score -= 18;
    notes.push('Simit eksik');
  } else if (!order.simit && cup.hasSimit) {
    score += 4; // nice surprise!
  }

  const accuracy = Math.max(0, Math.min(100, Math.round(score)));

  if (accuracy >= 92) {
    return {
      accuracy,
      verdict: 'Tam Kıvamında!',
      note: order.strength === 'demli' ? 'Efsane tavşan kanı!' : 'Ellerine sağlık usta.',
      isPerfect: true,
      isBad: false,
      strengthLabel: label,
      ratio,
      fill,
    };
  }
  if (accuracy >= 72) {
    return {
      accuracy,
      verdict: 'Güzel Oldu',
      note: notes[0] ?? 'Müşteri memnun kaldı.',
      isPerfect: false,
      isBad: false,
      strengthLabel: label,
      ratio,
      fill,
    };
  }
  if (accuracy >= 45) {
    return {
      accuracy,
      verdict: 'İdare Eder',
      note: notes.slice(0, 2).join(', '),
      isPerfect: false,
      isBad: false,
      strengthLabel: label,
      ratio,
      fill,
    };
  }
  return {
    accuracy,
    verdict: 'Olmadı Usta',
    note: notes.slice(0, 2).join(', ') || 'Siparişe pek uymadı.',
    isPerfect: false,
    isBad: true,
    strengthLabel: label,
    ratio,
    fill,
  };
}

export function getDayTarget(day: number): number {
  return Math.min(14, 5 + Math.floor((day - 1) * 1.5));
}

export function generateCustomerOrder(
  id: number,
  day: number,
  upgrades: UpgradesState,
  usedNames: Set<string>,
): CustomerOrder {
  const candidates = CUSTOMER_PROFILES.filter((p) => !usedNames.has(p.name));
  const pool = candidates.length > 0 ? candidates : CUSTOMER_PROFILES;
  const profile = pool[Math.floor(Math.random() * pool.length)];

  const strengthRoll = Math.random();
  let strength: TeaStrengthKey = 'demli';
  if (day === 1) {
    strength = strengthRoll < 0.45 ? 'demli' : strengthRoll < 0.78 ? 'orta' : 'acik';
  } else {
    if (strengthRoll < 0.22) strength = 'acik';
    else if (strengthRoll < 0.48) strength = 'orta';
    else if (strengthRoll < 0.82) strength = 'demli';
    else strength = 'koyu';
  }

  const sugar = Math.random() < 0.35 ? 0 : Math.random() < 0.65 ? 1 : Math.random() < 0.88 ? 2 : 3;
  const lemon = day >= 1 && Math.random() < (day === 1 ? 0.22 : 0.35);
  const simitChance = upgrades.simit > 0 ? 0.42 + upgrades.simit * 0.08 : day >= 2 ? 0.25 : 0.14;
  const simit = Math.random() < simitChance;

  const basePatience = Math.max(32, 58 - (day - 1) * 2.5);
  const basePrice = 20 + upgrades.rize * 8 + (simit ? 16 + upgrades.simit * 6 : 0) + (lemon ? 4 : 0);

  return {
    id,
    name: profile.name,
    greeting: profile.greeting,
    strength,
    sugar,
    lemon,
    simit,
    patience: basePatience,
    maxPatience: basePatience,
    basePrice,
    appearanceIndex: Math.floor(Math.random() * 6),
    seatIndex: -1,
  };
}
