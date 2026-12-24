export type Team = 'red' | 'blue';

export type WeaponId = 'pistol' | 'ak47';

export type RoundPhase = 'waiting' | 'prep' | 'live' | 'round_end' | 'match_end';

export const TEAM_META: Record<
  Team,
  { mlName: string; enName: string; baseLabel: string }
> = {
  red: {
    mlName: 'വടക്കേ തറവാട്',
    enName: 'NORTH TEAM',
    baseLabel: 'Red · North Courtyard',
  },
  blue: {
    mlName: 'തെക്കേ തറവാട്',
    enName: 'SOUTH TEAM',
    baseLabel: 'Blue · South Courtyard',
  },
};

export interface RoundConfig {
  round: number;
  title: string;
  rule: 'pistol' | 'choice' | 'ak47';
  subtitle: string;
  prepSeconds: number;
}

export const ROUND_CONFIGS: RoundConfig[] = [
  { round: 1, title: 'PISTOL ROUND', rule: 'pistol', subtitle: 'Pistol only', prepSeconds: 4 },
  { round: 2, title: 'CHOICE ROUND', rule: 'choice', subtitle: 'Choose Pistol or AK-47', prepSeconds: 6 },
  { round: 3, title: 'AK-47 ROUND', rule: 'ak47', subtitle: 'AK-47 only', prepSeconds: 4 },
  { round: 4, title: 'AK-47 ROUND', rule: 'ak47', subtitle: 'AK-47 only', prepSeconds: 4 },
  { round: 5, title: 'FINAL ROUND', rule: 'ak47', subtitle: 'AK-47 only', prepSeconds: 4 },
];

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface PlayerState {
  id: string;
  name: string;
  team: Team;
  weapon: WeaponId;
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  hp: number;
  maxHp: number;
  kills: number;
  deaths: number;
  alive: boolean;
  moving: boolean;
  sprinting: boolean;
}

export interface KillFeedItem {
  id: string;
  killerId: string;
  killerName: string;
  killerTeam: Team;
  victimId: string;
  victimName: string;
  victimTeam: Team;
  weapon: WeaponId;
  headshot: boolean;
  timestamp: number;
}

export interface MatchSnapshot {
  roomId: string;
  round: number;
  totalRounds: number;
  roundRule: 'pistol' | 'choice' | 'ak47';
  roundTitle: string;
  phase: RoundPhase;
  phaseTimeLeft: number; // seconds left in prep, live, or round_end
  barriersActive: boolean;
  scores: { red: number; blue: number }; // rounds won!
  lastRoundWinner: Team | 'draw' | null;
  winner: Team | 'draw' | null;
  players: PlayerState[];
}

export interface RoomInitPayload {
  playerId: string;
  roomId: string;
  team: Team;
  epoch: number;
  snapshot: MatchSnapshot;
}

export interface SpawnPayload {
  x: number;
  y: number;
  z: number;
  yaw: number;
  weapon: WeaponId;
  epoch: number;
}

export interface ShotEventPayload {
  shooterId: string;
  shooterTeam: Team;
  weapon: WeaponId;
  origin: Vec3;
  endPoint: Vec3;
  hitPlayerId: string | null;
  headshot: boolean;
}

export interface HitConfirmPayload {
  targetId: string;
  damage: number;
  headshot: boolean;
  killed: boolean;
}
