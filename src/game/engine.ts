import { CHARACTER_MAP, CHARACTERS } from './characters';
import { soundEngine } from './sound';
import { GameSpriteLibrary, loadGameSprites } from './sprites';
import {
  CharacterDef,
  CharacterId,
  GameMode,
  GamePhase,
  HudSnapshot,
  loadSaveData,
  persistSaveData,
  SaveData,
  UpgradeModifiers,
  UpgradeOption,
} from './types';

type ZombieKind = 'walker' | 'runner' | 'brute' | 'spitter' | 'boss';

interface Obstacle {
  x: number;
  y: number;
  w: number;
  h: number;
  kind: 'crate' | 'planter' | 'fountain';
}

interface Lamp {
  x: number;
  y: number;
}

interface ActorUnit {
  id: CharacterId;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  aimAngle: number;
  walkPhase: number;
  fireCooldown: number;
  recoil: number;
  flashTimer: number;
  muzzleTimer: number;
}

interface Zombie {
  id: number;
  kind: ZombieKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  hp: number;
  maxHp: number;
  speed: number;
  damage: number;
  scoreValue: number;
  facingLeft: boolean;
  walkPhase: number;
  flashTimer: number;
  slowTimer: number;
  attackCooldown: number;
  rangedCooldown: number;
  bossName?: string;
}

interface Bullet {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  damage: number;
  color: string;
  life: number;
  maxLife: number;
  fromEnemy: boolean;
  knockback: number;
  pierce: number;
  hitIds: Set<number>;
  blastRadius: number;
  slowDuration: number;
  isAlly: boolean;
}

interface Pickup {
  x: number;
  y: number;
  vx: number;
  vy: number;
  kind: 'coin' | 'heal' | 'rapid' | 'shield';
  life: number;
  bobPhase: number;
}

interface Particle {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  size: number;
  color: string;
  life: number;
  maxLife: number;
  gravity: number;
  isShell?: boolean;
  rotation?: number;
  vRot?: number;
}

interface Afterimage {
  charId: CharacterId;
  x: number;
  y: number;
  facingLeft: boolean;
  life: number;
  maxLife: number;
}

interface FloatingText {
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  size: number;
  life: number;
  maxLife: number;
}

interface Decal {
  x: number;
  y: number;
  r: number;
  color: string;
  alpha: number;
}

interface Firefly {
  x: number;
  y: number;
  vx: number;
  vy: number;
  phase: number;
}

const WORLD_W = 1440;
const WORLD_H = 960;
const WALL_PAD = 56;
const TILE = 48;

const GATE_POINTS = [
  { x: WORLD_W / 2, y: 24 },
  { x: WORLD_W / 2, y: WORLD_H - 24 },
  { x: 24, y: WORLD_H / 2 },
  { x: WORLD_W - 24, y: WORLD_H / 2 },
];

const UPGRADE_POOL: UpgradeOption[] = [
  {
    id: 'dmg_up',
    title: 'กระสุนพลังสูง',
    desc: 'เพิ่มดาเมจกระสุนของทุกคนในทีม',
    statLabel: 'ดาเมจ +25%',
    icon: 'damage',
    apply: (m) => {
      m.damageMult *= 1.25;
    },
  },
  {
    id: 'fire_rate',
    title: 'กลไกลั่นไกไว',
    desc: 'เพิ่มอัตรายิงและความต่อเนื่องในการสาดกระสุน',
    statLabel: 'ยิงเร็ว +22%',
    icon: 'firerate',
    apply: (m) => {
      m.fireRateMult *= 1.22;
    },
  },
  {
    id: 'hp_vitality',
    title: 'กล่องปฐมพยาบาลใหญ่',
    desc: 'ฟื้นฟูเลือดเต็มและเพิ่มพลังชีวิตสูงสุด',
    statLabel: 'HP สูงสุด +30 & ฮีลเต็ม',
    icon: 'hp',
    apply: (m) => {
      m.maxHpBonus += 30;
      m.healFull = true;
    },
  },
  {
    id: 'swift_boots',
    title: 'รองเท้าวิ่งคล่องตัว',
    desc: 'เคลื่อนที่เร็วขึ้นและแดชได้บ่อยขึ้น',
    statLabel: 'วิ่ง +14% · แดชไวขึ้น 22%',
    icon: 'speed',
    apply: (m) => {
      m.speedMult *= 1.14;
      m.dashCooldownMult *= 0.78;
    },
  },
  {
    id: 'multishot',
    title: 'ลำกล้องกระจาย',
    desc: 'เพิ่มจำนวนกระสุนที่ยิงออกต่อหนึ่งนัด',
    statLabel: 'กระสุน +1 นัด',
    icon: 'multishot',
    apply: (m) => {
      m.extraPellets += 1;
    },
  },
  {
    id: 'fast_reload',
    title: 'ซองกระสุนใหญ่',
    desc: 'บรรจุกระสุนได้มากขึ้นและรีโหลดไวขึ้น',
    statLabel: 'แม็ก +30% · รีโหลดไว 25%',
    icon: 'reload',
    apply: (m) => {
      m.reloadMult *= 0.75;
      m.magBonus += 0.3;
    },
  },
  {
    id: 'vampiric',
    title: 'เครื่องรางดูดพลัง',
    desc: 'มีโอกาสฟื้น HP เมื่อกำจัดซอมบี้ พร้อมดูดของไกลขึ้น',
    statLabel: 'ดูดเลือด +18% · แม่เหล็กกว้างขึ้น',
    icon: 'lifesteal',
    apply: (m) => {
      m.lifestealChance = Math.min(0.65, m.lifestealChance + 0.18);
      m.magnetRange += 75;
    },
  },
];

const ALLY_UPGRADE: UpgradeOption = {
  id: 'recruit_ally',
  title: 'เรียกเพื่อนสาวร่วมทีม',
  desc: 'เชิญตัวละครที่ยังไม่ได้ลงสนามมาช่วยยิงสนับสนุน',
  statLabel: 'เพิ่มเพื่อนร่วมทีม +1',
  icon: 'ally',
  apply: (m) => {
    m.addAlly = true;
  },
};

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function distSq(ax: number, ay: number, bx: number, by: number): number {
  const dx = ax - bx;
  const dy = ay - by;
  return dx * dx + dy * dy;
}

function hash2d(x: number, y: number): number {
  let n = Math.imul(x, 374761393) + Math.imul(y, 668265263);
  n = (n ^ (n >> 13)) * 1274126177;
  return ((n ^ (n >> 16)) >>> 0) / 4294967295;
}

export class ZombieGameEngine {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private onHudUpdate: (snapshot: HudSnapshot) => void;
  private onSpritesReady: (portraits: Record<CharacterId, string>) => void;

  private sprites: GameSpriteLibrary | null = null;
  private mapCanvas: HTMLCanvasElement;
  private rafId: number | null = null;
  private lastTime = 0;
  private hudEmitTimer = 0;
  private totalTime = 0;

  private save: SaveData;
  private phase: GamePhase = 'TITLE_MENU';
  private mode: GameMode = 'squad';

  private viewW = 1280;
  private viewH = 720;
  private dpr = 1;
  private camX = WORLD_W / 2;
  private camY = WORLD_H / 2;
  private shakeMag = 0;
  private hitstopTimer = 0;

  // World layout
  private obstacles: Obstacle[] = [];
  private lamps: Lamp[] = [];
  private decals: Decal[] = [];
  private fireflies: Firefly[] = [];

  // Input state
  private keys = new Set<string>();
  private mouseScreenX = 0;
  private mouseScreenY = 0;
  private mouseDown = false;
  private pointerActive = false;
  private touchMoveX = 0;
  private touchMoveY = 0;
  private touchAimX = 0;
  private touchAimY = 0;
  private touchShooting = false;
  private autoFire = false;

  // Entities
  private activeCharId: CharacterId = 'flora';
  private squadIds: CharacterId[] = ['flora', 'momo', 'yuki', 'aoi'];
  private units: ActorUnit[] = [];
  private zombies: Zombie[] = [];
  private bullets: Bullet[] = [];
  private pickups: Pickup[] = [];
  private particles: Particle[] = [];
  private afterimages: Afterimage[] = [];
  private floatingTexts: FloatingText[] = [];
  private nextZombieId = 1;

  // Player stats
  private hp = 130;
  private maxHp = 130;
  private shield = 0;
  private ammo = 8;
  private magSize = 8;
  private reloading = false;
  private reloadTimer = 0;
  private reloadDuration = 1.15;
  private invulnTimer = 0;
  private dashTimer = 0;
  private dashCooldown = 0;
  private dashMaxCooldown = 1.35;
  private dashDirX = 0;
  private dashDirY = 0;
  private rapidFireTimer = 0;
  private damageFlash = 0;

  // Progression & Wave
  private score = 0;
  private wave = 1;
  private kills = 0;
  private combo = 0;
  private comboTimer = 0;
  private survivedSeconds = 0;
  private newRecord = false;
  private zombiesToSpawn: ZombieKind[] = [];
  private zombiesTotalInWave = 0;
  private spawnTimer = 0;
  private waveClearDelay = 0;
  private waveBannerText: string | null = null;
  private waveBannerTimer = 0;
  private upgradeOptions: UpgradeOption[] = [];
  private mods: UpgradeModifiers = this.createDefaultMods();

  constructor(
    canvas: HTMLCanvasElement,
    onHudUpdate: (snapshot: HudSnapshot) => void,
    onSpritesReady: (portraits: Record<CharacterId, string>) => void
  ) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d')!;
    this.onHudUpdate = onHudUpdate;
    this.onSpritesReady = onSpritesReady;

    this.save = loadSaveData();
    this.activeCharId = this.save.selectedChar;
    this.mode = this.save.mode;
    this.autoFire = this.save.autoFire;
    soundEngine.setMuted(this.save.muted);

    this.buildWorldLayout();
    this.mapCanvas = this.renderStaticArena();
    this.initFireflies();
    this.setupTitleScene();

    this.bindEvents();
    this.handleResize();

    loadGameSprites().then((lib) => {
      this.sprites = lib;
      const portraits = {} as Record<CharacterId, string>;
      for (const ch of CHARACTERS) {
        portraits[ch.id] = lib.characters[ch.id].dataUrl;
      }
      this.onSpritesReady(portraits);
      this.emitHud();
    });

