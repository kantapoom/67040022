export type GamePhase =
  | 'TITLE_MENU'
  | 'PLAYING'
  | 'PAUSED'
  | 'WAVE_UPGRADE'
  | 'GAME_OVER';

export type CharacterId = 'flora' | 'momo' | 'yuki' | 'aoi';

export type GameMode = 'solo' | 'squad';

export type WeaponKind = 'shotgun' | 'smg' | 'railgun' | 'plasma';

export interface CharacterDef {
  id: CharacterId;
  name: string;
  role: string;
  weaponName: string;
  weaponDesc: string;
  weaponKind: WeaponKind;
  accent: string;
  accentSoft: string;
  quadrant: 0 | 1 | 2 | 3; // 0: TL, 1: TR, 2: BL, 3: BR
  maxHp: number;
  speed: number;
  damage: number;
  fireRate: number; // shots per second
  magSize: number;
  reloadTime: number; // seconds
  bulletSpeed: number;
  pellets: number;
  spread: number; // radians
  knockback: number;
  pierce: number;
  blastRadius: number;
  slowDuration: number;
  bulletColor: string;
  gunColor: string;
}

export interface UpgradeOption {
  id: string;
  title: string;
  desc: string;
  statLabel: string;
  icon: 'damage' | 'firerate' | 'hp' | 'speed' | 'multishot' | 'reload' | 'lifesteal' | 'ally';
  apply: (state: UpgradeModifiers) => void;
}

export interface UpgradeModifiers {
  damageMult: number;
  fireRateMult: number;
  maxHpBonus: number;
  speedMult: number;
  extraPellets: number;
  reloadMult: number;
  magBonus: number;
  lifestealChance: number;
  dashCooldownMult: number;
  magnetRange: number;
  addAlly: boolean;
  healFull: boolean;
}

export interface HudSnapshot {
  phase: GamePhase;
  mode: GameMode;
  activeCharId: CharacterId;
  squadIds: CharacterId[];
  hp: number;
  maxHp: number;
  shield: number;
  ammo: number;
  magSize: number;
  reloading: boolean;
  reloadProgress: number;
  dashReady: boolean;
  dashProgress: number;
  rapidFireTimer: number;
  score: number;
  highScore: number;
  wave: number;
  highestWave: number;
  zombiesRemaining: number;
  zombiesTotalInWave: number;
  kills: number;
  combo: number;
  comboTimer: number;
  bossName: string | null;
  bossHp: number;
  bossMaxHp: number;
  upgradeOptions: UpgradeOption[];
  muted: boolean;
  autoFire: boolean;
  waveBannerText: string | null;
  newRecord: boolean;
  survivedSeconds: number;
  damageFlash: number;
}

export interface SaveData {
  highScore: number;
  highestWave: number;
  totalKills: number;
  selectedChar: CharacterId;
  mode: GameMode;
  muted: boolean;
  autoFire: boolean;
}

export const SAVE_STORAGE_KEY = 'pixel_zombie_4girls_save_v1';

export function loadSaveData(): SaveData {
  try {
    const raw = localStorage.getItem(SAVE_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<SaveData>;
      return {
        highScore: typeof parsed.highScore === 'number' ? parsed.highScore : 0,
        highestWave: typeof parsed.highestWave === 'number' ? parsed.highestWave : 1,
        totalKills: typeof parsed.totalKills === 'number' ? parsed.totalKills : 0,
        selectedChar:
          parsed.selectedChar === 'flora' ||
          parsed.selectedChar === 'momo' ||
          parsed.selectedChar === 'yuki' ||
          parsed.selectedChar === 'aoi'
            ? parsed.selectedChar
            : 'flora',
        mode: parsed.mode === 'solo' || parsed.mode === 'squad' ? parsed.mode : 'squad',
        muted: typeof parsed.muted === 'boolean' ? parsed.muted : false,
        autoFire: typeof parsed.autoFire === 'boolean' ? parsed.autoFire : false,
      };
    }
  } catch {
    // ignore storage errors
  }
  return {
    highScore: 0,
    highestWave: 1,
    totalKills: 0,
    selectedChar: 'flora',
    mode: 'squad',
    muted: false,
    autoFire: false,
  };
}

export function persistSaveData(data: SaveData): void {
  try {
    localStorage.setItem(SAVE_STORAGE_KEY, JSON.stringify(data));
  } catch {
    // ignore storage errors
  }
}
