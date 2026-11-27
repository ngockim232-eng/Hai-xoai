export type MangoColorVariant = 'young-green' | 'deep-green' | 'pale-yellow' | 'blush-ripe';

export interface MangoItem {
  id: string;
  slotIndex: number;
  studentName: string;
  x: number;
  y: number;
  stemX: number;
  stemY: number;
  twigTipX: number;
  twigTipY: number;
  branchIndex: number;
  tier: 'low' | 'mid' | 'high';
  scale: number;
  rotation: number;
  swayOffset: number;
  colorVariant: MangoColorVariant;
  treeIndex: number;
  picked: boolean;
  pickedOrder?: number;
}

export interface MainBranchDef {
  id: string;
  startX: number;
  startY: number;
  ctrlX: number;
  ctrlY: number;
  endX: number;
  endY: number;
  baseWidth: number;
  tipWidth: number;
  side: 'left' | 'center' | 'right';
  tier: 'low' | 'mid' | 'high';
}

export interface SecondaryBranchDef {
  id: string;
  parentBranchIndex: number;
  startX: number;
  startY: number;
  ctrlX: number;
  ctrlY: number;
  endX: number;
  endY: number;
  baseWidth: number;
  tipWidth: number;
  tier: 'low' | 'mid' | 'high';
  swayDelay: number;
}

export interface TreeDescriptor {
  index: number;
  trunkX: number;
  groundY: number;
  canopyCenterX: number;
  canopyCenterY: number;
  canopyRadiusX: number;
  canopyRadiusY: number;
  scale: number;
  mainBranches: MainBranchDef[];
  secondaryBranches: SecondaryBranchDef[];
}

export type SceneMode = 'INTRO_READY' | 'INTRO_PLAYING' | 'ORCHARD';

export type CharacterAnimState =
  | 'IDLE'
  | 'WALK'
  | 'RUN'
  | 'TALK'
  | 'LOOK_UP'
  | 'PICK_MANGO'
  | 'CATCH_MANGO'
  | 'SURPRISE'
  | 'CELEBRATE'
  | 'WAVE'
  | 'CLAP';

export type LocomotionMode = 'idle' | 'walk' | 'skip' | 'run';

export type HarvestOutcomeType = 'SUCCESS_BASKET' | 'MISSED_BASKET' | 'STUCK_ON_BRANCH';

export interface HarvestOutcomeProbabilities {
  /** % Hái trúng rổ (thành công) */
  success: number;
  /** % Hái bị rớt ra ngoài (rơi nảy trên cỏ) */
  missedBasket: number;
  /** % Hái không được (xoài dai/kẹt trên cành) */
  stuckOnBranch: number;
}

export type PlaybackSpeed = 1 | 1.5 | 2 | 3;

export interface ClassGroup {
  id: string;
  name: string;
  students: string[];
  absentStudents?: string[];
}

export type QuestionType = 'multiple_choice' | 'true_false' | 'short_answer' | 'fill_blank';

export interface QuizQuestion {
  id: string;
  type: QuestionType;
  prompt: string;
  options?: string[];
  correctIndex?: number;
  correctBool?: boolean;
  answerText?: string;
}

export interface QuestionSet {
  id: string;
  name: string;
  createdAt: number;
  questions: QuizQuestion[];
}

export type FunnyGagType =
  | 'SUCCESS_BASKET'
  | 'MISSED_BASKET'
  | 'STUCK_SWITCH_MANGO'
  | 'FORGOT_BASKET'
  | 'POLE_TOO_LOW'
  | 'BUTTERFLY_SNEEZE'
  | 'JOY_JUMP'
  | 'HIDE_MANGO'
  | 'MAGIC_GLOW';

export type HarvestPhase =
  | 'IDLE'
  | 'BOY_CHOOSING'
  | 'LOOKING'
  | 'GAG_FORGOT_BASKET'
  | 'POSITIONING'
  | 'GAG_POLE_LOW'
  | 'GAG_SNEEZE'
  | 'RAISING_POLE'
  | 'HOOKING_TWISTING'
  | 'GAG_STUCK_SWITCH'
  | 'GAG_MISSED_BASKET'
  | 'DROPPING_TO_POUCH'
  | 'LOWERING_TO_BASKET'
  | 'JOY_JUMP'
  | 'GIRL_PICKS_FROM_BASKET'
  | 'GAG_HIDE_MANGO'
  | 'CELEBRATING_REVEAL';