    this.lastTime = performance.now();
    this.loop(this.lastTime);
    this.emitHud();
  }

  private createDefaultMods(): UpgradeModifiers {
    return {
      damageMult: 1,
      fireRateMult: 1,
      maxHpBonus: 0,
      speedMult: 1,
      extraPellets: 0,
      reloadMult: 1,
      magBonus: 0,
      lifestealChance: 0,
      dashCooldownMult: 1,
      magnetRange: 96,
      addAlly: false,
      healFull: false,
    };
  }

  private buildWorldLayout() {
    this.obstacles = [
      // Central stone fountain
      { x: WORLD_W / 2 - 44, y: WORLD_H / 2 - 44, w: 88, h: 88, kind: 'fountain' },
      // 4 symmetrical crate / planter cover clusters with wide lanes
      { x: 320, y: 240, w: 54, h: 54, kind: 'crate' },
      { x: 374, y: 248, w: 46, h: 46, kind: 'planter' },

      { x: WORLD_W - 374, y: 240, w: 54, h: 54, kind: 'crate' },
      { x: WORLD_W - 420, y: 248, w: 46, h: 46, kind: 'planter' },

      { x: 320, y: WORLD_H - 294, w: 54, h: 54, kind: 'crate' },
      { x: 374, y: WORLD_H - 294, w: 46, h: 46, kind: 'planter' },

      { x: WORLD_W - 374, y: WORLD_H - 294, w: 54, h: 54, kind: 'crate' },
      { x: WORLD_W - 420, y: WORLD_H - 294, w: 46, h: 46, kind: 'planter' },
    ];

    this.lamps = [
      { x: 480, y: 360 },
      { x: WORLD_W - 480, y: 360 },
      { x: 480, y: WORLD_H - 360 },
      { x: WORLD_W - 480, y: WORLD_H - 360 },
      { x: WORLD_W / 2 - 140, y: 145 },
      { x: WORLD_W / 2 + 140, y: WORLD_H - 145 },
    ];
  }

  private renderStaticArena(): HTMLCanvasElement {
    const c = document.createElement('canvas');
    c.width = WORLD_W;
    c.height = WORLD_H;
    const ctx = c.getContext('2d')!;
    ctx.imageSmoothingEnabled = false;

    // 1. Base mossy dusk cobblestone tiles
    const cols = Math.ceil(WORLD_W / TILE);
    const rows = Math.ceil(WORLD_H / TILE);
    for (let gy = 0; gy < rows; gy++) {
      for (let gx = 0; gx < cols; gx++) {
        const px = gx * TILE;
        const py = gy * TILE;
        const h = hash2d(gx, gy);

        const isBorderGrass =
          px < WALL_PAD + TILE ||
          py < WALL_PAD + TILE ||
          px >= WORLD_W - WALL_PAD - TILE * 2 ||
          py >= WORLD_H - WALL_PAD - TILE * 2;

        // Cross walkways leading to the 4 gates
        const onCrossPath =
          Math.abs(px + TILE / 2 - WORLD_W / 2) < 96 ||
          Math.abs(py + TILE / 2 - WORLD_H / 2) < 96;

        // Central plaza circle
        const dx = px + TILE / 2 - WORLD_W / 2;
        const dy = py + TILE / 2 - WORLD_H / 2;
        const onPlaza = dx * dx + dy * dy < 230 * 230;

        if (isBorderGrass && !onCrossPath) {
          ctx.fillStyle = h > 0.5 ? '#26362c' : '#2a3c31';
          ctx.fillRect(px, py, TILE, TILE);
          // subtle pixel grass tufts
          if (h > 0.62) {
            ctx.fillStyle = '#364d3b';
            ctx.fillRect(px + 8, py + 12, 6, 4);
            ctx.fillRect(px + 11, py + 8, 3, 4);
            ctx.fillRect(px + 28, py + 30, 6, 4);
          } else if (h < 0.14) {
            ctx.fillStyle = '#c8a962';
            ctx.fillRect(px + 22, py + 18, 4, 4);
            ctx.fillStyle = '#e8d7a6';
            ctx.fillRect(px + 23, py + 17, 2, 2);
          }
        } else if (onPlaza) {
          const checker = (gx + gy) % 2 === 0;
          ctx.fillStyle = checker ? '#46524b' : '#3f4b44';
          ctx.fillRect(px, py, TILE, TILE);
          // inner mortar bevel
          ctx.fillStyle = '#303b35';
          ctx.fillRect(px, py + TILE - 2, TILE, 2);
          ctx.fillRect(px + TILE - 2, py, 2, TILE);
          ctx.fillStyle = 'rgba(255,248,225,0.04)';
          ctx.fillRect(px + 2, py + 2, TILE - 4, 3);
        } else if (onCrossPath) {
          ctx.fillStyle = h > 0.5 ? '#3d4942' : '#39453e';
          ctx.fillRect(px, py, TILE, TILE);
          // stepping stones
          ctx.fillStyle = '#47544c';
          ctx.fillRect(px + 4, py + 4, 18, 18);
          ctx.fillRect(px + 26, py + 6, 18, 16);
          ctx.fillRect(px + 6, py + 26, 16, 18);
          ctx.fillRect(px + 26, py + 26, 18, 18);
        } else {
          ctx.fillStyle = h > 0.5 ? '#313d36' : '#2e3932';
          ctx.fillRect(px, py, TILE, TILE);
          // subtle stone slabs
          ctx.fillStyle = '#36443b';
          ctx.fillRect(px + 3, py + 3, TILE - 6, TILE - 6);
          ctx.fillStyle = '#28322c';
          ctx.fillRect(px, py + TILE - 3, TILE, 3);
          ctx.fillRect(px + TILE - 3, py, 3, TILE);
          if (h > 0.78) {
            // small moss corner
            ctx.fillStyle = '#3e5741';
            ctx.fillRect(px + 2, py + 2, 10, 6);
            ctx.fillRect(px + 2, py + 8, 6, 4);
          }
        }
      }
    }

    // Central plaza ornate ring
    ctx.strokeStyle = 'rgba(244, 239, 230, 0.14)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(WORLD_W / 2, WORLD_H / 2, 180, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(WORLD_W / 2, WORLD_H / 2, 224, 0, Math.PI * 2);
    ctx.stroke();

    // 2. Perimeter low stone wall + dark iron fence with 4 open gates
    const gateHalf = 84;
    const drawWallRect = (x: number, y: number, w: number, h: number) => {
      // shadow
      ctx.fillStyle = 'rgba(10, 14, 12, 0.45)';
      ctx.fillRect(x, y + h, w, 12);
      // body
      ctx.fillStyle = '#2b3230';
      ctx.fillRect(x, y, w, h);
      // top stone cap
      ctx.fillStyle = '#4f5a55';
      ctx.fillRect(x, y, w, Math.min(18, h));
      ctx.fillStyle = '#65726b';
      ctx.fillRect(x, y, w, 4);
      // brick lines
      ctx.fillStyle = '#212625';
      for (let bx = x; bx < x + w; bx += 32) {
        ctx.fillRect(bx, y + 18, 2, h - 18);
      }
    };

    // Top wall (split by North gate)
    drawWallRect(0, 0, WORLD_W / 2 - gateHalf, WALL_PAD);
    drawWallRect(WORLD_W / 2 + gateHalf, 0, WORLD_W / 2 - gateHalf, WALL_PAD);
    // Bottom wall (split by South gate)
    drawWallRect(0, WORLD_H - WALL_PAD, WORLD_W / 2 - gateHalf, WALL_PAD);
    drawWallRect(WORLD_W / 2 + gateHalf, WORLD_H - WALL_PAD, WORLD_W / 2 - gateHalf, WALL_PAD);
    // Left wall (split by West gate)
    drawWallRect(0, WALL_PAD, WALL_PAD, WORLD_H / 2 - gateHalf - WALL_PAD);
    drawWallRect(0, WORLD_H / 2 + gateHalf, WALL_PAD, WORLD_H / 2 - gateHalf - WALL_PAD);
    // Right wall (split by East gate)
    drawWallRect(WORLD_W - WALL_PAD, WALL_PAD, WALL_PAD, WORLD_H / 2 - gateHalf - WALL_PAD);
    drawWallRect(WORLD_W - WALL_PAD, WORLD_H / 2 + gateHalf, WALL_PAD, WORLD_H / 2 - gateHalf - WALL_PAD);

    // Subtle warning chevron ground strips at each gate entrance
    ctx.fillStyle = 'rgba(245, 165, 36, 0.22)';
    ctx.fillRect(WORLD_W / 2 - gateHalf + 12, WALL_PAD - 6, gateHalf * 2 - 24, 6);
    ctx.fillRect(WORLD_W / 2 - gateHalf + 12, WORLD_H - WALL_PAD, gateHalf * 2 - 24, 6);
    ctx.fillRect(WALL_PAD - 6, WORLD_H / 2 - gateHalf + 12, 6, gateHalf * 2 - 24);
    ctx.fillRect(WORLD_W - WALL_PAD, WORLD_H / 2 - gateHalf + 12, 6, gateHalf * 2 - 24);

    // Corner gate pillars
    const pillar = (px: number, py: number) => {
      ctx.fillStyle = '#1b201f';
      ctx.fillRect(px - 2, py - 2, 28, 28);
      ctx.fillStyle = '#5c6962';
      ctx.fillRect(px, py, 24, 24);
      ctx.fillStyle = '#7c8b83';
      ctx.fillRect(px + 2, py + 2, 20, 6);
    };
    pillar(WORLD_W / 2 - gateHalf - 16, WALL_PAD - 20);
    pillar(WORLD_W / 2 + gateHalf - 8, WALL_PAD - 20);
    pillar(WORLD_W / 2 - gateHalf - 16, WORLD_H - WALL_PAD - 4);
    pillar(WORLD_W / 2 + gateHalf - 8, WORLD_H - WALL_PAD - 4);
    pillar(WALL_PAD - 20, WORLD_H / 2 - gateHalf - 16);
    pillar(WALL_PAD - 20, WORLD_H / 2 + gateHalf - 8);
    pillar(WORLD_W - WALL_PAD - 4, WORLD_H / 2 - gateHalf - 16);
    pillar(WORLD_W - WALL_PAD - 4, WORLD_H / 2 + gateHalf - 8);

    // 3. Obstacles (drawn into static map for clean pixel look)
    for (const ob of this.obstacles) {
      if (ob.kind === 'crate') {
        ctx.fillStyle = 'rgba(0,0,0,0.32)';
        ctx.fillRect(ob.x + 4, ob.y + ob.h - 4, ob.w, 12);
        ctx.fillStyle = '#241a14';
        ctx.fillRect(ob.x - 2, ob.y - 2, ob.w + 4, ob.h + 4);
        ctx.fillStyle = '#8b5e3c';
        ctx.fillRect(ob.x, ob.y, ob.w, ob.h);
        ctx.fillStyle = '#a8744c';
        ctx.fillRect(ob.x, ob.y, ob.w, ob.h - 14);
        ctx.strokeStyle = '#623f26';
        ctx.lineWidth = 4;
        ctx.strokeRect(ob.x + 4, ob.y + 4, ob.w - 8, ob.h - 20);
        // cross plank
        ctx.beginPath();
        ctx.moveTo(ob.x + 6, ob.y + 6);
        ctx.lineTo(ob.x + ob.w - 6, ob.y + ob.h - 18);
        ctx.stroke();
      } else if (ob.kind === 'planter') {
        ctx.fillStyle = 'rgba(0,0,0,0.3)';
        ctx.fillRect(ob.x + 4, ob.y + ob.h - 4, ob.w, 10);
        ctx.fillStyle = '#252927';
        ctx.fillRect(ob.x - 2, ob.y - 2, ob.w + 4, ob.h + 4);
        ctx.fillStyle = '#6f7973';
        ctx.fillRect(ob.x, ob.y, ob.w, ob.h);
        ctx.fillStyle = '#3b2e26';
        ctx.fillRect(ob.x + 5, ob.y + 5, ob.w - 10, ob.h - 16);
        // lush bush pixels inside planter
        ctx.fillStyle = '#3c7a4e';
        ctx.fillRect(ob.x + 7, ob.y + 2, ob.w - 14, ob.h - 16);
        ctx.fillStyle = '#5da364';
        ctx.fillRect(ob.x + 11, ob.y + 4, ob.w - 22, ob.h - 24);
        // tiny flowers
        ctx.fillStyle = '#f5c26b';
        ctx.fillRect(ob.x + 12, ob.y + 8, 4, 4);
        ctx.fillStyle = '#f094b4';
        ctx.fillRect(ob.x + ob.w - 18, ob.y + 12, 4, 4);
      } else if (ob.kind === 'fountain') {
        const cx = ob.x + ob.w / 2;
        const cy = ob.y + ob.h / 2;
        const r = ob.w / 2;
        ctx.fillStyle = 'rgba(0,0,0,0.35)';
        ctx.beginPath();
        ctx.arc(cx, cy + 8, r + 4, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#222826';
        ctx.beginPath();
        ctx.arc(cx, cy, r + 3, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#6f7d76';
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#8b9991';
        ctx.beginPath();
        ctx.arc(cx, cy - 3, r - 6, 0, Math.PI * 2);
        ctx.fill();
        // water basin
        ctx.fillStyle = '#316a7a';
        ctx.beginPath();
        ctx.arc(cx, cy - 2, r - 12, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#56a6b8';
        ctx.beginPath();
        ctx.arc(cx - 5, cy - 7, r - 24, 0, Math.PI * 2);
        ctx.fill();
        // center spout stone
        ctx.fillStyle = '#9aa8a0';
        ctx.beginPath();
        ctx.arc(cx, cy - 4, 11, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    return c;
  }

  private initFireflies() {
    this.fireflies = [];
    for (let i = 0; i < 24; i++) {
      this.fireflies.push({
        x: Math.random() * WORLD_W,
        y: Math.random() * WORLD_H,
        vx: (Math.random() - 0.5) * 18,
        vy: (Math.random() - 0.5) * 18,
        phase: Math.random() * Math.PI * 2,
      });
    }
  }

  private setupTitleScene() {
    this.units = CHARACTERS.map((ch, idx) => {
      const offsets = [
        { x: -120, y: 120 },
        { x: -40, y: 145 },
        { x: 40, y: 145 },
        { x: 120, y: 120 },
      ];
      return {
        id: ch.id,
        x: WORLD_W / 2 + offsets[idx].x,
        y: WORLD_H / 2 + offsets[idx].y,
        vx: 0,
        vy: 0,
        radius: 17,
        aimAngle: idx < 2 ? -0.3 : -2.8,
        walkPhase: idx * 1.4,
        fireCooldown: 0,
        recoil: 0,
        flashTimer: 0,
        muzzleTimer: 0,
      };
    });
    this.camX = WORLD_W / 2;
    this.camY = WORLD_H / 2 + 24;
    this.zombies = [];
    this.bullets = [];
    this.pickups = [];
    this.decals = [];
    this.particles = [];
    this.floatingTexts = [];
    this.afterimages = [];
  }

  // ---- Public API for React UI ----

  public setSelectedCharacter(id: CharacterId) {
    soundEngine.unlock();
    soundEngine.playClick();
    this.activeCharId = id;
    this.save.selectedChar = id;
    persistSaveData(this.save);
    this.emitHud();
  }

  public setMode(mode: GameMode) {
    soundEngine.unlock();
    soundEngine.playClick();
    this.mode = mode;
    this.save.mode = mode;
    persistSaveData(this.save);
    this.emitHud();
  }

  public toggleMute() {
    soundEngine.unlock();
    const next = !soundEngine.isMuted();
    soundEngine.setMuted(next);
    this.save.muted = next;
    persistSaveData(this.save);
    if (!next) soundEngine.playClick();
    this.emitHud();
  }

  public toggleAutoFire() {
    soundEngine.unlock();
    soundEngine.playClick();
    this.autoFire = !this.autoFire;
    this.save.autoFire = this.autoFire;
    persistSaveData(this.save);
    this.emitHud();
  }

  public startGame() {
    soundEngine.unlock();
    soundEngine.playWaveClear();

    this.mods = this.createDefaultMods();
    this.score = 0;
    this.wave = 1;
    this.kills = 0;
    this.combo = 0;
    this.comboTimer = 0;
    this.survivedSeconds = 0;
    this.newRecord = false;
    this.shield = 0;
    this.rapidFireTimer = 0;
    this.damageFlash = 0;
    this.invulnTimer = 0.6;
    this.dashTimer = 0;
    this.dashCooldown = 0;
    this.reloading = false;
    this.reloadTimer = 0;

    this.zombies = [];
    this.bullets = [];
    this.pickups = [];
    this.particles = [];
    this.afterimages = [];
    this.floatingTexts = [];
    this.decals = [];

    if (this.mode === 'squad') {
      // Selected character first, then remaining 3 girls
      this.squadIds = [
        this.activeCharId,
        ...CHARACTERS.map((c) => c.id).filter((id) => id !== this.activeCharId),
      ];
    } else {
      this.squadIds = [this.activeCharId];
    }

    this.units = this.squadIds.map((id, idx) => {
      const ang = (idx / Math.max(1, this.squadIds.length)) * Math.PI * 2;
      const dist = idx === 0 ? 0 : 54;
      return {
        id,
        x: WORLD_W / 2 + Math.cos(ang) * dist,
        y: WORLD_H / 2 + 125 + Math.sin(ang) * dist * 0.5,
        vx: 0,
        vy: 0,
        radius: 17,
        aimAngle: 0,
        walkPhase: idx * 1.1,
        fireCooldown: 0,
        recoil: 0,
        flashTimer: 0,
        muzzleTimer: 0,
      };
    });

    const leadDef = this.getActiveCharDef();
    this.maxHp = leadDef.maxHp + this.mods.maxHpBonus;
    this.hp = this.maxHp;
    this.magSize = Math.round(leadDef.magSize * (1 + this.mods.magBonus));
    this.ammo = this.magSize;

    this.camX = WORLD_W / 2;
    this.camY = WORLD_H / 2 + 95;

    this.phase = 'PLAYING';
    this.startWave(1);
    this.emitHud();
  }

  public switchCharacter(id: CharacterId) {
    if (this.phase !== 'PLAYING') return;
    if (id === this.activeCharId) return;

    const prevLead = this.getLeadUnit();
    const targetUnit = this.units.find((u) => u.id === id);

    soundEngine.unlock();
    soundEngine.playClick();

    if (targetUnit && prevLead) {
      // Swap positions smoothly in squad mode
      const px = prevLead.x;
      const py = prevLead.y;
      prevLead.x = targetUnit.x;
      prevLead.y = targetUnit.y;
      targetUnit.x = px;
      targetUnit.y = py;
    } else if (prevLead) {
      // Solo mode: transform lead character directly!
      prevLead.id = id;
      this.squadIds = [id];
    }

    this.activeCharId = id;
    const def = this.getActiveCharDef();
    const hpRatio = this.maxHp > 0 ? this.hp / this.maxHp : 1;
    this.maxHp = def.maxHp + this.mods.maxHpBonus;
    this.hp = Math.max(1, Math.round(this.maxHp * hpRatio));
    this.magSize = Math.max(1, Math.round(def.magSize * (1 + this.mods.magBonus)));
    this.ammo = Math.min(this.magSize, Math.max(1, Math.ceil(this.magSize * 0.75)));
    this.reloading = false;
    this.reloadTimer = 0;

    const lead = this.getLeadUnit();
    if (lead) {
      this.spawnBurst(lead.x, lead.y, def.accent, 10, 120);
      this.addFloatingText(lead.x, lead.y - 34, def.name, def.accent, 16);
    }
    this.emitHud();
  }

  public togglePause() {
    if (this.phase === 'PLAYING') {
      this.phase = 'PAUSED';
      this.mouseDown = false;
      this.emitHud();
    } else if (this.phase === 'PAUSED') {
      this.phase = 'PLAYING';
      this.lastTime = performance.now();
      this.emitHud();
    }
  }

  public returnToTitle() {
    soundEngine.playClick();
    this.phase = 'TITLE_MENU';
    this.mouseDown = false;
    this.setupTitleScene();
    this.emitHud();
  }

  public selectUpgrade(optionId: string) {
    if (this.phase !== 'WAVE_UPGRADE') return;
    const chosen = this.upgradeOptions.find((u) => u.id === optionId);
    if (!chosen) return;

    soundEngine.unlock();
    soundEngine.playPickup('power');

    this.mods.healFull = false;
    this.mods.addAlly = false;
    chosen.apply(this.mods);

    const def = this.getActiveCharDef();
    const prevMax = this.maxHp;
    this.maxHp = def.maxHp + this.mods.maxHpBonus;
    if (this.mods.healFull) {
      this.hp = this.maxHp;
    } else if (this.maxHp > prevMax) {
      this.hp = Math.min(this.maxHp, this.hp + (this.maxHp - prevMax));
    }

    this.magSize = Math.max(1, Math.round(def.magSize * (1 + this.mods.magBonus)));
    this.ammo = this.magSize;
    this.reloading = false;

    if (this.mods.addAlly) {
      const remaining = CHARACTERS.map((c) => c.id).filter(
        (id) => !this.squadIds.includes(id)
      );
      if (remaining.length > 0) {
        const newAllyId = remaining[0];
        this.squadIds.push(newAllyId);
        const lead = this.getLeadUnit();
        this.units.push({
          id: newAllyId,
          x: (lead?.x ?? WORLD_W / 2) + 46,
          y: (lead?.y ?? WORLD_H / 2) + 18,
          vx: 0,
          vy: 0,
          radius: 17,
          aimAngle: 0,
          walkPhase: 0,
          fireCooldown: 0.3,
          recoil: 0,
          flashTimer: 0,
          muzzleTimer: 0,
        });
        this.addFloatingText(
          lead?.x ?? WORLD_W / 2,
          (lead?.y ?? WORLD_H / 2) - 48,
          `${CHARACTER_MAP[newAllyId].name} เข้าร่วมทีม!`,
          CHARACTER_MAP[newAllyId].accent,
          18
        );
      }
      this.mods.addAlly = false;
    }

    this.wave += 1;
    this.phase = 'PLAYING';
    this.startWave(this.wave);
    this.emitHud();
  }

  public triggerDash() {
    if (this.phase !== 'PLAYING') return;
    if (this.dashCooldown > 0 || this.dashTimer > 0) return;

    const lead = this.getLeadUnit();
    if (!lead) return;

    let dx = this.touchMoveX;
    let dy = this.touchMoveY;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) dy -= 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) dy += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) dx -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) dx += 1;

    if (dx === 0 && dy === 0) {
      dx = Math.cos(lead.aimAngle);
      dy = Math.sin(lead.aimAngle);
    } else {
      const len = Math.hypot(dx, dy);
      dx /= len;
      dy /= len;
    }

    this.dashDirX = dx;
    this.dashDirY = dy;
    this.dashTimer = 0.19;
    this.dashCooldown = this.dashMaxCooldown * this.mods.dashCooldownMult;
    this.invulnTimer = Math.max(this.invulnTimer, 0.25);

    soundEngine.playDash();
    this.spawnBurst(lead.x, lead.y + 12, '#d8d2c5', 8, 95);
  }

  public triggerReload() {
    if (this.phase !== 'PLAYING') return;
    if (this.reloading || this.ammo >= this.magSize) return;
    const def = this.getActiveCharDef();
    this.reloading = true;
    this.reloadDuration = Math.max(0.45, def.reloadTime * this.mods.reloadMult);
    this.reloadTimer = 0;
    soundEngine.playReload();
  }

  public setTouchMove(x: number, y: number) {
    this.touchMoveX = x;
    this.touchMoveY = y;
  }

  public setTouchAim(x: number, y: number, shooting: boolean) {
    this.touchAimX = x;
    this.touchAimY = y;
    this.touchShooting = shooting;
  }

  public destroy() {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
    }
    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('mousemove', this.handleMouseMove);
    window.removeEventListener('mousedown', this.handleMouseDown);
    window.removeEventListener('mouseup', this.handleMouseUp);
    window.removeEventListener('blur', this.handleBlur);
  }

  // ---- Events ----

  private bindEvents() {
    window.addEventListener('resize', this.handleResize);
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('mousemove', this.handleMouseMove);
    window.addEventListener('mousedown', this.handleMouseDown);
    window.addEventListener('mouseup', this.handleMouseUp);
    window.addEventListener('blur', this.handleBlur);
  }

  private handleResize = () => {
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.viewW = window.innerWidth;
    this.viewH = window.innerHeight;
    this.canvas.width = Math.floor(this.viewW * this.dpr);
    this.canvas.height = Math.floor(this.viewH * this.dpr);
    this.canvas.style.width = `${this.viewW}px`;
    this.canvas.style.height = `${this.viewH}px`;
  };

  private handleKeyDown = (e: KeyboardEvent) => {
    if (
      e.code === 'ArrowUp' ||
      e.code === 'ArrowDown' ||
      e.code === 'ArrowLeft' ||
      e.code === 'ArrowRight' ||
      e.code === 'Space'
    ) {
      e.preventDefault();
    }
    soundEngine.unlock();
    this.keys.add(e.code);

    if (e.code === 'KeyP' || e.code === 'Escape') {
      if (this.phase === 'PLAYING' || this.phase === 'PAUSED') {
        this.togglePause();
      }
      return;
    }

    if (this.phase === 'PLAYING') {
      if (e.code === 'Space' || e.code === 'ShiftLeft' || e.code === 'ShiftRight') {
        this.triggerDash();
      } else if (e.code === 'KeyR') {
        this.triggerReload();
      } else if (e.code === 'Digit1') {
        this.switchCharacter('flora');
      } else if (e.code === 'Digit2') {
        this.switchCharacter('momo');
      } else if (e.code === 'Digit3') {
        this.switchCharacter('yuki');
      } else if (e.code === 'Digit4') {
        this.switchCharacter('aoi');
      }
    }
  };

  private handleKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
  };

  private handleMouseMove = (e: MouseEvent) => {
    this.mouseScreenX = e.clientX;
    this.mouseScreenY = e.clientY;
    this.pointerActive = true;
  };

  private handleMouseDown = (e: MouseEvent) => {
    if (e.button !== 0) return;
    const target = e.target as HTMLElement | null;
    if (target && target.closest('button')) return;
    soundEngine.unlock();
    this.mouseScreenX = e.clientX;
    this.mouseScreenY = e.clientY;
    this.pointerActive = true;
    this.mouseDown = true;
  };

  private handleMouseUp = (e: MouseEvent) => {
    if (e.button === 0) {
      this.mouseDown = false;
    }
  };

  private handleBlur = () => {
    this.keys.clear();
    this.mouseDown = false;
  };

  // ---- Wave Logic ----

  private startWave(waveNum: number) {
    const queue: ZombieKind[] = [];
    const baseCount = 7 + Math.floor(waveNum * 3.8);

    for (let i = 0; i < baseCount; i++) {
      const r = Math.random();
      if (waveNum >= 4 && r < 0.16) {
        queue.push('spitter');
      } else if (waveNum >= 2 && r < 0.34) {
        queue.push('runner');
      } else if (waveNum >= 3 && r < 0.48) {
        queue.push('brute');
      } else {
        queue.push('walker');
      }
    }

    // Shuffle queue
    for (let i = queue.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = queue[i];
      queue[i] = queue[j];
      queue[j] = tmp;
    }

    const isBossWave = waveNum % 3 === 0;
    if (isBossWave) {
      queue.unshift('boss');
      soundEngine.playBossSpawn();
      this.waveBannerText = `เวฟ ${waveNum} · บอสปรากฏตัว!`;
    } else {
      this.waveBannerText = `เวฟ ${waveNum}`;
    }

    this.zombiesToSpawn = queue;
    this.zombiesTotalInWave = queue.length;
    this.spawnTimer = 0.45;
    this.waveBannerTimer = 2.1;
    this.waveClearDelay = 0;

    if (waveNum > this.save.highestWave) {
      this.save.highestWave = waveNum;
      persistSaveData(this.save);
    }
  }

  private spawnZombie(kind: ZombieKind) {
    const gate = GATE_POINTS[Math.floor(Math.random() * GATE_POINTS.length)];
    const jitterX = (Math.random() - 0.5) * 86;
    const jitterY = (Math.random() - 0.5) * 44;
    const x = clamp(gate.x + jitterX, WALL_PAD + 20, WORLD_W - WALL_PAD - 20);
    const y = clamp(gate.y + jitterY, WALL_PAD + 20, WORLD_H - WALL_PAD - 20);

    const scaleHp = 1 + (this.wave - 1) * 0.24;
    const scaleSpeed = 1 + Math.min(0.45, (this.wave - 1) * 0.045);

    let hp = 48;
    let speed = 78;
    let radius = 17;
    let damage = 12;
    let scoreValue = 25;
    let bossName: string | undefined;

    if (kind === 'walker') {
      hp = Math.round(52 * scaleHp);
      speed = (74 + Math.random() * 14) * scaleSpeed;
      radius = 17;
      damage = 11;
      scoreValue = 25;
    } else if (kind === 'runner') {
      hp = Math.round(32 * scaleHp);
      speed = (132 + Math.random() * 16) * scaleSpeed;
      radius = 15;
      damage = 10;
      scoreValue = 35;
    } else if (kind === 'brute') {
      hp = Math.round(135 * scaleHp);
      speed = (56 + Math.random() * 8) * scaleSpeed;
      radius = 23;
      damage = 20;
      scoreValue = 65;
    } else if (kind === 'spitter') {
      hp = Math.round(44 * scaleHp);
      speed = (68 + Math.random() * 10) * scaleSpeed;
      radius = 16;
      damage = 10;
      scoreValue = 50;
    } else if (kind === 'boss') {
      hp = Math.round(620 + (this.wave - 3) * 210);
      speed = 64 * Math.min(1.25, scaleSpeed);
      radius = 34;
      damage = 26;
      scoreValue = 450;
      const names = ['ราชาผีดิบ', 'จ้าวสุสานพิกเซล', 'ยักษ์เน่าสวมมงกุฎ'];
      bossName = names[(Math.floor(this.wave / 3) - 1) % names.length];
    }

    this.zombies.push({
      id: this.nextZombieId++,
      kind,
      x,
      y,
      vx: 0,
      vy: 0,
      radius,
      hp,
      maxHp: hp,
      speed,
      damage,
      scoreValue,
      facingLeft: false,
      walkPhase: Math.random() * Math.PI * 2,
      flashTimer: 0,
      slowTimer: 0,
      attackCooldown: 0,
      rangedCooldown: kind === 'spitter' ? 1.8 : 2.5,
      bossName,
    });
  }

  private openWaveUpgrade() {
    soundEngine.playWaveClear();
    const candidates = [...UPGRADE_POOL];
    // Shuffle
    for (let i = candidates.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = candidates[i];
      candidates[i] = candidates[j];
      candidates[j] = tmp;
    }

    const picked = candidates.slice(0, 3);
    if (this.squadIds.length < CHARACTERS.length) {
      picked[2] = ALLY_UPGRADE;
    }
    this.upgradeOptions = picked;
    this.phase = 'WAVE_UPGRADE';
    this.mouseDown = false;
    this.emitHud();
  }

  // ---- Main Loop ----

  private loop = (now: number) => {
    this.rafId = requestAnimationFrame(this.loop);
    const rawDt = (now - this.lastTime) / 1000;
    this.lastTime = now;
    const dt = Math.min(0.05, Math.max(0.001, rawDt));
    this.totalTime += dt;

    if (this.hitstopTimer > 0) {
      this.hitstopTimer -= dt;
      this.render();
      return;
    }

    this.updateFireflies(dt);

    if (this.phase === 'TITLE_MENU') {
      this.updateTitleScene(dt);
    } else if (this.phase === 'PLAYING') {
      this.updateGame(dt);
    }

    this.render();

    this.hudEmitTimer += dt;
    if (this.hudEmitTimer >= 0.06) {
      this.hudEmitTimer = 0;
      this.emitHud();
    }
  };

  private updateFireflies(dt: number) {
    for (const f of this.fireflies) {
      f.phase += dt * 2.2;
      f.x += f.vx * dt;
      f.y += f.vy * dt + Math.sin(f.phase) * 8 * dt;
      if (f.x < 0) f.x = WORLD_W;
      if (f.x > WORLD_W) f.x = 0;
      if (f.y < 0) f.y = WORLD_H;
      if (f.y > WORLD_H) f.y = 0;
    }
  }

  private updateTitleScene(dt: number) {
    for (let i = 0; i < this.units.length; i++) {
      const u = this.units[i];
      u.walkPhase += dt * 3.4;
      u.aimAngle = Math.sin(this.totalTime * 0.7 + i * 1.3) * 0.25 + (i < 2 ? 0 : Math.PI);
    }
    this.camX = WORLD_W / 2 + Math.sin(this.totalTime * 0.25) * 28;
    this.camY = WORLD_H / 2 + 52 + Math.cos(this.totalTime * 0.2) * 14;
  }

  private updateGame(dt: number) {
    this.survivedSeconds += dt;
    if (this.waveBannerTimer > 0) {
      this.waveBannerTimer -= dt;
      if (this.waveBannerTimer <= 0) this.waveBannerText = null;
    }
    if (this.invulnTimer > 0) this.invulnTimer -= dt;
    if (this.dashCooldown > 0) this.dashCooldown = Math.max(0, this.dashCooldown - dt);
    if (this.rapidFireTimer > 0) this.rapidFireTimer = Math.max(0, this.rapidFireTimer - dt);
    if (this.damageFlash > 0) this.damageFlash = Math.max(0, this.damageFlash - dt * 2.6);
    if (this.shakeMag > 0) this.shakeMag = Math.max(0, this.shakeMag - dt * 38);
    if (this.comboTimer > 0) {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0) this.combo = 0;
    }

    // Spawn zombies
    if (this.zombiesToSpawn.length > 0) {
      this.spawnTimer -= dt;
      if (this.spawnTimer <= 0) {
        const next = this.zombiesToSpawn.shift()!;
        this.spawnZombie(next);
        this.spawnTimer = Math.max(0.32, 1.05 - this.wave * 0.065);
      }
    }

    // Check wave clear
    if (this.zombiesToSpawn.length === 0 && this.zombies.length === 0) {
      this.waveClearDelay += dt;
      if (this.waveClearDelay >= 1.1) {
        this.openWaveUpgrade();
        return;
      }
    }

    this.updatePlayer(dt);
    this.updateAllies(dt);
    this.updateZombies(dt);
    this.updateBullets(dt);
    this.updatePickups(dt);
    this.updateParticles(dt);
    this.updateFloatingTexts(dt);
    this.updateCamera(dt);
  }

  private getLeadUnit(): ActorUnit | undefined {
    return this.units.find((u) => u.id === this.activeCharId) ?? this.units[0];
  }

  private getActiveCharDef(): CharacterDef {
    return CHARACTER_MAP[this.activeCharId];
  }

  private updatePlayer(dt: number) {
    const lead = this.getLeadUnit();
    if (!lead) return;
    const def = this.getActiveCharDef();

    if (lead.fireCooldown > 0) lead.fireCooldown -= dt;
    if (lead.recoil > 0) lead.recoil = Math.max(0, lead.recoil - dt * 26);
    if (lead.muzzleTimer > 0) lead.muzzleTimer -= dt;
    if (lead.flashTimer > 0) lead.flashTimer -= dt;

    // Reloading
    if (this.reloading) {
      this.reloadTimer += dt;
      if (this.reloadTimer >= this.reloadDuration) {
        this.reloading = false;
        this.ammo = this.magSize;
        soundEngine.playReload();
      }
    }

    // Movement
    let ix = this.touchMoveX;
    let iy = this.touchMoveY;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) iy -= 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) iy += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) ix -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) ix += 1;

    if (this.dashTimer > 0) {
      this.dashTimer -= dt;
      const dashSpeed = 620;
      lead.vx = this.dashDirX * dashSpeed;
      lead.vy = this.dashDirY * dashSpeed;
      // Leave crisp pixel afterimage
      if (Math.random() < 0.7) {
        this.afterimages.push({
          charId: lead.id,
          x: lead.x,
          y: lead.y,
          facingLeft: Math.cos(lead.aimAngle) < 0,
          life: 0.2,
          maxLife: 0.2,
        });
      }
    } else if (ix !== 0 || iy !== 0) {
      const len = Math.hypot(ix, iy);
      ix /= len;
      iy /= len;
      const moveSpeed = def.speed * this.mods.speedMult;
      lead.vx = ix * moveSpeed;
      lead.vy = iy * moveSpeed;
      lead.walkPhase += dt * 11;
    } else {
      lead.vx = 0;
      lead.vy = 0;
    }

    lead.x += lead.vx * dt;
    lead.y += lead.vy * dt;
    this.resolveActorWorldCollision(lead);

    // Aiming
    let wantsShoot = this.mouseDown || this.touchShooting || this.autoFire;
    if (Math.hypot(this.touchAimX, this.touchAimY) > 0.2) {
      lead.aimAngle = Math.atan2(this.touchAimY, this.touchAimX);
    } else if (this.autoFire && !this.mouseDown) {
      const target = this.findNearestZombie(lead.x, lead.y, 560);
      if (target) {
        lead.aimAngle = Math.atan2(target.y - lead.y, target.x - lead.x);
      } else {
        wantsShoot = false;
      }
    } else if (this.pointerActive) {
      const worldMouse = this.screenToWorld(this.mouseScreenX, this.mouseScreenY);
      lead.aimAngle = Math.atan2(worldMouse.y - lead.y, worldMouse.x - lead.x);
    }

    // Shooting
    if (wantsShoot && !this.reloading && lead.fireCooldown <= 0) {
      if (this.ammo <= 0) {
        this.triggerReload();
      } else {
        this.fireUnitWeapon(lead, def, false);
        this.ammo -= 1;
        if (this.ammo <= 0) {
          this.triggerReload();
        }
      }
    }
  }

  private updateAllies(dt: number) {
    const lead = this.getLeadUnit();
    if (!lead) return;

    const allies = this.units.filter((u) => u.id !== this.activeCharId);
    allies.forEach((ally, idx) => {
      const def = CHARACTER_MAP[ally.id];
      if (ally.fireCooldown > 0) ally.fireCooldown -= dt;
      if (ally.recoil > 0) ally.recoil = Math.max(0, ally.recoil - dt * 22);
      if (ally.muzzleTimer > 0) ally.muzzleTimer -= dt;
      if (ally.flashTimer > 0) ally.flashTimer -= dt;

      // Follow formation around lead player
      const formAng = (idx * 2.1) + Math.PI * 0.65;
      const goalX = clamp(lead.x + Math.cos(formAng) * 76, WALL_PAD + 28, WORLD_W - WALL_PAD - 28);
      const goalY = clamp(lead.y + Math.sin(formAng) * 64, WALL_PAD + 28, WORLD_H - WALL_PAD - 28);

      let vx = 0;
      let vy = 0;
      const dGoal = Math.hypot(goalX - ally.x, goalY - ally.y);
      if (dGoal > 18) {
        const s = def.speed * 0.96 * Math.min(1.25, dGoal / 60);
        vx += ((goalX - ally.x) / dGoal) * s;
        vy += ((goalY - ally.y) / dGoal) * s;
      }

      // Gently separate from nearby zombies
      for (const z of this.zombies) {
        const ds = distSq(ally.x, ally.y, z.x, z.y);
        if (ds < 82 * 82 && ds > 1) {
          const d = Math.sqrt(ds);
          vx += ((ally.x - z.x) / d) * 140;
          vy += ((ally.y - z.y) / d) * 140;
        }
      }

      ally.vx = vx;
      ally.vy = vy;
      ally.x += ally.vx * dt;
      ally.y += ally.vy * dt;
      if (Math.hypot(vx, vy) > 12) ally.walkPhase += dt * 9.5;
      this.resolveActorWorldCollision(ally);

      // Soft leash if far away
      if (distSq(ally.x, ally.y, lead.x, lead.y) > 360 * 360) {
        ally.x = goalX;
        ally.y = goalY;
      }

      // Aim and fire at nearest zombie
      const nearest = this.findNearestZombie(ally.x, ally.y, 440);
      if (nearest) {
        ally.aimAngle = Math.atan2(nearest.y - ally.y, nearest.x - ally.x);
        if (ally.fireCooldown <= 0) {
          this.fireUnitWeapon(ally, def, true);
        }
      }
    });
  }

  private fireUnitWeapon(unit: ActorUnit, def: CharacterDef, isAlly: boolean) {
    const rapidMult = !isAlly && this.rapidFireTimer > 0 ? 1.65 : 1;
    const rate = def.fireRate * this.mods.fireRateMult * rapidMult * (isAlly ? 0.52 : 1);
    unit.fireCooldown = 1 / Math.max(0.25, rate);
    unit.recoil = isAlly ? 4 : 7;
    unit.muzzleTimer = 0.065;

    const muzzleDist = 24;
    const mx = unit.x + Math.cos(unit.aimAngle) * muzzleDist;
    const my = unit.y + 4 + Math.sin(unit.aimAngle) * muzzleDist;

    const totalPellets = def.pellets + (isAlly ? 0 : this.mods.extraPellets);
    const spreadTotal = totalPellets > 1 ? Math.max(def.spread, 0.14 + totalPellets * 0.04) : def.spread;
    const dmg = def.damage * this.mods.damageMult * (isAlly ? 0.48 : 1);

    for (let i = 0; i < totalPellets; i++) {
      let ang = unit.aimAngle;
      if (totalPellets > 1) {
        const frac = i / (totalPellets - 1) - 0.5;
        ang += frac * spreadTotal + (Math.random() - 0.5) * 0.05;
      } else {
        ang += (Math.random() - 0.5) * spreadTotal;
      }

      this.bullets.push({
        x: mx,
        y: my,
        vx: Math.cos(ang) * def.bulletSpeed,
        vy: Math.sin(ang) * def.bulletSpeed,
        radius: def.weaponKind === 'plasma' ? 7 : def.weaponKind === 'railgun' ? 5 : 4.5,
        damage: dmg,
        color: def.bulletColor,
        life: 1.05,
        maxLife: 1.05,
        fromEnemy: false,
        knockback: def.knockback,
        pierce: def.pierce,
        hitIds: new Set<number>(),
        blastRadius: def.blastRadius,
        slowDuration: def.slowDuration,
        isAlly,
      });
    }

    // Shell casing particle
    if (!isAlly) {
      const ejectAng = unit.aimAngle + Math.PI * 0.55 + (Math.random() - 0.5) * 0.6;
      this.particles.push({
        x: unit.x + Math.cos(unit.aimAngle) * 10,
        y: unit.y + 4,
        z: 10,
        vx: Math.cos(ejectAng) * (60 + Math.random() * 45),
        vy: Math.sin(ejectAng) * (40 + Math.random() * 35),
        vz: 85 + Math.random() * 35,
        size: 4,
        color: '#f2cb6d',
        life: 0.48,
        maxLife: 0.48,
        gravity: 340,
        isShell: true,
        rotation: 0,
        vRot: (Math.random() - 0.5) * 18,
      });
      this.shakeMag = Math.max(this.shakeMag, def.weaponKind === 'shotgun' ? 5.5 : def.weaponKind === 'plasma' ? 4 : 2.2);
    }

    soundEngine.playShoot(def.weaponKind, isAlly);
  }

  private findNearestZombie(x: number, y: number, maxRange: number): Zombie | null {
    let best: Zombie | null = null;
    let bestD2 = maxRange * maxRange;
    for (const z of this.zombies) {
      const d2 = distSq(x, y, z.x, z.y);
      if (d2 < bestD2) {
        bestD2 = d2;
        best = z;
      }
    }
    return best;
  }

  private updateZombies(dt: number) {
    const lead = this.getLeadUnit();
    if (!lead) return;

    for (let i = 0; i < this.zombies.length; i++) {
      const z = this.zombies[i];
      if (z.flashTimer > 0) z.flashTimer -= dt;
      if (z.slowTimer > 0) z.slowTimer -= dt;
      if (z.attackCooldown > 0) z.attackCooldown -= dt;

      const dx = lead.x - z.x;
      const dy = lead.y - z.y;
      const d = Math.hypot(dx, dy) || 1;
      z.facingLeft = dx < 0;

      const slowFactor = z.slowTimer > 0 ? 0.52 : 1;
      const moveSpeed = z.speed * slowFactor;

      let dirX = dx / d;
      let dirY = dy / d;

      // Spitter keeps mid range & shoots toxic globs
      if (z.kind === 'spitter') {
        if (d < 240) {
          dirX = -dirX * 0.65;
          dirY = -dirY * 0.65;
        } else if (d < 340) {
          dirX = -dy / d * 0.45;
          dirY = dx / d * 0.45;
        }
        z.rangedCooldown -= dt;
        if (z.rangedCooldown <= 0 && d < 500) {
          z.rangedCooldown = 2.6;
          const ang = Math.atan2(dy, dx);
          this.bullets.push({
            x: z.x,
            y: z.y,
            vx: Math.cos(ang) * 260,
            vy: Math.sin(ang) * 260,
            radius: 7,
            damage: z.damage,
            color: '#9ef24d',
            life: 2.2,
            maxLife: 2.2,
            fromEnemy: true,
            knockback: 0,
            pierce: 0,
            hitIds: new Set(),
            blastRadius: 0,
            slowDuration: 0,
            isAlly: false,
          });
        }
      }

      // Boss fires ring of toxic orbs periodically
      if (z.kind === 'boss') {
        z.rangedCooldown -= dt;
        if (z.rangedCooldown <= 0) {
          z.rangedCooldown = 3.2;
          const count = 8;
          const baseAng = Math.atan2(dy, dx);
          for (let k = 0; k < count; k++) {
            const ang = baseAng + (k / count) * Math.PI * 2;
            this.bullets.push({
              x: z.x,
              y: z.y,
              vx: Math.cos(ang) * 210,
              vy: Math.sin(ang) * 210,
              radius: 8,
              damage: 14,
              color: '#a8ff4e',
              life: 2.6,
              maxLife: 2.6,
              fromEnemy: true,
              knockback: 0,
              pierce: 0,
              hitIds: new Set(),
              blastRadius: 0,
              slowDuration: 0,
              isAlly: false,
            });
          }
          this.shakeMag = Math.max(this.shakeMag, 8);
          soundEngine.playBossSpawn();
        }
      }

      // Soft separation between zombies so they form nice readable hordes
      let sepX = 0;
      let sepY = 0;
      for (let j = 0; j < this.zombies.length; j++) {
        if (i === j) continue;
        const o = this.zombies[j];
        const minD = z.radius + o.radius + 4;
        const sdx = z.x - o.x;
        const sdy = z.y - o.y;
        const sd2 = sdx * sdx + sdy * sdy;
        if (sd2 < minD * minD && sd2 > 0.1) {
          const sd = Math.sqrt(sd2);
          const push = (minD - sd) / minD;
          sepX += (sdx / sd) * push * 130;
          sepY += (sdy / sd) * push * 130;
        }
      }

      z.vx = z.vx * 0.8 + (dirX * moveSpeed + sepX) * 0.2;
      z.vy = z.vy * 0.8 + (dirY * moveSpeed + sepY) * 0.2;
      z.x += z.vx * dt;
      z.y += z.vy * dt;
      z.walkPhase += dt * (moveSpeed / 12);

      // Zombies can enter from outside gates then stay inside arena
      if (
        z.x > WALL_PAD + z.radius &&
        z.x < WORLD_W - WALL_PAD - z.radius &&
        z.y > WALL_PAD + z.radius &&
        z.y < WORLD_H - WALL_PAD - z.radius
      ) {
        this.resolveActorWorldCollision(z);
      }

      // Melee hit on lead player
      const touchDist = z.radius + lead.radius - 2;
      if (d < touchDist && z.attackCooldown <= 0) {
        this.damagePlayer(z.damage);
        z.attackCooldown = 0.72;
        z.vx = -dirX * 120;
        z.vy = -dirY * 120;
      }
    }
  }

  private damagePlayer(amount: number) {
    if (this.invulnTimer > 0 || this.phase !== 'PLAYING') return;
    const lead = this.getLeadUnit();

    let remaining = amount;
    if (this.shield > 0) {
      const absorbed = Math.min(this.shield, remaining);
      this.shield -= absorbed;
      remaining -= absorbed;
    }

    if (remaining > 0) {
      this.hp = Math.max(0, this.hp - remaining);
      this.damageFlash = 1;
    }

    this.invulnTimer = 0.65;
    this.shakeMag = Math.max(this.shakeMag, 10);
    if (lead) {
      lead.flashTimer = 0.16;
      this.addFloatingText(lead.x, lead.y - 30, `-${Math.round(amount)}`, '#ff5c72', 17);
      this.spawnBurst(lead.x, lead.y, '#ff5c72', 10, 130);
    }
    soundEngine.playPlayerHurt();

    if (this.hp <= 0) {
      this.triggerGameOver();
    }
  }

  private triggerGameOver() {
    this.phase = 'GAME_OVER';
    this.mouseDown = false;
    soundEngine.playGameOver();

    if (this.score > this.save.highScore) {
      this.save.highScore = this.score;
      this.newRecord = true;
    }
    if (this.wave > this.save.highestWave) {
      this.save.highestWave = this.wave;
    }
    this.save.totalKills += this.kills;
    persistSaveData(this.save);
    this.emitHud();
  }

  private updateBullets(dt: number) {
    const lead = this.getLeadUnit();

    for (let i = this.bullets.length - 1; i >= 0; i--) {
      const b = this.bullets[i];
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.life -= dt;

      if (
        b.life <= 0 ||
        b.x < WALL_PAD - 8 ||
        b.x > WORLD_W - WALL_PAD + 8 ||
        b.y < WALL_PAD - 8 ||
        b.y > WORLD_H - WALL_PAD + 8
      ) {
        this.bullets.splice(i, 1);
        continue;
      }

      // Check obstacle hit
      let hitObstacle = false;
      for (const ob of this.obstacles) {
        if (ob.kind === 'fountain') {
          const cx = ob.x + ob.w / 2;
          const cy = ob.y + ob.h / 2;
          if (distSq(b.x, b.y, cx, cy) < (ob.w / 2 - 4) * (ob.w / 2 - 4)) {
            hitObstacle = true;
            break;
          }
        } else if (b.x > ob.x && b.x < ob.x + ob.w && b.y > ob.y && b.y < ob.y + ob.h) {
          hitObstacle = true;
          break;
        }
      }

      if (hitObstacle) {
        if (b.blastRadius > 0) this.triggerExplosion(b.x, b.y, b.blastRadius, b.damage, b.knockback);
        this.spawnBurst(b.x, b.y, b.color, 4, 90);
        this.bullets.splice(i, 1);
        continue;
      }

      if (b.fromEnemy) {
        if (lead && distSq(b.x, b.y, lead.x, lead.y) < (b.radius + lead.radius - 3) ** 2) {
          this.damagePlayer(b.damage);
          this.spawnBurst(b.x, b.y, '#9ef24d', 6, 100);
          this.bullets.splice(i, 1);
        }
        continue;
      }

      // Player/Ally bullet vs zombies
      let removeBullet = false;
      for (let j = this.zombies.length - 1; j >= 0; j--) {
        const z = this.zombies[j];
        if (b.hitIds.has(z.id)) continue;
        const hitR = b.radius + z.radius + 3;
        if (distSq(b.x, b.y, z.x, z.y) <= hitR * hitR) {
          b.hitIds.add(z.id);

          if (b.blastRadius > 0) {
            this.triggerExplosion(b.x, b.y, b.blastRadius, b.damage, b.knockback);
            removeBullet = true;
            break;
          }

          this.damageZombie(z, j, b.damage, b.vx, b.vy, b.knockback, b.slowDuration, b.isAlly);
          this.spawnBurst(b.x, b.y, b.color, 4, 110);

          if (b.pierce > 0) {
            b.pierce -= 1;
          } else {
            removeBullet = true;
            break;
          }
        }
      }

      if (removeBullet) {
        this.bullets.splice(i, 1);
      }
    }
  }

  private triggerExplosion(x: number, y: number, radius: number, damage: number, knockback: number) {
    soundEngine.playExplosion();
    this.shakeMag = Math.max(this.shakeMag, 8.5);
    this.spawnBurst(x, y, '#ffe066', 14, 210);
    this.spawnBurst(x, y, '#5b8ef0', 10, 165);

    this.decals.push({
      x,
      y,
      r: radius * 0.48,
      color: '#1b2126',
      alpha: 0.35,
    });
    if (this.decals.length > 75) this.decals.shift();

    for (let j = this.zombies.length - 1; j >= 0; j--) {
      const z = this.zombies[j];
      const dx = z.x - x;
      const dy = z.y - y;
      const d = Math.hypot(dx, dy);
      if (d <= radius + z.radius) {
        const falloff = 1 - Math.min(0.45, d / (radius + z.radius) * 0.45);
        this.damageZombie(z, j, damage * falloff, dx, dy, knockback, 0, false);
      }
    }
  }

  private damageZombie(
    z: Zombie,
    idx: number,
    damage: number,
    dirX: number,
    dirY: number,
    knockback: number,
    slowDuration: number,
    isAlly: boolean
  ) {
    const dmg = Math.max(1, Math.round(damage));
    z.hp -= dmg;
    z.flashTimer = 0.085;
    if (slowDuration > 0) {
      z.slowTimer = Math.max(z.slowTimer, slowDuration);
    }

    const len = Math.hypot(dirX, dirY) || 1;
    const kbResist = z.kind === 'boss' ? 0.14 : z.kind === 'brute' ? 0.35 : 1;
    z.vx += (dirX / len) * knockback * kbResist;
    z.vy += (dirY / len) * knockback * kbResist;

    if (!isAlly) {
      this.addFloatingText(
        z.x + (Math.random() - 0.5) * 14,
        z.y - z.radius - 6,
        `${dmg}`,
        slowDuration > 0 ? '#a8e4ff' : '#fff2cc',
        13
      );
    }

    if (z.hp <= 0) {
      this.killZombie(z, idx);
    } else if (!isAlly) {
      soundEngine.playZombieHit();
    }
  }

  private killZombie(z: Zombie, idx: number) {
    this.zombies.splice(idx, 1);
    this.kills += 1;
    this.combo += 1;
    this.comboTimer = 3.2;

    const comboBonus = Math.min(2.5, 1 + Math.floor(this.combo / 5) * 0.18);
    this.score += Math.round(z.scoreValue * comboBonus);

    const isBig = z.kind === 'boss' || z.kind === 'brute';
    soundEngine.playZombieDie(isBig);
    if (isBig) {
      this.hitstopTimer = z.kind === 'boss' ? 0.055 : 0.026;
      this.shakeMag = Math.max(this.shakeMag, z.kind === 'boss' ? 14 : 6);
    }

    // Pixel splatter decal & particles
    const splatColor =
      z.kind === 'spitter' ? '#6bc746' : z.kind === 'runner' ? '#8e446f' : '#538a57';
    this.decals.push({
      x: z.x,
      y: z.y + 8,
      r: z.kind === 'boss' ? 28 : 11 + Math.random() * 6,
      color: splatColor,
      alpha: 0.42,
    });
    if (this.decals.length > 75) this.decals.shift();

    this.spawnBurst(z.x, z.y, splatColor, isBig ? 22 : 10, isBig ? 190 : 130);

    // Lifesteal upgrade check
    if (this.mods.lifestealChance > 0 && Math.random() < this.mods.lifestealChance && this.hp < this.maxHp) {
      this.hp = Math.min(this.maxHp, this.hp + 8);
      this.addFloatingText(z.x, z.y - 18, '+8 HP', '#5be38c', 13);
    }

    if (this.combo > 0 && this.combo % 10 === 0) {
      this.addFloatingText(z.x, z.y - 34, `คอมโบ x${this.combo}!`, '#f5b851', 18);
    }

    // Drops
    if (z.kind === 'boss') {
      for (let k = 0; k < 5; k++) {
        this.spawnPickup(z.x, z.y, 'coin');
      }
      this.spawnPickup(z.x, z.y, 'heal');
      this.spawnPickup(z.x, z.y, 'rapid');
      this.spawnPickup(z.x, z.y, 'shield');
    } else {
      const r = Math.random();
      if (r < 0.09) this.spawnPickup(z.x, z.y, 'heal');
      else if (r < 0.14) this.spawnPickup(z.x, z.y, 'rapid');
      else if (r < 0.19) this.spawnPickup(z.x, z.y, 'shield');
      else if (r < 0.56) this.spawnPickup(z.x, z.y, 'coin');
    }
  }

  private spawnPickup(x: number, y: number, kind: Pickup['kind']) {
    const ang = Math.random() * Math.PI * 2;
    const spd = 40 + Math.random() * 65;
    this.pickups.push({
      x,
      y,
      vx: Math.cos(ang) * spd,
      vy: Math.sin(ang) * spd,
      kind,
      life: 16,
      bobPhase: Math.random() * Math.PI * 2,
    });
  }

  private updatePickups(dt: number) {
    const lead = this.getLeadUnit();
    if (!lead) return;

    for (let i = this.pickups.length - 1; i >= 0; i--) {
      const p = this.pickups[i];
      p.life -= dt;
      p.bobPhase += dt * 4.5;
      p.vx *= 0.88;
      p.vy *= 0.88;

      const d2 = distSq(p.x, p.y, lead.x, lead.y);
      const magR = this.mods.magnetRange;
      if (d2 < magR * magR && d2 > 1) {
        const d = Math.sqrt(d2);
        const pull = 340 * (1 - d / magR) + 120;
        p.vx += ((lead.x - p.x) / d) * pull * dt * 8;
        p.vy += ((lead.y - p.y) / d) * pull * dt * 8;
      }

      p.x = clamp(p.x + p.vx * dt, WALL_PAD + 14, WORLD_W - WALL_PAD - 14);
      p.y = clamp(p.y + p.vy * dt, WALL_PAD + 14, WORLD_H - WALL_PAD - 14);

      if (d2 < 28 * 28) {
        if (p.kind === 'coin') {
          this.score += 50;
          this.addFloatingText(p.x, p.y - 16, '+50', '#ffe066', 14);
          soundEngine.playPickup('coin');
        } else if (p.kind === 'heal') {
          const healAmt = 28;
          this.hp = Math.min(this.maxHp, this.hp + healAmt);
          this.addFloatingText(p.x, p.y - 18, `+${healAmt} HP`, '#5be38c', 15);
          soundEngine.playPickup('heal');
        } else if (p.kind === 'rapid') {
          this.rapidFireTimer = Math.max(this.rapidFireTimer, 6);
          this.addFloatingText(p.x, p.y - 18, 'ยิงรัว 6 วิ!', '#f5b851', 16);
          soundEngine.playPickup('power');
        } else if (p.kind === 'shield') {
          this.shield = Math.min(80, this.shield + 40);
          this.addFloatingText(p.x, p.y - 18, 'โล่ +40', '#85c8ff', 15);
          soundEngine.playPickup('power');
        }
        this.pickups.splice(i, 1);
        continue;
      }

      if (p.life <= 0) {
        this.pickups.splice(i, 1);
      }
    }
  }

  private updateParticles(dt: number) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.particles.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vz -= p.gravity * dt;
      p.z += p.vz * dt;
      if (p.z < 0) {
        p.z = 0;
        p.vz *= -0.42;
        p.vx *= 0.65;
        p.vy *= 0.65;
      }
      if (p.rotation !== undefined && p.vRot !== undefined) {
        p.rotation += p.vRot * dt;
      }
    }

    for (let i = this.afterimages.length - 1; i >= 0; i--) {
      const a = this.afterimages[i];
      a.life -= dt;
      if (a.life <= 0) this.afterimages.splice(i, 1);
    }
  }

  private updateFloatingTexts(dt: number) {
    for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
      const ft = this.floatingTexts[i];
      ft.life -= dt;
      ft.y += ft.vy * dt;
      ft.vy *= 0.94;
      if (ft.life <= 0) this.floatingTexts.splice(i, 1);
    }
  }

  private updateCamera(dt: number) {
    const lead = this.getLeadUnit();
    if (!lead) return;

    let targetX = lead.x;
    let targetY = lead.y;

    // Gentle look-ahead toward cursor
    if (this.pointerActive) {
      const wm = this.screenToWorld(this.mouseScreenX, this.mouseScreenY);
      targetX += clamp((wm.x - lead.x) * 0.12, -70, 70);
      targetY += clamp((wm.y - lead.y) * 0.12, -50, 50);
    }

    this.camX += (targetX - this.camX) * Math.min(1, dt * 8);
    this.camY += (targetY - this.camY) * Math.min(1, dt * 8);

    const halfW = this.viewW / 2;
    const halfH = this.viewH / 2;
    if (WORLD_W > this.viewW) {
      this.camX = clamp(this.camX, halfW, WORLD_W - halfW);
    } else {
      this.camX = WORLD_W / 2;
    }
    if (WORLD_H > this.viewH) {
      this.camY = clamp(this.camY, halfH, WORLD_H - halfH);
    } else {
      this.camY = WORLD_H / 2;
    }
  }

  private resolveActorWorldCollision(actor: { x: number; y: number; radius: number }) {
    actor.x = clamp(actor.x, WALL_PAD + actor.radius, WORLD_W - WALL_PAD - actor.radius);
    actor.y = clamp(actor.y, WALL_PAD + actor.radius, WORLD_H - WALL_PAD - actor.radius);

    for (const ob of this.obstacles) {
      if (ob.kind === 'fountain') {
        const cx = ob.x + ob.w / 2;
        const cy = ob.y + ob.h / 2;
        const minR = ob.w / 2 + actor.radius;
        const dx = actor.x - cx;
        const dy = actor.y - cy;
        const d2 = dx * dx + dy * dy;
        if (d2 < minR * minR && d2 > 0.001) {
          const d = Math.sqrt(d2);
          actor.x = cx + (dx / d) * minR;
          actor.y = cy + (dy / d) * minR;
        }
      } else {
        const nearestX = clamp(actor.x, ob.x, ob.x + ob.w);
        const nearestY = clamp(actor.y, ob.y, ob.y + ob.h);
        const dx = actor.x - nearestX;
        const dy = actor.y - nearestY;
        const d2 = dx * dx + dy * dy;
        if (d2 < actor.radius * actor.radius && d2 > 0.0001) {
          const d = Math.sqrt(d2);
          const overlap = actor.radius - d;
          actor.x += (dx / d) * overlap;
          actor.y += (dy / d) * overlap;
        }
      }
    }
  }

  private spawnBurst(x: number, y: number, color: string, count: number, speed: number) {
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = speed * (0.35 + Math.random() * 0.75);
      this.particles.push({
        x,
        y,
        z: 6 + Math.random() * 8,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        vz: 45 + Math.random() * 80,
        size: 3 + Math.random() * 4,
        color,
        life: 0.28 + Math.random() * 0.28,
        maxLife: 0.56,
        gravity: 280,
      });
    }
  }

  private addFloatingText(x: number, y: number, text: string, color: string, size = 14) {
    this.floatingTexts.push({
      x,
      y,
      vy: -54,
      text,
      color,
      size,
      life: 0.75,
      maxLife: 0.75,
    });
  }

  private screenToWorld(sx: number, sy: number) {
    return {
      x: sx - this.viewW / 2 + this.camX,
      y: sy - this.viewH / 2 + this.camY,
    };
  }

  // ---- Rendering ----

  private render() {
    const ctx = this.ctx;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.imageSmoothingEnabled = false;

    // Outer void fill (in case viewport > arena)
    ctx.fillStyle = '#141c19';
    ctx.fillRect(0, 0, this.viewW, this.viewH);

    const shakeX = this.shakeMag > 0 ? (Math.random() - 0.5) * this.shakeMag * 2 : 0;
    const shakeY = this.shakeMag > 0 ? (Math.random() - 0.5) * this.shakeMag * 2 : 0;

    ctx.save();
    ctx.translate(
      Math.round(this.viewW / 2 - this.camX + shakeX),
      Math.round(this.viewH / 2 - this.camY + shakeY)
    );

    // 1. Static cached courtyard map
    ctx.drawImage(this.mapCanvas, 0, 0);

    // 2. Ground decals (splatters / scorch marks)
    for (const d of this.decals) {
      ctx.globalAlpha = d.alpha;
      ctx.fillStyle = d.color;
      ctx.beginPath();
      ctx.ellipse(d.x, d.y, d.r, d.r * 0.65, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // 3. Pickups
    for (const p of this.pickups) {
      this.drawPickup(ctx, p);
    }

    // 4. Afterimages from dashing
    if (this.sprites) {
      for (const a of this.afterimages) {
        const sp = this.sprites.characters[a.charId];
        ctx.save();
        ctx.globalAlpha = (a.life / a.maxLife) * 0.45;
        ctx.translate(a.x, a.y);
        if (a.facingLeft) ctx.scale(-1, 1);
        const h = 60;
        const w = (sp.normal.width / sp.normal.height) * h;
        ctx.drawImage(sp.flash, -w / 2, -h + 16, w, h);
        ctx.restore();
      }
    }

    // 5. Y-sorted entities (units + zombies)
    const renderList: Array<{ y: number; draw: () => void }> = [];

    for (const u of this.units) {
      renderList.push({ y: u.y, draw: () => this.drawUnit(ctx, u) });
    }
    for (const z of this.zombies) {
      renderList.push({ y: z.y, draw: () => this.drawZombie(ctx, z) });
    }
    renderList.sort((a, b) => a.y - b.y);
    for (const item of renderList) {
      item.draw();
    }

    // 6. Bullets
    for (const b of this.bullets) {
      ctx.save();
      ctx.fillStyle = b.color;
      if (b.fromEnemy) {
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#e8ffbe';
        ctx.beginPath();
        ctx.arc(b.x - 2, b.y - 2, b.radius * 0.45, 0, Math.PI * 2);
        ctx.fill();
      } else {
        const ang = Math.atan2(b.vy, b.vx);
        ctx.translate(b.x, b.y);
        ctx.rotate(ang);
        ctx.fillStyle = 'rgba(0,0,0,0.28)';
        ctx.fillRect(-8, 6, 14, 4);
        ctx.fillStyle = b.color;
        ctx.fillRect(-b.radius * 1.9, -b.radius * 0.85, b.radius * 3.4, b.radius * 1.7);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(-b.radius * 0.6, -b.radius * 0.45, b.radius * 1.6, b.radius * 0.9);
      }
      ctx.restore();
    }

    // 7. Particles
    for (const p of this.particles) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      if (p.isShell) {
        ctx.translate(p.x, p.y - p.z);
        ctx.rotate(p.rotation ?? 0);
        ctx.fillRect(-p.size / 2, -2, p.size, 3);
      } else {
        ctx.fillRect(Math.round(p.x - p.size / 2), Math.round(p.y - p.z - p.size / 2), p.size, p.size);
      }
      ctx.restore();
    }

    // 8. Warm Streetlamps & Glow
    for (const lamp of this.lamps) {
      // pole
      ctx.fillStyle = '#1f2624';
      ctx.fillRect(lamp.x - 3, lamp.y - 38, 6, 40);
      ctx.fillStyle = '#48524d';
      ctx.fillRect(lamp.x - 7, lamp.y - 44, 14, 8);
      // warm bulb
      ctx.fillStyle = '#ffe59c';
      ctx.fillRect(lamp.x - 4, lamp.y - 38, 8, 6);
      // soft warm dusk light pool
      const grad = ctx.createRadialGradient(lamp.x, lamp.y - 26, 8, lamp.x, lamp.y, 130);
      grad.addColorStop(0, 'rgba(255, 214, 128, 0.22)');
      grad.addColorStop(1, 'rgba(255, 214, 128, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(lamp.x, lamp.y, 130, 0, Math.PI * 2);
      ctx.fill();
    }

    // 9. Cozy drifting fireflies
    for (const f of this.fireflies) {
      const a = 0.25 + 0.55 * (0.5 + 0.5 * Math.sin(f.phase * 1.4));
      ctx.fillStyle = `rgba(255, 232, 148, ${a.toFixed(2)})`;
      ctx.fillRect(Math.round(f.x), Math.round(f.y), 3, 3);
    }

    // 10. Floating combat numbers & callouts
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const ft of this.floatingTexts) {
      const alpha = Math.min(1, (ft.life / ft.maxLife) * 1.6);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.font = `700 ${ft.size}px "Kanit", "JetBrains Mono", sans-serif`;
      ctx.fillStyle = '#141a18';
      ctx.fillText(ft.text, ft.x + 1.5, ft.y + 1.5);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, ft.x, ft.y);
      ctx.restore();
    }

    // 11. Subtle custom pixel crosshair during active play
    if (this.phase === 'PLAYING' && this.pointerActive && !this.touchShooting) {
      const wm = this.screenToWorld(this.mouseScreenX, this.mouseScreenY);
      ctx.strokeStyle = '#f5b851';
      ctx.lineWidth = 2;
      const r = this.mouseDown ? 11 : 9;
      ctx.beginPath();
      ctx.arc(wm.x, wm.y, r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#fff8e1';
      ctx.fillRect(wm.x - 1.5, wm.y - 1.5, 3, 3);
    }

    ctx.restore();

    // Subtle dusk vignette around screen edges
    const vig = ctx.createRadialGradient(
      this.viewW / 2,
      this.viewH / 2,
      Math.min(this.viewW, this.viewH) * 0.36,
      this.viewW / 2,
      this.viewH / 2,
      Math.max(this.viewW, this.viewH) * 0.72
    );
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(1, 'rgba(10, 16, 14, 0.48)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, this.viewW, this.viewH);

    // Damage red screen flash
    if (this.damageFlash > 0) {
      ctx.fillStyle = `rgba(224, 79, 95, ${(this.damageFlash * 0.28).toFixed(3)})`;
      ctx.fillRect(0, 0, this.viewW, this.viewH);
    }
  }

  private drawUnit(ctx: CanvasRenderingContext2D, u: ActorUnit) {
    const def = CHARACTER_MAP[u.id];
    const isLead = u.id === this.activeCharId;
    const isMoving = Math.hypot(u.vx, u.vy) > 12;
    const bob =
      this.phase === 'TITLE_MENU'
        ? Math.sin(u.walkPhase) * 2.5
        : isMoving
        ? Math.abs(Math.sin(u.walkPhase)) * 5.5
        : Math.sin(this.totalTime * 3 + u.walkPhase) * 1.4;
    const tilt = isMoving ? Math.sin(u.walkPhase) * 0.08 : 0;
    const facingLeft = Math.cos(u.aimAngle) < 0;

    // Ground shadow
    ctx.fillStyle = 'rgba(10, 14, 12, 0.45)';
    ctx.beginPath();
    ctx.ellipse(u.x, u.y + 16, 19, 8, 0, 0, Math.PI * 2);
    ctx.fill();

    // Active lead player floor marker ring
    if (isLead && this.phase === 'PLAYING') {
      ctx.strokeStyle = def.accent;
      ctx.globalAlpha = 0.75;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.ellipse(u.x, u.y + 16, 22, 9.5, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;

      if (this.shield > 0) {
        ctx.strokeStyle = 'rgba(133, 200, 255, 0.75)';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(u.x, u.y - 4, 30, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    // Invulnerability blink
    if (isLead && this.invulnTimer > 0 && Math.floor(this.invulnTimer * 18) % 2 === 0) {
      ctx.globalAlpha = 0.55;
    }

    // Draw sprite
    const sp = this.sprites?.characters[u.id];
    if (sp) {
      const targetH = 60;
      const targetW = (sp.normal.width / sp.normal.height) * targetH;
      ctx.save();
      ctx.translate(u.x, u.y - bob);
      ctx.rotate(tilt);
      if (facingLeft) ctx.scale(-1, 1);
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(u.flashTimer > 0 ? sp.flash : sp.normal, -targetW / 2, -targetH + 17, targetW, targetH);
      ctx.restore();
    }

    ctx.globalAlpha = 1;

    // Draw pixel weapon rotated toward aim angle
    if (this.phase !== 'TITLE_MENU') {
      ctx.save();
      ctx.translate(u.x, u.y + 2 - bob * 0.4);
      ctx.rotate(u.aimAngle);
      if (facingLeft) ctx.scale(1, -1);

      const rx = -u.recoil;
      // Dark outline
      ctx.fillStyle = '#18141a';
      ctx.fillRect(6 + rx, -5, 22, 10);
      // Body
      ctx.fillStyle = def.gunColor;
      ctx.fillRect(8 + rx, -3, 18, 6);
      // Barrel tip
      ctx.fillStyle = '#cfd8dc';
      ctx.fillRect(24 + rx, -2, 6, 4);
      // Grip
      ctx.fillStyle = '#3b2c24';
      ctx.fillRect(8 + rx, 3, 5, 5);

      // Muzzle flash
      if (u.muzzleTimer > 0) {
        ctx.fillStyle = '#fff5b8';
        ctx.fillRect(29 + rx, -7, 10, 14);
        ctx.fillStyle = def.bulletColor;
        ctx.fillRect(35 + rx, -4, 8, 8);
      }
      ctx.restore();
    }

    // Small reload progress bar over lead unit when reloading
    if (isLead && this.reloading && this.phase === 'PLAYING') {
      const bw = 42;
      const pct = clamp(this.reloadTimer / this.reloadDuration, 0, 1);
      ctx.fillStyle = 'rgba(18, 24, 22, 0.85)';
      ctx.fillRect(u.x - bw / 2, u.y - 54, bw, 6);
      ctx.fillStyle = '#f5b851';
      ctx.fillRect(u.x - bw / 2 + 1, u.y - 53, (bw - 2) * pct, 4);
    }
  }

  private drawZombie(ctx: CanvasRenderingContext2D, z: Zombie) {
    const sp = this.sprites?.zombies[z.kind];
    if (!sp) return;

    const bob = Math.abs(Math.sin(z.walkPhase)) * (z.kind === 'boss' ? 5 : 3.5);
    const tilt = Math.sin(z.walkPhase) * 0.08;

    // Shadow
    ctx.fillStyle = 'rgba(10, 14, 12, 0.46)';
    ctx.beginPath();
    ctx.ellipse(z.x, z.y + z.radius * 0.72, z.radius * 1.05, z.radius * 0.44, 0, 0, Math.PI * 2);
    ctx.fill();

    // Slow frost aura
    if (z.slowTimer > 0) {
      ctx.strokeStyle = 'rgba(135, 215, 255, 0.75)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(z.x, z.y + z.radius * 0.72, z.radius * 1.15, z.radius * 0.5, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.save();
    ctx.translate(z.x, z.y - bob);
    ctx.rotate(tilt);
    if (z.facingLeft) ctx.scale(-1, 1);
    ctx.imageSmoothingEnabled = false;
    const img = z.flashTimer > 0 ? sp.flash : sp.normal;
    ctx.drawImage(img, -img.width / 2, -img.height + z.radius * 0.9, img.width, img.height);
    ctx.restore();

    // Tiny HP bar when damaged (non-boss; boss has top HUD bar)
    if (z.kind !== 'boss' && z.hp < z.maxHp) {
      const bw = z.kind === 'brute' ? 40 : 28;
      const pct = clamp(z.hp / z.maxHp, 0, 1);
      ctx.fillStyle = 'rgba(18, 22, 20, 0.85)';
      ctx.fillRect(z.x - bw / 2, z.y - sp.normal.height + 4, bw, 4.5);
      ctx.fillStyle = z.slowTimer > 0 ? '#7cd4ff' : '#e04f5f';
      ctx.fillRect(z.x - bw / 2 + 1, z.y - sp.normal.height + 5, (bw - 2) * pct, 2.5);
    }
  }

  private drawPickup(ctx: CanvasRenderingContext2D, p: Pickup) {
    const bob = Math.sin(p.bobPhase) * 4;
    ctx.fillStyle = 'rgba(0,0,0,0.32)';
    ctx.beginPath();
    ctx.ellipse(p.x, p.y + 10, 10, 4.5, 0, 0, Math.PI * 2);
    ctx.fill();

    const py = p.y + bob;
    ctx.save();
    ctx.translate(p.x, py);

    if (p.kind === 'coin') {
      ctx.fillStyle = '#1f1a10';
      ctx.beginPath();
      ctx.arc(0, 0, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#f5b851';
      ctx.beginPath();
      ctx.arc(0, 0, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fff3b0';
      ctx.fillRect(-2, -4, 4, 8);
    } else if (p.kind === 'heal') {
      ctx.fillStyle = '#16211c';
      ctx.fillRect(-10, -9, 20, 18);
      ctx.fillStyle = '#f4efe6';
      ctx.fillRect(-8, -7, 16, 14);
      ctx.fillStyle = '#38c172';
      ctx.fillRect(-2.5, -5, 5, 10);
      ctx.fillRect(-5, -2.5, 10, 5);
    } else if (p.kind === 'rapid') {
      ctx.fillStyle = '#241c10';
      ctx.beginPath();
      ctx.arc(0, 0, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ff9f43';
      ctx.beginPath();
      ctx.arc(0, 0, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fff8c7';
      ctx.fillRect(-2, -5, 4, 10);
      ctx.fillRect(-5, -2, 10, 4);
    } else {
      ctx.fillStyle = '#121d26';
      ctx.beginPath();
      ctx.arc(0, 0, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#5bb5f5';
      ctx.beginPath();
      ctx.arc(0, 0, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#e4f4ff';
      ctx.fillRect(-3, -4, 6, 8);
    }

    ctx.restore();
  }

  private emitHud() {
    const boss = this.zombies.find((z) => z.kind === 'boss');
    this.onHudUpdate({
      phase: this.phase,
      mode: this.mode,
      activeCharId: this.activeCharId,
      squadIds: [...this.squadIds],
      hp: Math.round(this.hp),
      maxHp: Math.round(this.maxHp),
      shield: Math.round(this.shield),
      ammo: this.ammo,
      magSize: this.magSize,
      reloading: this.reloading,
      reloadProgress: this.reloading ? clamp(this.reloadTimer / this.reloadDuration, 0, 1) : 1,
      dashReady: this.dashCooldown <= 0,
      dashProgress:
        this.dashCooldown <= 0
          ? 1
          : clamp(1 - this.dashCooldown / (this.dashMaxCooldown * this.mods.dashCooldownMult), 0, 1),
      rapidFireTimer: this.rapidFireTimer,
      score: this.score,
      highScore: Math.max(this.save.highScore, this.score),
      wave: this.wave,
      highestWave: Math.max(this.save.highestWave, this.wave),
      zombiesRemaining: this.zombies.length + this.zombiesToSpawn.length,
      zombiesTotalInWave: this.zombiesTotalInWave,
      kills: this.kills,
      combo: this.combo,
      comboTimer: this.comboTimer,
      bossName: boss?.bossName ?? null,
      bossHp: boss ? Math.max(0, Math.round(boss.hp)) : 0,
      bossMaxHp: boss ? Math.round(boss.maxHp) : 0,
      upgradeOptions: this.upgradeOptions,
      muted: soundEngine.isMuted(),
      autoFire: this.autoFire,
      waveBannerText: this.waveBannerText,
      newRecord: this.newRecord,
      survivedSeconds: Math.floor(this.survivedSeconds),
      damageFlash: this.damageFlash,
    });
  }
}