export type RoundStatus = 'PLAYING' | 'REVEAL' | 'FINISHED' | 'ENDED_SUMMARY';

export interface CalledRecord {
  mangoId: string;
  studentName: string;
  order: number;
  colorVariant: MangoColorVariant;
  batchId: number;
  timestamp: number;
}

export interface CustomMedia {
  backgroundDataUrl: string | null;
  boyAvatarDataUrl: string | null;
  girlAvatarDataUrl: string | null;
  pluckSoundDataUrl: string | null;
  celebrateSoundDataUrl: string | null;
}

export interface FallingLeaf {
  id: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  rotation: number;
  vRot: number;
  size: number;
  color: string;
  life: number;
  maxLife: number;
}

export interface LawnImpactParticle {
  id: string;
  kind: 'grass' | 'dust';
  x: number;
  y: number;
  vx: number;
  vy: number;
  rotation: number;
  vRot: number;
  size: number;
  color: string;
  life: number;
  maxLife: number;
}

export type ChibiExpression =
  | 'happy'
  | 'excited'
  | 'surprised'
  | 'talking'
  | 'focused'
  | 'laughing'
  | 'confused'
  | 'sneezing'
  | 'cheeky';

export interface BoyChibiState {
  animState: CharacterAnimState;
  x: number;
  yOffset: number;
  facing: 1 | -1;
  facingViewer: boolean;
  walkCycle: number;
  locomotion: LocomotionMode;
  isTalking: boolean;
  isClapping: boolean;
  bothHandsUp: boolean;
  pointingForward: boolean;
  pointingAtSaltJar: boolean;
  handOnForeheadShade: boolean;
  kneeSquash: number;
  bendingDown: number;
  nodAmount: number;
  expression: ChibiExpression;
  headLookTarget: { x: number; y: number } | null;
  headTiltExtra: number;
  wearingBackpack: boolean;
  holdingSaltJar: boolean;
  showingSaltJar: boolean;
  wavingHand: boolean;
  holdingPole: boolean;
  poleTip: { x: number; y: number } | null;
  poleTwistDeg: number;
  mangoInPouch: boolean;
  pouchSquash: number;
  speechText: string | null;
}

export interface GirlChibiState {
  animState: CharacterAnimState;
  x: number;
  yOffset: number;
  facing: 1 | -1;
  facingViewer: boolean;
  walkCycle: number;
  locomotion: LocomotionMode;
  isTalking: boolean;
  isClapping: boolean;
  wavingHand: boolean;
  holdingStraps: boolean;
  handsNearCheeks: boolean;
  pointingForward: boolean;
  expression: ChibiExpression;
  headLookTarget: { x: number; y: number } | null;
  headTiltExtra: number;
  nodAmount: number;
  wearingBackpack: boolean;
  carryingBasket: boolean;
  basketBounce: number;
  bendingDown: number;
  pointingUp: boolean;
  hidingMangoBehindBack: boolean;
  holdingMangoBothHands: boolean;
  holdingMangoUp: boolean;
  holdingMangoGlow: boolean;
  holdingBasketUp: boolean;
  speechText: string | null;
}

export interface SceneVisualState {
  boy: BoyChibiState;
  girl: GirlChibiState;
  phase: HarvestPhase;
  activeGag: FunnyGagType | null;
  targetMango: MangoItem | null;
  fallingMangoPos: { x: number; y: number; rotation: number } | null;
  canopyShakePos: { x: number; y: number; intensity: number } | null;
  basketPos: { x: number; y: number; visible: boolean };
  boyBackpackGroundPos: { x: number; y: number; visible: boolean };
  girlBackpackGroundPos: { x: number; y: number; visible: boolean };
  poleOnGroundPos: { x: number; y: number; visible: boolean };
  sneezeButterflyPos: { x: number; y: number } | null;
  introTransitionAlpha: number;
}
