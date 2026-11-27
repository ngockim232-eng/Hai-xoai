import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Check,
  ChevronDown,
  FastForward,
  Flag,
  FolderPlus,
  Gauge,
  GraduationCap,
  ListChecks,
  Maximize2,
  Minimize2,
  Music,
  Play,
  RefreshCw,
  RotateCcw,
  Sparkles,
  UserCheck,
  Users,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { CalledListModal } from './components/CalledListModal';
import { CelebrationConfetti } from './components/CelebrationConfetti';
import { MangoFruitSvg } from './components/MangoFruitSvg';
import { MangoTreeSvg } from './components/MangoTreeSvg';
import { OrchardAmbientSvg } from './components/OrchardAmbientSvg';
import {
  loadSavedActiveSetId,
  loadSavedQuestionSets,
  QuestionBankModal,
  STORAGE_ACTIVE_SET_KEY,
  STORAGE_QUESTION_SETS_KEY,
} from './components/QuestionBankModal';
import { RevealModal } from './components/RevealModal';
import { BoyCharacter, GirlCharacter, TayNinhSaltJarSvg } from './components/StudentChibiRigs';
import { StudentListModal, StudentModalTab } from './components/StudentListModal';
import {
  BoyChibiState,
  CalledRecord,
  ClassGroup,
  CustomMedia,
  FallingLeaf,
  FunnyGagType,
  GirlChibiState,
  HarvestOutcomeProbabilities,
  HarvestOutcomeType,
  HarvestPhase,
  LawnImpactParticle,
  MangoItem,
  PlaybackSpeed,
  QuestionSet,
  QuizQuestion,
  RoundStatus,
  SceneMode,
  SceneVisualState,
  TreeDescriptor,
} from './types/game';
import { DEFAULT_STUDENTS_25, fisherYatesShuffle, getPresetStudentList, pickRandomItem } from './utils/random';
import { soundEngine } from './utils/sound';
import { generateMangoRound, GROUND_Y, SCENE_HEIGHT, SCENE_WIDTH } from './utils/treeLayout';

const SCHOOLYARD_BACKDROP_SRC = '/src/assets/images/schoolyard_morning_backdrop_1795528918322.jpg';
const ORCHARD_BACKDROP_SRC = '/src/assets/images/orchard_garden_backdrop_1795527185937.jpg';

const STORAGE_STUDENTS_KEY = 'xoai_xanh_students_v1';
const STORAGE_CLASSES_KEY = 'xoai_xanh_classes_v1';
const STORAGE_ACTIVE_CLASS_KEY = 'xoai_xanh_active_class_v1';
const STORAGE_MEDIA_KEY = 'xoai_xanh_media_v1';
const STORAGE_BGM_KEY = 'xoai_xanh_bgm_v1';

function loadSavedBgmEnabled(): boolean {
  try {
    const raw = window.localStorage.getItem(STORAGE_BGM_KEY);
    if (raw === 'false') return false;
  } catch {
    // ignore
  }
  return true;
}

function getPresentStudentsForClass(cls: ClassGroup | undefined): string[] {
  if (!cls) return [...DEFAULT_STUDENTS_25];
  const absentSet = new Set(cls.absentStudents ?? []);
  return cls.students.filter((name) => !absentSet.has(name));
}

const LEAF_COLORS = ['#2E8B2B', '#4BB826', '#6FD137', '#9EE855', '#B7EE6A'];
const GRASS_BURST_COLORS = ['#56B92A', '#7FE046', '#3A9422', '#A8EE5E'];
const DUST_BURST_COLORS = ['#EFE3C4', '#DECFA8', '#F6EED8', '#CEBC94'];

const DEFAULT_HARVEST_PROBS: HarvestOutcomeProbabilities = {
  success: 55,
  missedBasket: 25,
  stuckOnBranch: 20,
};

const PLAYBACK_SPEED_OPTIONS: ReadonlyArray<{ value: PlaybackSpeed; label: string }> = [
  { value: 1, label: '1x · Bình thường' },
  { value: 1.5, label: '1.5x · Nhanh vừa' },
  { value: 2, label: '2x · Nhanh' },
  { value: 3, label: '3x · Rất nhanh' },
];

function loadSavedClasses(): ClassGroup[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_CLASSES_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed as ClassGroup[];
      }
    }
  } catch {
    // ignore storage errors
  }
  const initialStudents = loadSavedStudents();
  return [
    { id: 'class-6a', name: 'Lớp 6A', students: initialStudents },
    { id: 'class-6b', name: 'Lớp 6B', students: getPresetStudentList(30) },
  ];
}

function loadSavedActiveClassId(classes: ClassGroup[]): string {
  try {
    const saved = window.localStorage.getItem(STORAGE_ACTIVE_CLASS_KEY);
    if (saved && classes.some((c) => c.id === saved)) return saved;
  } catch {
    // ignore
  }
  return classes[0]?.id ?? 'class-6a';
}

/**
 * Weighted randomized 3-outcome probability roller for mango harvesting:
 * 1. SUCCESS_BASKET   -> Hái trúng rổ (thành công)
 * 2. MISSED_BASKET    -> Hái bị rớt ra ngoài (rơi nảy trên bãi cỏ)
 * 3. STUCK_ON_BRANCH  -> Hái không được (xoài dai/kẹt trên cành -> đổi quả khác)
 */
function rollHarvestOutcome(
  probs: HarvestOutcomeProbabilities,
  canSwitchMango: boolean,
  recentHistory: HarvestOutcomeType[]
): HarvestOutcomeType {
  const wSuccess = Math.max(0, probs.success);
  const wMissed = Math.max(0, probs.missedBasket);
  const wStuck = canSwitchMango ? Math.max(0, probs.stuckOnBranch) : 0;

  const total = wSuccess + wMissed + wStuck;
  if (total <= 0) {
    return 'SUCCESS_BASKET';
  }

  // Gentle anti-triple-repeat fairness if more than one outcome has positive weight
  const positiveCount = [wSuccess, wMissed, wStuck].filter((w) => w > 0).length;
  const lastTwoSame =
    positiveCount > 1 &&
    recentHistory.length >= 2 &&
    recentHistory[recentHistory.length - 1] === recentHistory[recentHistory.length - 2];
  const repeatedType = lastTwoSame ? recentHistory[recentHistory.length - 1] : null;

  const adjSuccess = repeatedType === 'SUCCESS_BASKET' ? wSuccess * 0.45 : wSuccess;
  const adjMissed = repeatedType === 'MISSED_BASKET' ? wMissed * 0.45 : wMissed;
  const adjStuck = repeatedType === 'STUCK_ON_BRANCH' ? wStuck * 0.45 : wStuck;
  const adjTotal = adjSuccess + adjMissed + adjStuck;

  const r = Math.random() * adjTotal;
  if (r < adjSuccess) return 'SUCCESS_BASKET';
  if (r < adjSuccess + adjMissed) return 'MISSED_BASKET';
  return 'STUCK_ON_BRANCH';
}

function pushOutOfTrunks(x: number, preferDir: 1 | -1, trees: TreeDescriptor[]): number {
  let out = Math.max(175, Math.min(1425, x));
  for (const tree of trees) {
    const dist = out - tree.trunkX;
    if (Math.abs(dist) < 114) {
      const dir = dist === 0 ? preferDir : dist > 0 ? 1 : -1;
      out = tree.trunkX + dir * 116;
    }
  }
  return Math.max(175, Math.min(1425, out));
}

function computeHarvestPositions(
  target: MangoItem,
  boyCurrentX: number,
  girlCurrentX: number,
  trees: TreeDescriptor[]
) {
  const boyOnLeft = target.stemX > 380;
  let boyTargetX = pushOutOfTrunks(
    target.stemX + (boyOnLeft ? -122 : 122),
    boyOnLeft ? -1 : 1,
    trees
  );
  let girlTargetX = pushOutOfTrunks(
    target.stemX + (boyOnLeft ? 128 : -128),
    boyOnLeft ? 1 : -1,
    trees
  );

  // Guarantee characters never overlap each other (min 172px center-to-center distance)
  if (Math.abs(girlTargetX - boyTargetX) < 172) {
    const dir: 1 | -1 = girlTargetX >= boyTargetX ? 1 : -1;
    girlTargetX = pushOutOfTrunks(boyTargetX + dir * 182, dir, trees);
    if (Math.abs(girlTargetX - boyTargetX) < 172) {
      boyTargetX = pushOutOfTrunks(girlTargetX - dir * 182, -dir as 1 | -1, trees);
    }
  }

  const basketDir: 1 | -1 = boyTargetX < girlTargetX ? -1 : 1;
  const basketTargetX = Math.max(
    200,
    Math.min(1400, girlTargetX + basketDir * 56)
  );
  const maxDist = Math.max(
    Math.abs(boyTargetX - boyCurrentX),
    Math.abs(girlTargetX - girlCurrentX)
  );
  const moveDuration = Math.max(0.28, Math.min(0.68, maxDist / 540));
  return { boyTargetX, basketTargetX, girlTargetX, moveDuration };
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function easeInOut(t: number): number {
  return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
}

function loadSavedStudents(): string[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_STUDENTS_KEY);
    if (!raw) return [...DEFAULT_STUDENTS_25];
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length > 0 && parsed.every((s) => typeof s === 'string')) {
      return parsed;
    }
  } catch {
    // ignore storage errors
  }
  return [...DEFAULT_STUDENTS_25];
}

function loadSavedMedia(): CustomMedia {
  try {
    const raw = window.localStorage.getItem(STORAGE_MEDIA_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        backgroundDataUrl: typeof parsed.backgroundDataUrl === 'string' ? parsed.backgroundDataUrl : null,
        boyAvatarDataUrl: typeof parsed.boyAvatarDataUrl === 'string' ? parsed.boyAvatarDataUrl : null,
        girlAvatarDataUrl: typeof parsed.girlAvatarDataUrl === 'string' ? parsed.girlAvatarDataUrl : null,
        pluckSoundDataUrl: typeof parsed.pluckSoundDataUrl === 'string' ? parsed.pluckSoundDataUrl : null,
        celebrateSoundDataUrl:
          typeof parsed.celebrateSoundDataUrl === 'string' ? parsed.celebrateSoundDataUrl : null,
      };
    }
  } catch {
    // ignore storage errors
  }
  return {
    backgroundDataUrl: null,
    boyAvatarDataUrl: null,
    girlAvatarDataUrl: null,
    pluckSoundDataUrl: null,
    celebrateSoundDataUrl: null,
  };
}

function makeIntroReadyState(enteringFromSides = false): SceneVisualState {
  const boyStartX = enteringFromSides ? 150 : 475;
  const girlStartX = enteringFromSides ? 960 : 1125;
  const boy: BoyChibiState = {
    animState: 'IDLE',
    x: boyStartX,
    yOffset: 0,
    facing: 1,
    facingViewer: false,
    walkCycle: 0,
    locomotion: 'idle',
    isTalking: false,
    isClapping: false,
    bothHandsUp: false,
    pointingForward: false,
    pointingAtSaltJar: !enteringFromSides,
    handOnForeheadShade: false,
    kneeSquash: 0,
    bendingDown: 0,
    nodAmount: 0,
    expression: 'excited',
    headLookTarget: { x: girlStartX, y: GROUND_Y - 120 },
    headTiltExtra: 0,
    wearingBackpack: true,
    holdingSaltJar: !enteringFromSides,
    showingSaltJar: !enteringFromSides,
    wavingHand: false,
    holdingPole: false,
    poleTip: null,
    poleTwistDeg: 0,
    mangoInPouch: false,
    pouchSquash: 0,
    speechText: null,
  };
  const girl: GirlChibiState = {
    animState: 'IDLE',
    x: girlStartX,
    yOffset: 0,
    facing: -1,
    facingViewer: false,
    walkCycle: 1.4, // phase offset so footsteps never sync robotically
    locomotion: 'idle',
    isTalking: false,
    isClapping: false,
    wavingHand: !enteringFromSides,
    holdingStraps: enteringFromSides,
    handsNearCheeks: false,
    pointingForward: false,
    expression: 'happy',
    headLookTarget: enteringFromSides ? null : { x: boyStartX, y: GROUND_Y - 120 },
    headTiltExtra: 0,
    nodAmount: 0,
    wearingBackpack: true,
    carryingBasket: false,
    basketBounce: 0,
    bendingDown: 0,
    pointingUp: false,
    hidingMangoBehindBack: false,
    holdingMangoBothHands: false,
    holdingMangoUp: false,
    holdingMangoGlow: false,
    holdingBasketUp: false,
    speechText: null,
  };
  return {
    boy,
    girl,
    phase: 'IDLE',
    activeGag: null,
    targetMango: null,
    fallingMangoPos: null,
    canopyShakePos: null,
    basketPos: { x: 930, y: GROUND_Y + 6, visible: false },
    boyBackpackGroundPos: { x: 350, y: GROUND_Y - 2, visible: false },
    girlBackpackGroundPos: { x: 1090, y: GROUND_Y - 2, visible: false },
    poleOnGroundPos: { x: 490, y: GROUND_Y - 4, visible: false },
    sneezeButterflyPos: null,
    introTransitionAlpha: 0,
  };
}

/**
 * Orchard ready stance: Both students keep wearing their cute backpacks;
 * Boy holds the bamboo harvesting pole and Girl stands ready with the basket!
 */
function makeOrchardIdleState(twoTrees: boolean): SceneVisualState {
  const boyX = twoTrees ? 680 : 480;
  const girlX = twoTrees ? 920 : 965;
  const basketX = twoTrees ? 810 : 880;
  const boyPackX = twoTrees ? 570 : 350;
  const girlPackX = twoTrees ? 1030 : 1085;
  return {
    boy: {
      animState: 'IDLE',
      x: boyX,
      yOffset: 0,
      facing: 1,
      facingViewer: false,
      walkCycle: 0,
      locomotion: 'idle',
      isTalking: false,
      isClapping: false,
      bothHandsUp: false,
      pointingForward: false,
      pointingAtSaltJar: false,
      handOnForeheadShade: false,
      kneeSquash: 0,
      bendingDown: 0,
      nodAmount: 0,
      expression: 'happy',
      headLookTarget: null,
      headTiltExtra: 0,
      wearingBackpack: true,
      holdingSaltJar: false,
      showingSaltJar: false,
      wavingHand: false,
      holdingPole: true,
      poleTip: null,
      poleTwistDeg: 0,
      mangoInPouch: false,
      pouchSquash: 0,
      speechText: null,
    },
    girl: {
      animState: 'IDLE',
      x: girlX,
      yOffset: 0,
      facing: -1,
      facingViewer: false,
      walkCycle: 1.4,
      locomotion: 'idle',
      isTalking: false,
      isClapping: false,
      wavingHand: false,
      holdingStraps: false,
      handsNearCheeks: false,
      pointingForward: false,
      expression: 'happy',
      headLookTarget: null,
      headTiltExtra: 0,
      nodAmount: 0,
      wearingBackpack: true,
      carryingBasket: false,
      basketBounce: 0,
      bendingDown: 0,
      pointingUp: false,
      hidingMangoBehindBack: false,
      holdingMangoBothHands: false,
      holdingMangoUp: false,
      holdingMangoGlow: false,
      holdingBasketUp: false,
      speechText: null,
    },
    phase: 'IDLE',
    activeGag: null,
    targetMango: null,
    fallingMangoPos: null,
    canopyShakePos: null,
    basketPos: { x: basketX, y: GROUND_Y + 6, visible: true },
    boyBackpackGroundPos: { x: boyPackX, y: GROUND_Y - 2, visible: false },
    girlBackpackGroundPos: { x: girlPackX, y: GROUND_Y - 2, visible: false },
    poleOnGroundPos: { x: boyX + 35, y: GROUND_Y - 4, visible: false },
    sneezeButterflyPos: null,
    introTransitionAlpha: 0,
  };
}

interface IntroRuntime {
  active: boolean;
  elapsed: number;
  boySpoke: boolean;
  girlSurprised: boolean;
  girlSpoke: boolean;
  runLaughed: boolean;
  enteredOrchard: boolean;
  orchardGirlSpoke: boolean;
  orchardBoySpoke: boolean;
  polePickedSound: boolean;
  lastStepBoy: number;
  lastStepGirl: number;
}

interface HarvestRuntime {
  active: boolean;
  autoChoose: boolean;
  scanCandidates: MangoItem[];
  lastScanIdx: number;
  leadMango: MangoItem | null;
  batchMangoes: MangoItem[];
  fallbackMango: MangoItem | null;
  fallbackBatchMangoes: MangoItem[];
  hasSwitchedMango: boolean;
  gag: FunnyGagType;
  phase: HarvestPhase;
  phaseElapsed: number;
  boyStartX: number;
  boyTargetX: number;
  girlStartX: number;
  girlTargetX: number;
  basketTargetX: number;
  moveDuration: number;
  lastStepIndex: number;
  dropY: number;
  dropVy: number;
  dropRot: number;
  popPlayed: boolean;
  gigglePlayed: boolean;
  sneezePlayed: boolean;
  glowPlayed: boolean;
  stuckBoingPlayed: boolean;
  switchGirlSpoke: boolean;
  switchBoySpoke: boolean;
  missedDir: 1 | -1;
  missedLandX: number;
  missedGirlStartX: number;
  missedBounce1Played: boolean;
  missedBounce2Played: boolean;
  missedPickupPlayed: boolean;
}

export default function App() {
  const [classes, setClasses] = useState<ClassGroup[]>(() => loadSavedClasses());
  const [activeClassId, setActiveClassId] = useState<string>(() =>
    loadSavedActiveClassId(loadSavedClasses())
  );
  const activeClass = useMemo(
    () => classes.find((c) => c.id === activeClassId) || classes[0],
    [classes, activeClassId]
  );
  const students = activeClass?.students ?? DEFAULT_STUDENTS_25;
  const absentStudents = useMemo(
    () => (activeClass?.absentStudents ?? []).filter((name) => students.includes(name)),
    [activeClass, students]
  );
  const presentStudents = useMemo(() => {
    const absentSet = new Set(absentStudents);
    return students.filter((name) => !absentSet.has(name));
  }, [students, absentStudents]);

  const [trees, setTrees] = useState<TreeDescriptor[]>([]);
  const [mangoes, setMangoes] = useState<MangoItem[]>([]);
  const [calledRecords, setCalledRecords] = useState<CalledRecord[]>([]);

  const [sceneMode, setSceneMode] = useState<SceneMode>('INTRO_READY');
  const [isStoryPlaying, setIsStoryPlaying] = useState<boolean>(false);
  const [roundStatus, setRoundStatus] = useState<RoundStatus>('PLAYING');
  const [pickCount, setPickCount] = useState<number>(1);
  const [pickCountDraft, setPickCountDraft] = useState<string>('1');
  const [revealedBatch, setRevealedBatch] = useState<MangoItem[]>([]);

  const [soundEnabled, setSoundEnabled] = useState<boolean>(true);
  const [bgmEnabled, setBgmEnabled] = useState<boolean>(() => loadSavedBgmEnabled());
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const [isListModalOpen, setIsListModalOpen] = useState<boolean>(false);
  const [listModalInitialTab, setListModalInitialTab] = useState<StudentModalTab>('students');
  const [isCalledModalOpen, setIsCalledModalOpen] = useState<boolean>(false);
  const [isQuestionBankOpen, setIsQuestionBankOpen] = useState<boolean>(false);
  const [isSpeedMenuOpen, setIsSpeedMenuOpen] = useState<boolean>(false);
  const [isClassMenuOpen, setIsClassMenuOpen] = useState<boolean>(false);
  const [isQuestionSetMenuOpen, setIsQuestionSetMenuOpen] = useState<boolean>(false);
  const [playbackSpeed, setPlaybackSpeed] = useState<PlaybackSpeed>(1);
  const playbackSpeedRef = useRef<PlaybackSpeed>(1);
  const outcomeHistoryRef = useRef<HarvestOutcomeType[]>([]);

  const [questionSets, setQuestionSets] = useState<QuestionSet[]>(() => loadSavedQuestionSets());
  const [activeQuestionSetId, setActiveQuestionSetId] = useState<string>(() =>
    loadSavedActiveSetId(loadSavedQuestionSets())
  );
  const [currentQuestion, setCurrentQuestion] = useState<QuizQuestion | null>(null);
  const usedQuestionIdsRef = useRef<Set<string>>(new Set());

  const [customMedia, setCustomMedia] = useState<CustomMedia>(() => loadSavedMedia());
  const [bgError, setBgError] = useState<boolean>(false);

  const [timeSec, setTimeSec] = useState<number>(0);
  const [fallingLeaves, setFallingLeaves] = useState<FallingLeaf[]>([]);
  const leavesRef = useRef<FallingLeaf[]>([]);
  const leafShakeTimerRef = useRef<number>(0);
  const lastHoverLeafRef = useRef<number>(0);
  const [lawnParticles, setLawnParticles] = useState<LawnImpactParticle[]>([]);
  const lawnParticlesRef = useRef<LawnImpactParticle[]>([]);

  const [visual, setVisual] = useState<SceneVisualState>(() => makeIntroReadyState());
  const visualRef = useRef<SceneVisualState>(visual);

  const batchCounterRef = useRef<number>(1);
  const stageRef = useRef<HTMLDivElement>(null);

  const introRef = useRef<IntroRuntime>({
    active: false,
    elapsed: 0,
    boySpoke: false,
    girlSurprised: false,
    girlSpoke: false,
    runLaughed: false,
    enteredOrchard: false,
    orchardGirlSpoke: false,
    orchardBoySpoke: false,
    polePickedSound: false,
    lastStepBoy: 0,
    lastStepGirl: 0,
  });

  const harvestRef = useRef<HarvestRuntime>({
    active: false,
    autoChoose: false,
    scanCandidates: [],
    lastScanIdx: -1,
    leadMango: null,
    batchMangoes: [],
    fallbackMango: null,
    fallbackBatchMangoes: [],
    hasSwitchedMango: false,
    gag: 'STUCK_SWITCH_MANGO',
    phase: 'IDLE',
    phaseElapsed: 0,
    boyStartX: 480,
    boyTargetX: 480,
    girlStartX: 960,
    girlTargetX: 960,
    basketTargetX: 880,
    moveDuration: 0.7,
    lastStepIndex: 0,
    dropY: 0,
    dropVy: 0,
    dropRot: 0,
    popPlayed: false,
    gigglePlayed: false,
    sneezePlayed: false,
    glowPlayed: false,
    stuckBoingPlayed: false,
    switchGirlSpoke: false,
    switchBoySpoke: false,
    missedDir: 1,
    missedLandX: 960,
    missedGirlStartX: 960,
    missedBounce1Played: false,
    missedBounce2Played: false,
    missedPickupPlayed: false,
  });

  useEffect(() => {
    soundEngine.setEnabled(soundEnabled);
  }, [soundEnabled]);

  useEffect(() => {
    soundEngine.setBgmEnabled(bgmEnabled);
    try {
      window.localStorage.setItem(STORAGE_BGM_KEY, String(bgmEnabled));
    } catch {
      // ignore
    }
  }, [bgmEnabled]);

  useEffect(() => {
    const unlockBgm = () => {
      soundEngine.unlockAndMaybeStartBgm();
    };
    window.addEventListener('pointerdown', unlockBgm, { passive: true });
    window.addEventListener('keydown', unlockBgm, { passive: true });
    return () => {
      window.removeEventListener('pointerdown', unlockBgm);
      window.removeEventListener('keydown', unlockBgm);
      soundEngine.stopBgm();
    };
  }, []);

  useEffect(() => {
    soundEngine.setCustomAudio(
      customMedia.pluckSoundDataUrl,
      customMedia.celebrateSoundDataUrl
    );
  }, [customMedia]);

  useEffect(() => {
    const onFs = () => setIsFullscreen(Boolean(document.fullscreenElement));
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsSpeedMenuOpen(false);
        setIsClassMenuOpen(false);
        setIsQuestionSetMenuOpen(false);
        if (!document.fullscreenElement) {
          setIsFullscreen(false);
        }
      }
    };
    const onDocClick = () => {
      setIsSpeedMenuOpen(false);
      setIsClassMenuOpen(false);
      setIsQuestionSetMenuOpen(false);
    };
    document.addEventListener('fullscreenchange', onFs);
    window.addEventListener('keydown', onKey);
    window.addEventListener('click', onDocClick);
    return () => {
      document.removeEventListener('fullscreenchange', onFs);
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('click', onDocClick);
    };
  }, []);

  useEffect(() => {
    playbackSpeedRef.current = playbackSpeed;
  }, [playbackSpeed]);

  useEffect(() => {
    setPickCountDraft(String(pickCount));
  }, [pickCount]);

  const activeQuestionSet = useMemo(
    () => questionSets.find((s) => s.id === activeQuestionSetId) || questionSets[0] || null,
    [questionSets, activeQuestionSetId]
  );

  const drawQuestionFromSet = useCallback(
    (targetSet: QuestionSet | null, avoidId?: string): QuizQuestion | null => {
      if (!targetSet || targetSet.questions.length === 0) {
        setCurrentQuestion(null);
        return null;
      }
      const allQs = targetSet.questions;
      let pool = allQs.filter((q) => !usedQuestionIdsRef.current.has(q.id) && q.id !== avoidId);
      if (pool.length === 0) {
        usedQuestionIdsRef.current.clear();
        pool = allQs.filter((q) => q.id !== avoidId);
        if (pool.length === 0) pool = allQs;
      }
      const picked = pickRandomItem(pool);
      usedQuestionIdsRef.current.add(picked.id);
      setCurrentQuestion(picked);
      return picked;
    },
    []
  );

  const drawNextQuestion = useCallback(
    (avoidId?: string): QuizQuestion | null => drawQuestionFromSet(activeQuestionSet, avoidId),
    [activeQuestionSet, drawQuestionFromSet]
  );

  const handleUpdateQuestionSets = useCallback(
    (nextSets: QuestionSet[], nextActiveId?: string) => {
      setQuestionSets(nextSets);
      try {
        window.localStorage.setItem(STORAGE_QUESTION_SETS_KEY, JSON.stringify(nextSets));
      } catch {
        // ignore
      }
      if (nextActiveId !== undefined) {
        setActiveQuestionSetId(nextActiveId);
        usedQuestionIdsRef.current.clear();
        try {
          window.localStorage.setItem(STORAGE_ACTIVE_SET_KEY, nextActiveId);
        } catch {
          // ignore
        }
      }
    },
    []
  );

  const handleSelectActiveQuestionSet = useCallback(
    (setId: string) => {
      setActiveQuestionSetId(setId);
      usedQuestionIdsRef.current.clear();
      try {
        window.localStorage.setItem(STORAGE_ACTIVE_SET_KEY, setId);
      } catch {
        // ignore
      }
      if (roundStatus === 'REVEAL') {
        const nextSet = questionSets.find((s) => s.id === setId) || null;
        drawQuestionFromSet(nextSet);
      }
    },
    [drawQuestionFromSet, questionSets, roundStatus]
  );

  const drawNextHarvestGag = useCallback((canSwitchMango: boolean): FunnyGagType => {
    const outcome = rollHarvestOutcome(
      DEFAULT_HARVEST_PROBS,
      canSwitchMango,
      outcomeHistoryRef.current
    );
    outcomeHistoryRef.current = [...outcomeHistoryRef.current.slice(-5), outcome];
    if (outcome === 'MISSED_BASKET') return 'MISSED_BASKET';
    if (outcome === 'STUCK_ON_BRANCH') return 'STUCK_SWITCH_MANGO';
    return 'SUCCESS_BASKET';
  }, []);

  const setOrchardIdle = useCallback((twoTrees: boolean) => {
    harvestRef.current.active = false;
    harvestRef.current.leadMango = null;
    harvestRef.current.phase = 'IDLE';
    const next = makeOrchardIdleState(twoTrees);
    visualRef.current = next;
    setVisual(next);
  }, []);

  const buildNewRound = useCallback(
    (studentList: string[], goToOrchard = true) => {
      const { trees: nextTrees, mangoes: nextMangoes } = generateMangoRound(studentList);
      setTrees(nextTrees);
      setMangoes(nextMangoes);
      setCalledRecords([]);
      setRevealedBatch([]);
      setRoundStatus('PLAYING');
      leavesRef.current = [];
      setFallingLeaves([]);
      lawnParticlesRef.current = [];
      setLawnParticles([]);
      introRef.current.active = false;
      setIsStoryPlaying(false);
      if (goToOrchard) {
        setSceneMode('ORCHARD');
        setOrchardIdle(nextTrees.length > 1);
      } else {
        setSceneMode('INTRO_READY');
        const introState = makeIntroReadyState();
        visualRef.current = introState;
        setVisual(introState);
      }
    },
    [setOrchardIdle]
  );

  useEffect(() => {
    buildNewRound(presentStudents, false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const spawnCanopyLeaves = useCallback((ox: number, oy: number, count = 11) => {
    const now = Date.now();
    const burst: FallingLeaf[] = Array.from({ length: count }, (_, idx) => ({
      id: `leaf-${now}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
      x: ox + (Math.random() - 0.5) * 118,
      y: oy + (Math.random() - 0.5) * 56,
      vx: (Math.random() - 0.5) * 105,
      vy: -12 + Math.random() * 58,
      rotation: Math.random() * 360,
      vRot: (Math.random() - 0.5) * 230,
      size: 0.78 + Math.random() * 0.52,
      color: LEAF_COLORS[Math.floor(Math.random() * LEAF_COLORS.length)],
      life: 0,
      maxLife: 2.1 + Math.random() * 1.25,
    }));
    leavesRef.current = [...leavesRef.current.slice(-48), ...burst];
  }, []);

  const handleHoverMango = useCallback(
    (mango: MangoItem) => {
      const now = performance.now();
      if (now - lastHoverLeafRef.current < 220) return;
      lastHoverLeafRef.current = now;
      spawnCanopyLeaves(mango.stemX, mango.stemY, 3);
    },
    [spawnCanopyLeaves]
  );

  const spawnLawnImpactBurst = useCallback((ox: number, oy: number, intensity = 1) => {
    const now = Date.now();
    const grassCount = Math.max(4, Math.round(7 * intensity));
    const dustCount = Math.max(3, Math.round(6 * intensity));

    const grassBlades: LawnImpactParticle[] = Array.from({ length: grassCount }, (_, idx) => {
      const spread = (idx / Math.max(1, grassCount - 1) - 0.5) * 2;
      const vx = (spread * 95 + (Math.random() - 0.5) * 38) * intensity;
      const vy = -(78 + Math.random() * 68) * intensity;
      return {
        id: `grass-${now}-${idx}-${Math.random()}`,
        kind: 'grass',
        x: ox + (Math.random() - 0.5) * 16,
        y: oy + (Math.random() - 0.5) * 5,
        vx,
        vy,
        rotation: spread * 38 + (Math.random() - 0.5) * 40,
        vRot: (spread >= 0 ? 1 : -1) * (150 + Math.random() * 190),
        size: (0.72 + Math.random() * 0.46) * (0.82 + intensity * 0.2),
        color: GRASS_BURST_COLORS[idx % GRASS_BURST_COLORS.length],
        life: 0,
        maxLife: 0.56 + Math.random() * 0.26,
      };
    });

    const dustPuffs: LawnImpactParticle[] = Array.from({ length: dustCount }, (_, idx) => {
      const side = idx % 2 === 0 ? -1 : 1;
      const vx = side * (26 + Math.random() * 58) * intensity;
      const vy = -(18 + Math.random() * 34) * intensity;
      return {
        id: `dust-${now}-${idx}-${Math.random()}`,
        kind: 'dust',
        x: ox + side * (4 + Math.random() * 12),
        y: oy + 2 + (Math.random() - 0.5) * 5,
        vx,
        vy,
        rotation: 0,
        vRot: 0,
        size: (4.6 + Math.random() * 4.4) * (0.75 + intensity * 0.28),
        color: DUST_BURST_COLORS[idx % DUST_BURST_COLORS.length],
        life: 0,
        maxLife: 0.48 + Math.random() * 0.28,
      };
    });

    lawnParticlesRef.current = [...lawnParticlesRef.current, ...dustPuffs, ...grassBlades];
  }, []);

  const enterOrchardDirect = useCallback(() => {
    introRef.current.active = false;
    setIsStoryPlaying(false);
    setSceneMode('ORCHARD');
    setOrchardIdle(trees.length > 1);
    soundEngine.playBirdChirp();
  }, [setOrchardIdle, trees.length]);

  const handleStartIntro = useCallback(() => {
    if (harvestRef.current.active) return;
    setRoundStatus('PLAYING');
    setRevealedBatch([]);
    setIsStoryPlaying(true);
    setSceneMode('INTRO_PLAYING');
    const startState = makeIntroReadyState(true);
    visualRef.current = startState;
    setVisual(startState);
    introRef.current = {
      active: true,
      elapsed: 0,
      boySpoke: false,
      girlSurprised: false,
      girlSpoke: false,
      runLaughed: false,
      enteredOrchard: false,
      orchardGirlSpoke: false,
      orchardBoySpoke: false,
      polePickedSound: false,
      lastStepBoy: 0,
      lastStepGirl: 0,
    };
    soundEngine.playBirdChirp();
  }, []);

  const finalizeHarvestBatch = useCallback((batch: MangoItem[]) => {
    const batchId = batchCounterRef.current++;
    const ids = new Set(batch.map((m) => m.id));
    setMangoes((prev) => prev.map((m) => (ids.has(m.id) ? { ...m, picked: true } : m)));
    setCalledRecords((prev) => {
      const existing = new Set(prev.map((r) => r.mangoId));
      const additions: CalledRecord[] = [];
      let orderCursor = prev.length;
      for (const m of batch) {
        if (!existing.has(m.id)) {
          orderCursor += 1;
          additions.push({
            mangoId: m.id,
            studentName: m.studentName,
            order: orderCursor,
            colorVariant: m.colorVariant,
            batchId,
            timestamp: Date.now(),
          });
        }
      }
      return [...prev, ...additions];
    });
    setRevealedBatch(batch);
    drawNextQuestion();
    setRoundStatus('REVEAL');
    soundEngine.playCelebrationFanfare();
  }, [drawNextQuestion]);

  // Main 60fps skeletal animation loop driving Scenes 1–5 (scaled cleanly by playbackSpeed!)
  useEffect(() => {
    let rafId = 0;
    let prevTs = performance.now();

    const tick = (now: number) => {
      const rawDt = Math.min(0.05, Math.max(0.001, (now - prevTs) / 1000));
      const dt = Math.min(0.12, rawDt * playbackSpeedRef.current);
      prevTs = now;
      setTimeSec((t) => t + dt);

      // Continuously shed fluttering mango leaves whenever the tree canopy shakes
      const activeShake = visualRef.current.canopyShakePos;
      if (activeShake && activeShake.intensity > 0.08) {
        leafShakeTimerRef.current += dt;
        if (leafShakeTimerRef.current >= 0.14) {
          leafShakeTimerRef.current = 0;
          spawnCanopyLeaves(
            activeShake.x,
            activeShake.y,
            Math.max(4, Math.round(4 * activeShake.intensity))
          );
        }
      } else {
        leafShakeTimerRef.current = 0.14;
      }

      // Update falling leaves physics
      if (leavesRef.current.length > 0) {
        const nextLeaves: FallingLeaf[] = [];
        for (const leaf of leavesRef.current) {
          const nl = leaf.life + dt;
          if (nl < leaf.maxLife) {
            nextLeaves.push({
              ...leaf,
              x: leaf.x + (leaf.vx + Math.sin(nl * 5.2 + leaf.size * 6) * 48) * dt,
              y: leaf.y + leaf.vy * dt,
              vx: leaf.vx * (1 - dt * 0.35),
              vy: Math.min(138, leaf.vy + 52 * dt),
              rotation: leaf.rotation + leaf.vRot * dt,
              life: nl,
            });
          }
        }
        leavesRef.current = nextLeaves;
        setFallingLeaves(nextLeaves);
      }

      // Update subtle grass-blade & dust-puff lawn impact particles
      if (lawnParticlesRef.current.length > 0) {
        const nextLawn: LawnImpactParticle[] = [];
        for (const p of lawnParticlesRef.current) {
          const nl = p.life + dt;
          if (nl < p.maxLife) {
            if (p.kind === 'dust') {
              const drag = Math.max(0.84, 1 - dt * 3.8);
              nextLawn.push({
                ...p,
                x: p.x + p.vx * dt,
                y: p.y + p.vy * dt,
                vx: p.vx * drag,
                vy: p.vy * drag - 6 * dt,
                life: nl,
              });
            } else {
              const nextVy = p.vy + 430 * dt;
              const nextY = Math.min(GROUND_Y + 12, p.y + p.vy * dt);
              nextLawn.push({
                ...p,
                x: p.x + p.vx * dt,
                y: nextY,
                vx: p.vx * (1 - dt * 1.1),
                vy: nextY >= GROUND_Y + 11 ? 0 : nextVy,
                rotation: p.rotation + p.vRot * dt,
                life: nl,
              });
            }
          }
        }
        lawnParticlesRef.current = nextLawn;
        setLawnParticles(nextLawn);
      }

      // === SCENES 1–5: FULL 3D CHIBI STORYBOARD (SCHOOLYARD -> ORCHARD ARRIVAL & POLE PREP) ===
      if (introRef.current.active) {
        const ir = introRef.current;
        ir.elapsed += dt;
        const t = ir.elapsed;
        const s = structuredClone(visualRef.current);
        const twoTrees = trees.length > 1;
        const orchardBoyX = twoTrees ? 680 : 480;
        const orchardGirlX = twoTrees ? 920 : 965;
        const orchardBasketX = twoTrees ? 810 : 880;
        const orchardBoyPackX = twoTrees ? 570 : 350;
        const orchardGirlPackX = twoTrees ? 1030 : 1085;

        if (t < 1.32) {
          // Cảnh 1a: Bạn nam chạy từ bên trái màn hình đến; ba lô xanh nảy, khăn quàng bay nhẹ;
          // Bạn nữ đứng chờ, tay giữ quai ba lô hồng!
          const p = Math.min(1, t / 1.32);
          const easeStop = 1 - Math.pow(1 - p, 2.2);
          const nextBoyX = lerp(150, 705, easeStop);
          const dxBoy = Math.abs(nextBoyX - s.boy.x);
          const braking = p > 0.78;

          s.boy.animState = braking ? 'IDLE' : 'RUN';
          s.boy.x = nextBoyX;
          s.boy.yOffset = 0;
          s.boy.facing = 1;
          s.boy.facingViewer = false;
          s.boy.locomotion = braking ? 'idle' : 'run';
          s.boy.kneeSquash = braking ? Math.sin(((p - 0.78) / 0.22) * Math.PI) : 0;
          s.boy.walkCycle += dxBoy * 0.088;
          s.boy.wearingBackpack = true;
          s.boy.holdingSaltJar = false;
          s.boy.showingSaltJar = false;
          s.boy.pointingAtSaltJar = false;
          s.boy.expression = 'excited';
          s.boy.headLookTarget = { x: s.girl.x, y: GROUND_Y - 122 };

          s.girl.x = 960;
          s.girl.facing = -1;
          s.girl.locomotion = 'idle';
          s.girl.holdingStraps = true;
          s.girl.handsNearCheeks = false;
          s.girl.pointingForward = false;
          s.girl.expression = 'happy';
          s.girl.headLookTarget = p > 0.65 ? { x: nextBoyX, y: GROUND_Y - 122 } : null;

          const stepBoy = Math.floor(s.boy.walkCycle / Math.PI);
          if (stepBoy > ir.lastStepBoy) {
            ir.lastStepBoy = stepBoy;
            soundEngine.playSkipStep();
          }
        } else if (t < 3.6) {
          // Cảnh 1b: Bạn nam mỉm cười, lấy hũ muối tôm Tây Ninh giơ ngang mặt, tay trái chỉ vào hũ,
          // đầu nghiêng tinh nghịch; bạn nữ quay đầu nhìn hũ muối, mở to mắt, hai tay đưa gần má ngạc nhiên!
          if (!ir.boySpoke) {
            ir.boySpoke = true;
            soundEngine.playDialogueBlip('boy');
          }
          s.boy.x = 705;
          s.boy.locomotion = 'idle';
          s.boy.kneeSquash = 0;
          s.boy.animState = 'TALK';
          s.boy.holdingSaltJar = true;
          s.boy.showingSaltJar = true;
          s.boy.pointingAtSaltJar = true;
          s.boy.headTiltExtra = 7;
          s.boy.isTalking = t < 3.35;
          s.boy.expression = t > 2.3 ? 'cheeky' : 'excited';
          s.boy.speechText = 'Ê! Tớ có hũ muối Tây Ninh ngon lắm! Đi hái xoài với tớ nhé!';
          s.boy.headLookTarget = { x: s.girl.x, y: GROUND_Y - 122 };

          const girlNoticed = t >= 1.85;
          if (girlNoticed && !ir.girlSurprised) {
            ir.girlSurprised = true;
            soundEngine.playSelectChime();
          }
          s.girl.holdingStraps = !girlNoticed;
          s.girl.handsNearCheeks = girlNoticed;
          s.girl.headLookTarget = { x: s.boy.x + 48, y: GROUND_Y - 115 };
          s.girl.headTiltExtra = girlNoticed ? -5 : 0;
          s.girl.expression = girlNoticed ? 'surprised' : 'happy';
        } else if (t < 6.65) {
          // Cảnh 2: Bạn nữ cười tít mắt, vỗ tay hai lần trước ngực, bật nhẹ vui thích (váy thổ cẩm đung đưa),
          // gật đầu liên tục và chỉ một tay về phía vườn xoài!
          if (!ir.girlSpoke) {
            ir.girlSpoke = true;
            soundEngine.playDialogueBlip('girl');
          }
          const c2 = t - 3.6;
          s.boy.animState = 'IDLE';
          s.boy.isTalking = false;
          s.boy.speechText = null;
          s.boy.pointingAtSaltJar = false;
          s.boy.showingSaltJar = true;
          s.boy.headTiltExtra = 2;
          s.boy.expression = 'laughing';

          s.girl.handsNearCheeks = false;
          s.girl.holdingStraps = false;
          s.girl.speechText = 'Ôi thích quá! Có muối Tây Ninh rồi thì đi hái xoài thôi!';
          s.girl.isTalking = c2 < 2.75;

          if (c2 < 0.78) {
            // Vỗ tay hai lần trước ngực
            s.girl.animState = 'CLAP';
            s.girl.isClapping = true;
            s.girl.pointingForward = false;
            s.girl.yOffset = 0;
            s.girl.nodAmount = 0;
            s.girl.expression = 'laughing';
          } else if (c2 < 1.38) {
            // Nhún hai chân bật nhẹ lên vì vui thích, váy đung đưa mềm mại khi tiếp đất
            const jp = (c2 - 0.78) / 0.6;
            s.girl.animState = 'CELEBRATE';
            s.girl.isClapping = false;
            s.girl.yOffset = Math.sin(jp * Math.PI) * 30;
            s.girl.expression = 'laughing';
            s.girl.nodAmount = 0.6;
          } else {
            // Gật đầu liên tục, đưa một tay chỉ về phía vườn xoài!
            s.girl.animState = 'TALK';
            s.girl.isClapping = false;
            s.girl.yOffset = 0;
            s.girl.nodAmount = 1;
            s.girl.pointingForward = true;
            s.girl.expression = 'excited';
            s.girl.headTiltExtra = -4;
          }
        } else if (t < 9.65) {
          // Cảnh 3: Hai bạn chạy cạnh nhau đến cây xoài — nhịp bước và cử chỉ hoàn toàn khác nhau!
          // Nam: bước dài, thân nghiêng trước, thỉnh thoảng chỉ về cây xoài & cười với bạn nữ.
          // Nữ: bước ngắn nhanh nhịp nhàng, tóc tết & váy đung đưa, ba lô hồng nảy!
          if (!ir.runLaughed) {
            ir.runLaughed = true;
            soundEngine.playGiggle();
            ir.lastStepBoy = Math.floor(s.boy.walkCycle / Math.PI);
            ir.lastStepGirl = Math.floor(s.girl.walkCycle / Math.PI);
          }
          const sp = (t - 6.65) / 3.0;
          const boyX = lerp(705, 1660, sp);
          const girlX = lerp(960, 1815, sp) + Math.sin(sp * Math.PI * 4) * 8;
          const dxBoy = Math.abs(boyX - s.boy.x);
          const dxGirl = Math.abs(girlX - s.girl.x);

          const boyPoints = sp > 0.16 && sp < 0.48;
          const glanceEachOther = !boyPoints && Math.sin(sp * Math.PI * 3.5) > 0.2;

          s.boy.animState = 'RUN';
          s.boy.x = boyX;
          s.boy.yOffset = 0;
          s.boy.facing = 1;
          s.boy.locomotion = 'run';
          s.boy.isTalking = false;
          s.boy.showingSaltJar = false;
          s.boy.pointingAtSaltJar = false;
          s.boy.holdingSaltJar = true;
          s.boy.pointingForward = boyPoints;
          s.boy.expression = 'laughing';
          s.boy.speechText = null;
          s.boy.headLookTarget = glanceEachOther ? { x: girlX, y: GROUND_Y - 124 } : null;
          s.boy.headTiltExtra = glanceEachOther ? 5 : 0;
          s.boy.walkCycle += dxBoy * 0.082; // Longer strides

          s.girl.animState = 'RUN';
          s.girl.x = girlX;
          s.girl.yOffset = 0;
          s.girl.facing = 1;
          s.girl.locomotion = 'run';
          s.girl.isTalking = false;
          s.girl.isClapping = false;
          s.girl.pointingForward = false;
          s.girl.nodAmount = 0;
          s.girl.expression = 'laughing';
          s.girl.speechText = null;
          s.girl.headLookTarget = glanceEachOther ? { x: boyX, y: GROUND_Y - 124 } : null;
          s.girl.headTiltExtra = glanceEachOther ? -6 : 0;
          s.girl.walkCycle += dxGirl * 0.118; // Shorter, quicker nimble steps!

          const stepBoy = Math.floor(s.boy.walkCycle / Math.PI);
          if (stepBoy > ir.lastStepBoy) {
            ir.lastStepBoy = stepBoy;
            soundEngine.playSkipStep();
          }
          const stepGirl = Math.floor(s.girl.walkCycle / Math.PI);
          if (stepGirl > ir.lastStepGirl && stepGirl % 2 === 0) {
            ir.lastStepGirl = stepGirl;
            soundEngine.playFootstep();
          }

          // Smooth golden dissolve into the sunlit mango orchard
          s.introTransitionAlpha = t > 8.95 ? Math.min(1, (t - 8.95) / 0.68) : 0;
        } else if (t < 10.45) {
          // Chuyển cảnh mượt vào Vườn Xoài: hai bạn chạy chậm lại và dừng hai bên gốc cây!
          if (!ir.enteredOrchard) {
            ir.enteredOrchard = true;
            setSceneMode('ORCHARD');
            soundEngine.playBirdChirp();
            s.boy.x = 120;
            s.girl.x = 280;
            s.boy.holdingSaltJar = false;
            s.boy.pointingForward = false;
            s.basketPos = { x: orchardBasketX, y: GROUND_Y + 6, visible: true };
            s.poleOnGroundPos = { x: orchardBoyX + 42, y: GROUND_Y - 4, visible: true };
            s.boyBackpackGroundPos = { x: orchardBoyPackX, y: GROUND_Y - 2, visible: false };
            s.girlBackpackGroundPos = { x: orchardGirlPackX, y: GROUND_Y - 2, visible: false };
          }
          const ap = (t - 9.65) / 0.8;
          const ae = 1 - Math.pow(1 - ap, 2.1);
          const nextBoyX = lerp(120, orchardBoyX, ae);
          const nextGirlX = lerp(280, orchardGirlX, ae);
          const dxBoy = Math.abs(nextBoyX - s.boy.x);
          const dxGirl = Math.abs(nextGirlX - s.girl.x);
          const stopping = ap > 0.82;

          s.introTransitionAlpha = Math.max(0, 1 - ap * 3.2);
          s.boy.x = nextBoyX;
          s.boy.facing = 1;
          s.boy.locomotion = stopping ? 'idle' : 'run';
          s.boy.animState = stopping ? 'IDLE' : 'RUN';
          s.boy.kneeSquash = stopping ? Math.sin(((ap - 0.82) / 0.18) * Math.PI) * 0.75 : 0;
          s.boy.walkCycle += dxBoy * 0.084;
          s.boy.wearingBackpack = true;
          s.boy.holdingPole = false;
          s.boy.expression = 'excited';

          s.girl.x = nextGirlX;
          s.girl.facing = stopping ? -1 : 1;
          s.girl.locomotion = stopping ? 'idle' : 'run';
          s.girl.animState = stopping ? 'IDLE' : 'RUN';
          s.girl.walkCycle += dxGirl * 0.115;
          s.girl.wearingBackpack = true;
          s.girl.expression = 'excited';
        } else if (t < 13.85) {
          // Cảnh 4: Hai bạn ngước nhìn cây xoài!
          // Bạn nam đưa tay lên trán che nắng nhìn quanh tán cây; bạn nữ chỉ vào quả xoài xanh to;
          // hai bạn nhìn nhau gật đầu đồng ý!
          const c4 = t - 10.45;
          const bigMangoLook = { x: 820, y: 275 };
          s.introTransitionAlpha = 0;
          s.boy.x = orchardBoyX;
          s.girl.x = orchardGirlX;
          s.boy.locomotion = 'idle';
          s.girl.locomotion = 'idle';
          s.boy.kneeSquash = 0;
          s.boy.facing = 1;
          s.girl.facing = -1;

          if (c4 < 1.85) {
            if (!ir.orchardGirlSpoke) {
              ir.orchardGirlSpoke = true;
              soundEngine.playDialogueBlip('girl');
            }
            s.boy.handOnForeheadShade = true;
            s.boy.headLookTarget = c4 > 0.9 ? bigMangoLook : { x: 640, y: 240 };
            s.boy.expression = 'excited';
            s.boy.nodAmount = 0;
            s.boy.speechText = null;

            s.girl.pointingUp = true;
            s.girl.headLookTarget = bigMangoLook;
            s.girl.isTalking = c4 < 1.65;
            s.girl.expression = 'excited';
            s.girl.speechText = 'Nhìn kìa! Quả xoài vàng ươm to quá!';
          } else {
            if (!ir.orchardBoySpoke) {
              ir.orchardBoySpoke = true;
              soundEngine.playDialogueBlip('boy');
            }
            const nodPhase = c4 > 1.85 && c4 < 2.55;
            s.boy.handOnForeheadShade = false;
            s.boy.headLookTarget = { x: s.girl.x, y: GROUND_Y - 122 };
            s.boy.nodAmount = nodPhase ? 0.9 : 0;
            s.boy.isTalking = c4 < 3.15;
            s.boy.expression = 'happy';
            s.boy.speechText = 'Để tớ hái, cậu chuẩn bị giỏ nhé!';

            s.girl.pointingUp = false;
            s.girl.isTalking = false;
            s.girl.speechText = null;
            s.girl.headLookTarget = { x: s.boy.x, y: GROUND_Y - 122 };
            s.girl.nodAmount = nodPhase ? 0.9 : 0;
            s.girl.expression = 'happy';
          }
        } else if (t < 14.8) {
          // Cảnh 5: Hai bạn vẫn đeo ba lô gọn gàng, bạn nam cúi nhấc cây sào tre có móc lên sẵn sàng hái xoài!
          const c5 = t - 13.85;
          const pp = Math.min(1, c5 / 0.95);
          s.boy.speechText = null;
          s.boy.isTalking = false;
          s.boy.nodAmount = 0;
          s.girl.speechText = null;
          s.girl.nodAmount = 0;

          s.boy.wearingBackpack = true;
          s.girl.wearingBackpack = true;
          s.boyBackpackGroundPos = { x: orchardBoyPackX, y: GROUND_Y - 2, visible: false };
          s.girlBackpackGroundPos = { x: orchardGirlPackX, y: GROUND_Y - 2, visible: false };

          s.boy.facing = 1;
          s.boy.bendingDown = pp < 0.58 ? Math.sin((pp / 0.58) * Math.PI) : 0;
          s.boy.expression = pp >= 0.58 ? 'excited' : 'focused';
          s.girl.facing = -1;
          s.girl.bendingDown = 0;
          s.girl.expression = 'excited';
          s.girl.headLookTarget = { x: s.boy.x, y: GROUND_Y - 120 };
          if (pp >= 0.5) {
            if (!ir.polePickedSound) {
              ir.polePickedSound = true;
              soundEngine.playPoleWhoosh();
            }
            s.poleOnGroundPos = { x: orchardBoyX + 42, y: GROUND_Y - 4, visible: false };
            s.boy.holdingPole = true;
          }
        } else {
          ir.active = false;
          setIsStoryPlaying(false);
          setSceneMode('ORCHARD');
          const orchardIdle = makeOrchardIdleState(twoTrees);
          visualRef.current = orchardIdle;
          setVisual(orchardIdle);
          rafId = window.requestAnimationFrame(tick);
          return;
        }

        visualRef.current = s;
        setVisual(s);
      }

      // === SCENES 4 & 5: ORCHARD COLLABORATIVE HARVESTING & CELEBRATION ===
      const hr = harvestRef.current;
      const mango = hr.leadMango;
      if (hr.active && mango) {
        hr.phaseElapsed += dt;
        const s = structuredClone(visualRef.current);
        s.boy.pouchSquash = Math.max(0, s.boy.pouchSquash - dt * 3.4);
        s.girl.basketBounce = Math.max(0, s.girl.basketBounce - dt * 3.1);

        const exactStem = { x: mango.stemX, y: mango.stemY };
        const boyRestTip = { x: s.boy.x + s.boy.facing * 92, y: GROUND_Y - 246 };

        if (hr.phase === 'BOY_CHOOSING') {
          // HS nam tự quan sát tán cây, ngắm vài quả xoài rồi tự chọn một quả để hái!
          const dur = 0.72;
          const p = Math.min(1, hr.phaseElapsed / dur);
          const candidates = hr.scanCandidates.length > 0 ? hr.scanCandidates : [mango];
          const scanIdx = Math.min(
            candidates.length - 1,
            Math.floor(p * candidates.length)
          );
          const lookedMango = p >= 0.72 ? mango : candidates[scanIdx];
          if (scanIdx !== hr.lastScanIdx) {
            hr.lastScanIdx = scanIdx;
            soundEngine.playSelectChime();
          }

          s.targetMango = lookedMango;
          s.boy.animState = 'PICK_MANGO';
          s.boy.facing = lookedMango.stemX >= s.boy.x ? 1 : -1;
          s.boy.headLookTarget = { x: lookedMango.stemX, y: lookedMango.stemY };
          s.boy.handOnForeheadShade = p < 0.72;
          s.boy.headTiltExtra = p < 0.72 ? Math.sin(p * Math.PI * 3) * 5 : 4;
          s.boy.expression = p < 0.72 ? 'focused' : 'excited';
          s.boy.isTalking = true;
          const batchCount = hr.batchMangoes.length;
          s.boy.speechText =
            p < 0.72
              ? batchCount > 1
                ? `Ừm... để tớ tự chọn ${batchCount} trái xoài ngon nhất nào!`
                : 'Ừm... để tớ tự chọn trái xoài ngon nhất nào!'
              : 'A! Trái kia to tròn quá, để tớ hái ngay!';

          s.girl.facing = lookedMango.stemX >= s.girl.x ? 1 : -1;
          s.girl.headLookTarget = { x: lookedMango.stemX, y: lookedMango.stemY };
          s.girl.expression = p < 0.72 ? 'happy' : 'excited';

          if (p >= 1) {
            s.boy.handOnForeheadShade = false;
            s.boy.headTiltExtra = 0;
            s.boy.isTalking = false;
            s.boy.speechText = null;
            s.targetMango = mango;
            if (hr.gag === 'FORGOT_BASKET') {
              hr.phase = 'GAG_FORGOT_BASKET';
              hr.phaseElapsed = 0;
              soundEngine.playDialogueBlip('girl');
            } else {
              hr.phase = 'POSITIONING';
              hr.phaseElapsed = 0;
              hr.boyStartX = s.boy.x;
              hr.girlStartX = s.girl.x;
              hr.lastStepIndex = 0;
            }
          }
        } else if (hr.phase === 'LOOKING') {
          const dur = 0.3;
          const p = Math.min(1, hr.phaseElapsed / dur);
          // Boy spots the ripe mango: eyes open wide, brows lifted, knees softly flexed into balanced stance!
          s.boy.animState = 'LOOK_UP';
          s.boy.facing = mango.stemX >= s.boy.x ? 1 : -1;
          s.boy.headLookTarget = exactStem;
          s.boy.expression = p < 0.62 ? 'surprised' : 'focused';
          s.boy.kneeSquash = p * 0.22;

          // Natural staggered partner timing: Girl first glances at Boy, then looks up toward the mango!
          s.girl.animState = 'LOOK_UP';
          s.girl.facing = p < 0.38 ? (s.boy.x >= s.girl.x ? 1 : -1) : (mango.stemX >= s.girl.x ? 1 : -1);
          s.girl.headLookTarget = p < 0.38 ? { x: s.boy.x, y: GROUND_Y - 140 } : exactStem;
          s.girl.expression = p < 0.38 ? 'happy' : 'excited';

          if (hr.phaseElapsed >= dur) {
            if (hr.gag === 'FORGOT_BASKET') {
              hr.phase = 'GAG_FORGOT_BASKET';
              hr.phaseElapsed = 0;
              soundEngine.playDialogueBlip('girl');
            } else {
              hr.phase = 'POSITIONING';
              hr.phaseElapsed = 0;
              hr.boyStartX = s.boy.x;
              hr.girlStartX = s.girl.x;
              hr.lastStepIndex = 0;
            }
          }
        } else if (hr.phase === 'GAG_FORGOT_BASKET') {
          const dur = 1.65;
          s.boy.holdingPole = false;
          s.boy.holdingSaltJar = true;
          s.boy.showingSaltJar = true;
          s.boy.expression = hr.phaseElapsed > 0.7 ? 'confused' : 'excited';
          s.boy.facing = s.girl.x >= s.boy.x ? 1 : -1;
          s.girl.facing = s.boy.x >= s.girl.x ? 1 : -1;
          s.girl.isTalking = hr.phaseElapsed < 1.35;
          s.girl.expression = 'cheeky';
          s.girl.speechText = 'Hái xoài bằng gì mà hứng đây? Để tớ mang giỏ!';
          if (hr.phaseElapsed >= dur) {
            s.boy.holdingSaltJar = false;
            s.boy.showingSaltJar = false;
            s.boy.holdingPole = true;
            s.girl.isTalking = false;
            s.girl.speechText = null;
            hr.phase = 'POSITIONING';
            hr.phaseElapsed = 0;
            hr.boyStartX = s.boy.x;
            hr.girlStartX = s.girl.x;
            hr.lastStepIndex = 0;
          }
        } else if (hr.phase === 'POSITIONING') {
          const dur = hr.moveDuration;
          const p = Math.min(1, hr.phaseElapsed / dur);
          const e = easeInOut(p);

          const nextBoyX = lerp(hr.boyStartX, hr.boyTargetX, e);
          const nextGirlX = lerp(hr.girlStartX, hr.girlTargetX, e);
          const boyDx = Math.abs(nextBoyX - s.boy.x);
          const girlDx = Math.abs(nextGirlX - s.girl.x);

          s.boy.x = nextBoyX;
          s.boy.locomotion = boyDx > 0.35 ? 'walk' : 'idle';
          s.boy.animState = boyDx > 0.35 ? 'WALK' : 'PICK_MANGO';
          s.boy.walkCycle += boyDx * 0.088;
          s.boy.facing = hr.boyTargetX >= hr.boyStartX
            ? (Math.abs(hr.boyTargetX - hr.boyStartX) > 4 ? 1 : mango.stemX >= s.boy.x ? 1 : -1)
            : -1;
          s.boy.headLookTarget = exactStem;
          s.boy.holdingPole = true;

          // Girl runs lightly with the basket to stand beside Boy under the tree!
          s.girl.x = nextGirlX;
          s.girl.locomotion = girlDx > 0.35 ? 'run' : 'idle';
          s.girl.animState = girlDx > 0.35 ? 'RUN' : 'PICK_MANGO';
          s.girl.walkCycle += girlDx * 0.092;
          s.girl.facing = hr.girlTargetX >= hr.girlStartX ? 1 : -1;
          s.girl.carryingBasket = p < 0.85;
          s.girl.bendingDown = p >= 0.85 ? Math.sin(((p - 0.85) / 0.15) * Math.PI) : 0;
          s.basketPos = {
            x: hr.basketTargetX,
            y: GROUND_Y + 6,
            visible: p >= 0.85,
          };

          const step = Math.floor(Math.max(s.boy.walkCycle, s.girl.walkCycle) / Math.PI);
          if (step > hr.lastStepIndex) {
            hr.lastStepIndex = step;
            soundEngine.playFootstep();
          }

          if (p >= 1) {
            s.boy.x = hr.boyTargetX;
            s.boy.locomotion = 'idle';
            s.boy.animState = 'PICK_MANGO';
            s.boy.facing = mango.stemX >= s.boy.x ? 1 : -1;
            s.girl.x = hr.girlTargetX;
            s.girl.locomotion = 'idle';
            s.girl.animState = 'PICK_MANGO';
            s.girl.carryingBasket = false;
            s.girl.bendingDown = 0;
            s.girl.facing = mango.stemX >= s.girl.x ? 1 : -1;
            s.girl.headLookTarget = exactStem;
            s.basketPos = { x: hr.basketTargetX, y: GROUND_Y + 6, visible: true };

            if (hr.gag === 'POLE_TOO_LOW') {
              hr.phase = 'GAG_POLE_LOW';
              hr.phaseElapsed = 0;
              soundEngine.playPoleWhoosh();
            } else if (hr.gag === 'BUTTERFLY_SNEEZE') {
              hr.phase = 'GAG_SNEEZE';
              hr.phaseElapsed = 0;
              hr.sneezePlayed = false;
              hr.gigglePlayed = false;
            } else {
              hr.phase = 'RAISING_POLE';
              hr.phaseElapsed = 0;
              soundEngine.playPoleWhoosh();
            }
          }
        } else if (hr.phase === 'GAG_POLE_LOW') {
          const dur = 1.55;
          const p = Math.min(1, hr.phaseElapsed / dur);
          const lowTarget = {
            x: lerp(boyRestTip.x, mango.stemX, 0.72),
            y: Math.min(GROUND_Y - 260, mango.stemY + 135),
          };
          const raiseE = easeInOut(Math.min(1, p / 0.35));
          s.boy.poleTip = {
            x: lerp(boyRestTip.x, lowTarget.x, raiseE),
            y: lerp(boyRestTip.y, lowTarget.y, raiseE),
          };
          s.boy.expression = p > 0.45 ? 'confused' : 'focused';
          s.girl.pointingUp = p > 0.3;
          s.girl.headLookTarget = exactStem;
          s.girl.isTalking = p > 0.3 && p < 1.0;
          s.girl.expression = 'laughing';
          s.girl.speechText = p > 0.3 ? 'Cao hơn chút nữa! Quả trên kia cơ!' : null;

          if (p === 1) {
            s.girl.pointingUp = false;
            s.girl.isTalking = false;
            s.girl.speechText = null;
            hr.phase = 'RAISING_POLE';
            hr.phaseElapsed = 0;
            soundEngine.playPoleWhoosh();
          }
        } else if (hr.phase === 'GAG_SNEEZE') {
          const dur = 1.65;
          const p = Math.min(1, hr.phaseElapsed / dur);
          const bfX = lerp(s.boy.x - 160, s.boy.x + 210, p);
          const bfY = GROUND_Y - 130 + Math.sin(p * Math.PI * 5) * 18;
          s.sneezeButterflyPos = { x: bfX, y: bfY };

          if (p > 0.35 && p < 0.65) {
            if (!hr.sneezePlayed) {
              hr.sneezePlayed = true;
              soundEngine.playSneeze();
            }
            s.boy.expression = 'sneezing';
            s.boy.speechText = 'Hắt xì!!';
          } else if (p >= 0.65) {
            if (!hr.gigglePlayed) {
              hr.gigglePlayed = true;
              soundEngine.playGiggle();
            }
            s.boy.expression = 'laughing';
            s.boy.speechText = 'Hi hi, chú bướm làm nhột mũi quá!';
            s.girl.expression = 'laughing';
          }

          if (p >= 1) {
            s.sneezeButterflyPos = null;
            s.boy.speechText = null;
            s.boy.expression = 'focused';
            s.girl.expression = 'happy';
            hr.phase = 'RAISING_POLE';
            hr.phaseElapsed = 0;
            soundEngine.playPoleWhoosh();
          }
        } else if (hr.phase === 'RAISING_POLE') {
          // Phase 1: Boy stands firmly with gentle knee flex, leans slightly forward & smoothly raises the bamboo pole!
          const dur = 0.54;
          const p = Math.min(1, hr.phaseElapsed / dur);
          const liftP = Math.min(1, p / 0.72);
          const e = easeInOut(liftP);
          const startTip = hr.gag === 'POLE_TOO_LOW' ? (s.boy.poleTip || boyRestTip) : boyRestTip;
          const arcX = s.boy.facing * Math.sin(liftP * Math.PI) * 28;
          const arcY = -Math.sin(liftP * Math.PI) * 20;
          const fineP = p > 0.72 ? (p - 0.72) / 0.28 : 0;
          const fineAdjustX = fineP > 0 ? Math.sin(fineP * Math.PI * 3) * 7.5 * (1 - fineP) : 0;
          const fineAdjustY = fineP > 0 ? Math.cos(fineP * Math.PI * 2) * 3.2 * (1 - fineP) : 0;

          s.boy.animState = 'PICK_MANGO';
          s.boy.kneeSquash = 0.24;
          s.boy.poleTip = {
            x: lerp(startTip.x, exactStem.x, e) + (hr.gag === 'POLE_TOO_LOW' ? 0 : arcX) + fineAdjustX,
            y: lerp(startTip.y, exactStem.y, e) + (hr.gag === 'POLE_TOO_LOW' ? 0 : arcY) + fineAdjustY,
          };
          s.boy.expression = 'focused';
          s.boy.headLookTarget = s.boy.poleTip;

          // Staggered natural coordination: Girl glances at Boy first, then tracks the rising pole tip with basket ready!
          s.girl.x = hr.girlTargetX;
          s.girl.facing = s.boy.x >= s.girl.x ? 1 : -1;
          s.girl.animState = 'CATCH_MANGO';
          s.girl.carryingBasket = true;
          s.girl.locomotion = 'idle';
          s.girl.headLookTarget = p < 0.22 ? { x: s.boy.x, y: GROUND_Y - 140 } : s.boy.poleTip;
          s.girl.expression = p < 0.22 ? 'happy' : 'excited';
          s.basketPos.visible = false;

          if (p >= 1) {
            s.boy.poleTip = { ...exactStem };
            s.girl.x = hr.girlTargetX;
            s.girl.locomotion = 'idle';
            hr.phase = 'HOOKING_TWISTING';
            hr.phaseElapsed = 0;
            soundEngine.playLeafRustle();
            spawnCanopyLeaves(mango.stemX, mango.stemY);
          }
        } else if (hr.phase === 'HOOKING_TWISTING') {
          const dur = 0.34;
          const p = Math.min(1, hr.phaseElapsed / dur);
          s.boy.poleTwistDeg = Math.sin(p * Math.PI * 4) * 30;
          s.boy.poleTip = {
            x: exactStem.x + Math.sin(p * Math.PI * 4) * 5,
            y: exactStem.y + Math.max(0, Math.sin(p * Math.PI * 3)) * 10,
          };
          s.canopyShakePos = { x: mango.stemX, y: mango.stemY, intensity: 1 - p * 0.3 };
          s.girl.carryingBasket = true;
          s.girl.headLookTarget = exactStem;
          s.girl.expression = 'excited';
          s.basketPos.visible = false;

          if (p >= 1) {
            s.boy.poleTwistDeg = 0;
            s.canopyShakePos = null;
            if (
              hr.gag === 'STUCK_SWITCH_MANGO' &&
              !hr.hasSwitchedMango &&
              hr.fallbackMango
            ) {
              hr.phase = 'GAG_STUCK_SWITCH';
              hr.phaseElapsed = 0;
              hr.stuckBoingPlayed = false;
              hr.switchGirlSpoke = false;
              hr.switchBoySpoke = false;
              soundEngine.playLeafRustle();
              spawnCanopyLeaves(mango.stemX, mango.stemY);
            } else if (hr.gag === 'MISSED_BASKET') {
              const missedDir: 1 | -1 = s.girl.x >= s.boy.x ? 1 : -1;
              hr.missedDir = missedDir;
              hr.missedLandX = Math.max(150, Math.min(1450, s.girl.x + missedDir * 116));
              hr.missedGirlStartX = s.girl.x;
              hr.missedBounce1Played = false;
              hr.missedBounce2Played = false;
              hr.missedPickupPlayed = false;
              hr.gigglePlayed = false;
              hr.lastStepIndex = 0;
              hr.phase = 'GAG_MISSED_BASKET';
              hr.phaseElapsed = 0;
              soundEngine.playLeafRustle();
              spawnCanopyLeaves(mango.stemX, mango.stemY);
            } else {
              hr.phase = 'DROPPING_TO_POUCH';
              hr.phaseElapsed = 0;
              hr.dropY = mango.y + 6;
              hr.dropVy = 95;
              hr.dropRot = mango.rotation;
              hr.popPlayed = false;
            }
          }
        } else if (hr.phase === 'GAG_MISSED_BASKET') {
          // Tình huống hài hước: Hái xoài rớt nhưng lệch trượt ra ngoài giỏ, nảy lăn trên bãi cỏ!
          const dur = 2.02;
          const t = hr.phaseElapsed;
          const dir = hr.missedDir;
          const landX = hr.missedLandX;
          const groundMangoY = GROUND_Y - 12;
          const restX = Math.max(110, Math.min(1490, landX + dir * 56));
          const girlPickX = Math.max(160, Math.min(1440, restX - dir * 44));

          if (t < 0.42) {
            // Beat 1: Quả xoài bật khỏi cành, trượt sượt mép túi hứng & vượt qua vành giỏ rơi xuống cỏ!
            const fp = t / 0.42;
            const mx = lerp(mango.x, landX, fp);
            const my = lerp(mango.y, groundMangoY, fp * fp) - Math.sin(fp * Math.PI) * 32;
            const mRot = mango.rotation + dir * fp * 210;
            s.fallingMangoPos = { x: mx, y: my, rotation: mRot };

            s.boy.poleTip = {
              x: lerp(exactStem.x, exactStem.x + dir * 18, fp),
              y: lerp(exactStem.y, exactStem.y + 24, fp),
            };
            s.boy.expression = fp > 0.25 ? 'surprised' : 'focused';
            s.boy.headLookTarget = { x: mx, y: my };

            // Girl leans forward eagerly trying to catch it in her raised bamboo basket, then gasps!
            s.girl.carryingBasket = true;
            s.basketPos.visible = false;
            s.girl.x = hr.missedGirlStartX + dir * Math.sin(fp * Math.PI * 0.5) * 18;
            s.girl.facing = dir === 1 ? -1 : 1;
            s.girl.headLookTarget = { x: mx, y: my };
            s.girl.expression = fp > 0.35 ? 'surprised' : 'excited';
          } else if (t < 0.92) {
            // Beat 2: Bịch! Quả xoài nảy 2 nhịp rồi lăn tròn trên thảm cỏ xanh bên ngoài giỏ!
            const bt = t - 0.42;
            let mx = landX;
            let my = groundMangoY;
            let mRot = mango.rotation + dir * 210;

            if (bt < 0.28) {
              if (!hr.missedBounce1Played) {
                hr.missedBounce1Played = true;
                soundEngine.playMissedBounce(false);
                spawnLawnImpactBurst(landX, groundMangoY + 14, 1);
              }
              const b1 = bt / 0.28;
              mx = lerp(landX, landX + dir * 36, b1);
              my = groundMangoY - Math.sin(b1 * Math.PI) * 56;
              mRot += dir * b1 * 155;
            } else {
              if (!hr.missedBounce2Played) {
                hr.missedBounce2Played = true;
                soundEngine.playMissedBounce(true);
                spawnLawnImpactBurst(landX + dir * 36, groundMangoY + 14, 0.58);
              }
              const b2 = Math.min(1, (bt - 0.28) / 0.22);
              mx = lerp(landX + dir * 36, restX, b2);
              my = groundMangoY - Math.sin(b2 * Math.PI) * 20;
              mRot += dir * (155 + b2 * 75);
            }

            s.fallingMangoPos = { x: mx, y: my, rotation: mRot };

            // Girl sets basket down quickly & gasps in hilarious surprise; Boy reacts sheepishly!
            s.girl.carryingBasket = false;
            s.basketPos = { x: hr.basketTargetX, y: GROUND_Y + 6, visible: true };
            s.girl.facing = dir;
            s.girl.headLookTarget = { x: mx, y: my };
            s.girl.handsNearCheeks = bt < 0.38;
            s.girl.expression = 'surprised';
            s.girl.isTalking = true;
            s.girl.speechText = 'Ối! Rớt trượt ra ngoài giỏ mất rồi!';

            s.boy.poleTip = {
              x: lerp(exactStem.x + dir * 18, boyRestTip.x, Math.min(1, bt / 0.36)),
              y: lerp(exactStem.y + 24, boyRestTip.y, Math.min(1, bt / 0.36)),
            };
            s.boy.expression = bt < 0.25 ? 'surprised' : 'confused';
            s.boy.headLookTarget = { x: mx, y: my };
            s.boy.isTalking = bt > 0.22;
            s.boy.speechText = bt > 0.22 ? 'Ái chà, lệch một xíu thôi mà!' : null;
          } else if (t < 1.62) {
            // Beat 3: Bạn nữ chạy lon ton lại gần quả xoài trên cỏ và cúi xuống nhặt lên!
            const rt = t - 0.92;
            s.boy.poleTip = null;
            s.boy.holdingPole = false;
            s.boy.expression = 'laughing';
            s.boy.isTalking = false;
            s.boy.speechText = null;
            s.boy.headLookTarget = { x: s.girl.x, y: GROUND_Y - 90 };

            s.girl.handsNearCheeks = false;
            s.girl.carryingBasket = false;
            s.basketPos = { x: hr.basketTargetX, y: GROUND_Y + 6, visible: true };
            s.girl.facing = dir;
            s.girl.headLookTarget = { x: restX, y: groundMangoY };

            if (rt < 0.36) {
              const rp = easeInOut(rt / 0.36);
              const nextGx = lerp(hr.missedGirlStartX + dir * 18, girlPickX, rp);
              const dxG = Math.abs(nextGx - s.girl.x);
              s.girl.x = nextGx;
              s.girl.locomotion = 'run';
              s.girl.animState = 'RUN';
              s.girl.walkCycle += dxG * 0.1;
              s.girl.expression = 'excited';
              s.girl.speechText = 'Để tớ chạy lại nhặt ngay!';
              s.girl.isTalking = true;
              s.fallingMangoPos = { x: restX, y: groundMangoY, rotation: mango.rotation + dir * 440 };

              const step = Math.floor(s.girl.walkCycle / Math.PI);
              if (step > hr.lastStepIndex) {
                hr.lastStepIndex = step;
                soundEngine.playSkipStep();
              }
            } else {
              const bp = (rt - 0.36) / 0.34;
              s.girl.x = girlPickX;
              s.girl.locomotion = 'idle';
              s.girl.animState = 'PICK_MANGO';
              s.girl.bendingDown = Math.sin(bp * Math.PI);
              s.girl.expression = bp > 0.5 ? 'laughing' : 'focused';
              s.girl.isTalking = false;
              s.girl.speechText = null;
              if (bp >= 0.5) {
                if (!hr.missedPickupPlayed) {
                  hr.missedPickupPlayed = true;
                  soundEngine.playMangoPop();
                }
                s.fallingMangoPos = null;
                s.girl.holdingMangoUp = bp > 0.72;
              } else {
                s.fallingMangoPos = { x: restX, y: groundMangoY, rotation: mango.rotation + dir * 440 };
              }
            }
          } else {
            // Beat 4: Nhặt xong hai bạn cười vui vẻ — cỏ êm nên quả xoài vẫn giòn ngon!
            if (!hr.gigglePlayed) {
              hr.gigglePlayed = true;
              soundEngine.playGiggle();
            }
            s.fallingMangoPos = null;
            s.girl.x = girlPickX;
            s.girl.bendingDown = 0;
            s.girl.locomotion = 'idle';
            s.girl.facing = s.boy.x >= s.girl.x ? 1 : -1;
            s.girl.headLookTarget = { x: s.boy.x, y: GROUND_Y - 122 };
            s.girl.holdingMangoUp = true;
            s.girl.expression = 'laughing';
            s.girl.isTalking = true;
            s.girl.speechText = 'Hì hì, may quá cỏ êm nên xoài vẫn giòn!';

            s.boy.holdingPole = false;
            s.boy.facing = s.girl.x >= s.boy.x ? 1 : -1;
            s.boy.headLookTarget = { x: s.girl.x, y: GROUND_Y - 122 };
            s.boy.expression = 'laughing';
            s.boy.isClapping = true;
          }

          if (t >= dur) {
            s.fallingMangoPos = null;
            s.girl.speechText = null;
            s.girl.isTalking = false;
            s.boy.isClapping = false;
            hr.phase = 'CELEBRATING_REVEAL';
            hr.phaseElapsed = 0;
            hr.glowPlayed = false;
          }
        } else if (hr.phase === 'GAG_STUCK_SWITCH' && hr.fallbackMango) {
          // Tình huống hài hước: HS nam giật mãi quả xoài dai không rụng -> sào trượt -> chuyển sang hái quả khác!
          const dur = 1.68;
          const t = hr.phaseElapsed;
          const nextMango = hr.fallbackMango;
          const nextStem = { x: nextMango.stemX, y: nextMango.stemY };

          if (t < 0.46) {
            // Cố sức giật mạnh thêm lần nữa nhưng cuống quả xoài quá dai!
            const tp = t / 0.46;
            s.boy.poleTwistDeg = Math.sin(tp * Math.PI * 6) * 38;
            s.boy.poleTip = {
              x: exactStem.x + Math.sin(tp * Math.PI * 6) * 8,
              y: exactStem.y + Math.abs(Math.sin(tp * Math.PI * 3)) * 16,
            };
            s.boy.kneeSquash = Math.abs(Math.sin(tp * Math.PI * 3)) * 0.55;
            s.boy.expression = 'focused';
            s.boy.headLookTarget = exactStem;
            s.canopyShakePos = { x: mango.stemX, y: mango.stemY, intensity: 1.25 };
            s.girl.carryingBasket = true;
            s.girl.headLookTarget = exactStem;
            s.girl.expression = 'surprised';
            s.basketPos.visible = false;
            if (tp > 0.72 && !hr.stuckBoingPlayed) {
              hr.stuckBoingPlayed = true;
              soundEngine.playStuckBoing();
            }
          } else if (t < 1.0) {
            // Sào trượt hụt xuống, quả xoài vẫn trơ trơ trên cành -> bạn nam ngơ ngác kêu lên!
            const sp = (t - 0.46) / 0.54;
            const slipEase = Math.min(1, sp * 2.4);
            s.boy.poleTwistDeg = 0;
            s.canopyShakePos = null;
            s.boy.kneeSquash = Math.sin(Math.min(1, sp * 2.2) * Math.PI) * 0.65;
            s.boy.poleTip = {
              x: lerp(exactStem.x, boyRestTip.x, slipEase * 0.55),
              y: lerp(exactStem.y, exactStem.y + 88, slipEase),
            };
            s.boy.expression = sp < 0.35 ? 'surprised' : 'confused';
            s.boy.isTalking = true;
            s.boy.speechText = 'Ui da! Cuống quả này dai quá, hái không được rồi!';
            s.boy.headLookTarget = exactStem;
            s.girl.carryingBasket = true;
            s.girl.expression = 'laughing';
            s.girl.headLookTarget = { x: s.boy.x, y: GROUND_Y - 122 };
            s.basketPos.visible = false;
          } else {
            // Bạn nữ cười khúc khích chỉ sang quả khác; bạn nam quay sang nhận mục tiêu mới!
            const swp = (t - 1.0) / (dur - 1.0);
            if (!hr.switchGirlSpoke) {
              hr.switchGirlSpoke = true;
              soundEngine.playGiggle();
            }
            s.boy.kneeSquash = 0;
            s.boy.poleTip = {
              x: lerp(boyRestTip.x, exactStem.x, 0.25),
              y: lerp(boyRestTip.y, exactStem.y + 88, Math.max(0, 1 - swp * 1.6)),
            };
            s.girl.carryingBasket = false;
            s.basketPos.visible = true;
            s.girl.pointingUp = true;
            s.girl.facing = nextMango.stemX >= s.girl.x ? 1 : -1;
            s.girl.headLookTarget = nextStem;
            s.girl.expression = 'cheeky';
            s.girl.isTalking = swp < 0.58;
            s.girl.speechText =
              swp < 0.68 ? 'Hì hì, bỏ qua đi! Chuyển sang quả bên kia kìa!' : null;

            if (swp >= 0.48) {
              if (!hr.switchBoySpoke) {
                hr.switchBoySpoke = true;
                soundEngine.playSelectChime();
              }
              s.targetMango = nextMango;
              s.boy.facing = nextMango.stemX >= s.boy.x ? 1 : -1;
              s.boy.headLookTarget = nextStem;
              s.boy.expression = 'excited';
              s.boy.isTalking = true;
              s.boy.speechText = 'Ừ nhỉ! Tớ chuyển sang hái quả bên kia thôi!';
            } else {
              s.boy.isTalking = false;
              s.boy.speechText = null;
            }
          }

          if (t >= dur) {
            // Chốt chuyển mục tiêu sang quả xoài mới & di chuyển sang hái thành công!
            const pos = computeHarvestPositions(nextMango, s.boy.x, s.girl.x, trees);
            hr.leadMango = nextMango;
            hr.batchMangoes = hr.fallbackBatchMangoes;
            hr.hasSwitchedMango = true;
            hr.boyStartX = s.boy.x;
            hr.girlStartX = s.girl.x;
            hr.boyTargetX = pos.boyTargetX;
            hr.basketTargetX = pos.basketTargetX;
            hr.girlTargetX = pos.girlTargetX;
            hr.moveDuration = pos.moveDuration;
            hr.lastStepIndex = 0;
            hr.phase = 'POSITIONING';
            hr.phaseElapsed = 0;

            s.targetMango = nextMango;
            s.boy.poleTip = null;
            s.boy.kneeSquash = 0;
            s.boy.isTalking = false;
            s.boy.speechText = null;
            s.girl.pointingUp = false;
            s.girl.isTalking = false;
            s.girl.speechText = null;
          }
        } else if (hr.phase === 'DROPPING_TO_POUCH') {
          const pouchCatchY = mango.stemY + 38;
          s.boy.poleTip = { x: mango.stemX, y: mango.stemY + 10 };
          hr.dropVy += 2200 * dt;
          hr.dropY += hr.dropVy * dt;
          hr.dropRot += 180 * dt;

          if (hr.dropY >= pouchCatchY) {
            if (!hr.popPlayed) {
              hr.popPlayed = true;
              soundEngine.playMangoPop();
              spawnCanopyLeaves(mango.stemX, mango.stemY, 8);
              s.boy.pouchSquash = 1;
            }
            s.fallingMangoPos = null;
            s.boy.mangoInPouch = true;
            s.boy.expression = 'excited';
            if (hr.phaseElapsed >= 0.16) {
              // Keep basket held firmly in Girl's hands at waist height to receive the mango directly!
              s.girl.carryingBasket = true;
              s.girl.animState = 'CATCH_MANGO';
              s.girl.facing = s.boy.x >= s.girl.x ? 1 : -1;
              s.basketPos = { x: hr.basketTargetX, y: GROUND_Y + 6, visible: false };
              hr.phase = 'LOWERING_TO_BASKET';
              hr.phaseElapsed = 0;
            }
          } else {
            s.fallingMangoPos = { x: mango.stemX, y: hr.dropY, rotation: hr.dropRot };
          }
        } else if (hr.phase === 'LOWERING_TO_BASKET') {
          // Scene 6 Step 5 & Scene 7 Start: Boy lowers pole steadily into Girl's held bamboo basket!
          const dur = 0.42;
          const p = Math.min(1, hr.phaseElapsed / dur);
          const e = easeInOut(p);
          const girlFacingBoy: 1 | -1 = s.boy.x >= s.girl.x ? 1 : -1;
          s.girl.facing = girlFacingBoy;
          s.girl.carryingBasket = true;
          s.girl.animState = 'CATCH_MANGO';
          s.basketPos.visible = false;

          const heldBasketMouth = {
            x: s.girl.x + girlFacingBoy * 39,
            y: GROUND_Y - 76,
          };
          s.boy.animState = 'PICK_MANGO';
          s.boy.facing = s.girl.x >= s.boy.x ? 1 : -1;
          s.boy.poleTip = {
            x: lerp(mango.stemX, heldBasketMouth.x, e),
            y: lerp(mango.stemY + 10, heldBasketMouth.y, e),
          };
          s.boy.headLookTarget = p > 0.72 ? { x: s.girl.x, y: GROUND_Y - 132 } : s.boy.poleTip;
          s.boy.mangoInPouch = p < 0.9;
          s.boy.expression = p > 0.65 ? 'laughing' : 'excited';
          s.boy.nodAmount = p > 0.65 ? 0.65 : 0;
          s.boy.kneeSquash = (1 - e) * 0.22;

          // Girl bends gently forward to catch the mango directly into her held basket!
          s.girl.headLookTarget = p > 0.78 ? { x: s.boy.x, y: GROUND_Y - 132 } : s.boy.poleTip;
          s.girl.bendingDown = p > 0.3 ? Math.sin(((p - 0.3) / 0.7) * Math.PI) * 0.18 : 0;
          s.girl.expression = p > 0.78 ? 'laughing' : 'excited';

          if (p >= 1) {
            soundEngine.playMangoPop();
            s.boy.mangoInPouch = false;
            s.boy.poleTip = null;
            s.boy.kneeSquash = 0;
            s.boy.nodAmount = 0;
            s.girl.bendingDown = 0;
            // Weight-bounce spring when the mango lands in Girl's bamboo basket!
            s.girl.basketBounce = 1;
            if (hr.gag === 'JOY_JUMP') {
              s.girl.carryingBasket = false;
              s.basketPos = { x: hr.basketTargetX, y: GROUND_Y + 6, visible: true };
              hr.phase = 'JOY_JUMP';
              hr.phaseElapsed = 0;
              hr.gigglePlayed = false;
            } else {
              hr.phase = 'GIRL_PICKS_FROM_BASKET';
              hr.phaseElapsed = 0;
            }
          }
        } else if (hr.phase === 'JOY_JUMP') {
          const dur = 0.76;
          const p = Math.min(1, hr.phaseElapsed / dur);
          if (!hr.gigglePlayed) {
            hr.gigglePlayed = true;
            soundEngine.playGiggle();
          }
          // Desynchronized joyful hops so Boy and Girl jump with organic lively energy!
          s.boy.yOffset = Math.abs(Math.sin(p * Math.PI * 2)) * 44;
          s.girl.yOffset = Math.abs(Math.sin(Math.max(0, p - 0.12) * Math.PI * 2)) * 48;
          s.boy.holdingPole = false;
          s.boy.holdingSaltJar = false;
          s.boy.bothHandsUp = true;
          s.boy.animState = 'CELEBRATE';
          s.boy.expression = 'laughing';
          s.girl.animState = 'CELEBRATE';
          s.girl.expression = 'laughing';
          s.girl.carryingBasket = false;
          s.girl.isClapping = true;
          s.boy.speechText = 'Hoan hô! Trúng quả xoài ngon rồi!';

          if (p >= 1) {
            s.boy.yOffset = 0;
            s.girl.yOffset = 0;
            s.boy.bothHandsUp = false;
            s.girl.isClapping = false;
            s.boy.speechText = null;
            hr.phase = 'GIRL_PICKS_FROM_BASKET';
            hr.phaseElapsed = 0;
          }
        } else if (hr.phase === 'GIRL_PICKS_FROM_BASKET') {
          // Phase 2: Girl lifts the golden mango with BOTH hands to chest height & gently rotates it to admire,
          // bends down to place it neatly into the bamboo basket, then lifts the basket slightly to proudly show it off!
          const dur = 1.02;
          const p = Math.min(1, hr.phaseElapsed / dur);
          const girlFacingBoy: 1 | -1 = s.boy.x >= s.girl.x ? 1 : -1;
          const setDownBasketX = Math.max(200, Math.min(1400, s.girl.x + girlFacingBoy * 44));

          s.boy.holdingPole = false;
          s.boy.holdingSaltJar = false;
          s.boy.facing = s.girl.x >= s.boy.x ? 1 : -1;
          s.boy.headLookTarget = { x: s.girl.x, y: GROUND_Y - 128 };
          s.boy.animState = 'IDLE';
          s.boy.expression = 'laughing';
          s.boy.nodAmount = p < 0.65 ? 0.55 : 0.25;
          s.boy.wavingHand = p >= 0.72;

          s.girl.facing = girlFacingBoy;

          if (p < 0.44) {
            // Beat 1: Girl holds the golden mango in BOTH hands at chest height & gently rotates it to admire!
            s.girl.carryingBasket = false;
            s.girl.bendingDown = 0;
            s.girl.holdingMangoBothHands = true;
            s.girl.holdingMangoUp = false;
            s.girl.holdingMangoGlow = false;
            s.girl.animState = 'TALK';
            s.girl.expression = 'excited';
            s.girl.isTalking = true;
            s.girl.nodAmount = 0.35;
            s.girl.headLookTarget = { x: s.girl.x + girlFacingBoy * 34, y: GROUND_Y - 114 };
            s.girl.speechText = 'Quả xoài vàng ươm đẹp quá! Đặt vào giỏ nào!';
            s.basketPos = { x: setDownBasketX, y: GROUND_Y + 6, visible: true };
          } else if (p < 0.72) {
            // Beat 2: Girl gently bends down and places the mango neatly into the bamboo basket!
            const bp = (p - 0.44) / 0.28;
            s.girl.carryingBasket = false;
            s.girl.holdingMangoBothHands = bp < 0.45;
            s.girl.bendingDown = Math.sin(bp * Math.PI) * 0.78;
            s.girl.animState = 'PICK_MANGO';
            s.girl.expression = 'happy';
            s.girl.isTalking = false;
            s.girl.nodAmount = 0;
            s.girl.headLookTarget = { x: setDownBasketX, y: GROUND_Y - 34 };
            s.girl.speechText = null;
            s.basketPos = { x: setDownBasketX, y: GROUND_Y + 6, visible: true };
          } else {
            // Beat 3: Girl slightly lifts the bamboo basket to show off the freshly picked mangoes!
            const sp = (p - 0.72) / 0.28;
            s.girl.carryingBasket = true;
            s.girl.holdingMangoBothHands = false;
            s.girl.bendingDown = 0;
            s.girl.basketBounce = Math.sin(sp * Math.PI) * 0.45;
            s.girl.animState = 'CATCH_MANGO';
            s.girl.expression = sp < 0.45 ? 'surprised' : 'laughing';
            s.girl.nodAmount = 0.55;
            s.girl.isTalking = true;
            s.girl.headLookTarget = { x: s.boy.x, y: GROUND_Y - 132 };
            s.girl.speechText = 'Xem giỏ xoài của tụi mình này! Gọi tên ai nhé!';
            s.basketPos = { x: setDownBasketX, y: GROUND_Y + 6, visible: false };
          }

          if (p >= 1) {
            s.boy.nodAmount = 0;
            s.boy.wavingHand = false;
            s.girl.bendingDown = 0;
            s.girl.carryingBasket = false;
            s.girl.nodAmount = 0;
            s.girl.isTalking = false;
            s.girl.speechText = null;
            s.basketPos = { x: setDownBasketX, y: GROUND_Y + 6, visible: true };
            if (hr.gag === 'HIDE_MANGO') {
              s.girl.holdingMangoBothHands = false;
              hr.phase = 'GAG_HIDE_MANGO';
              hr.phaseElapsed = 0;
              soundEngine.playDialogueBlip('boy');
            } else {
              hr.phase = 'CELEBRATING_REVEAL';
              hr.phaseElapsed = 0;
              hr.glowPlayed = false;
            }
          }
        } else if (hr.phase === 'GAG_HIDE_MANGO') {
          const dur = 1.45;
          const p = Math.min(1, hr.phaseElapsed / dur);
          s.girl.holdingMangoBothHands = false;
          s.girl.hidingMangoBehindBack = true;
          s.girl.expression = 'cheeky';
          s.girl.speechText = p > 0.6 ? 'Hì hì, đố bạn tìm thấy!' : null;
          s.boy.expression = 'confused';
          s.boy.speechText = 'Ủa? Quả xoài đâu mất tiêu rồi?!';

          if (p >= 1) {
            s.girl.hidingMangoBehindBack = false;
            s.girl.speechText = null;
            s.boy.speechText = null;
            hr.phase = 'CELEBRATING_REVEAL';
            hr.phaseElapsed = 0;
            hr.glowPlayed = false;
          }
        } else if (hr.phase === 'CELEBRATING_REVEAL') {
          // Phase 3 — Cùng vui mừng:
          // Beat 1 (0..0.36): Look at each other & laugh -> Boy raises ONE hand celebrating, Girl claps TWICE!
          // Beat 2 (0.36..0.68): Both bend knees briefly & do a joyful light hop (slightly staggered)!
          // Beat 3 (0.68..1.0): Both turn toward the viewer & wave warmly while revealing the lucky student!
          const dur = hr.gag === 'MAGIC_GLOW' ? 1.15 : 0.98;
          const p = Math.min(1, hr.phaseElapsed / dur);
          if (!hr.glowPlayed) {
            hr.glowPlayed = true;
            soundEngine.playMagicGlow();
          }
          const isCheerClapBeat = p < 0.36;
          const isJoyHopBeat = p >= 0.36 && p < 0.68;

          s.boy.holdingPole = false;
          s.boy.holdingSaltJar = false;
          s.boy.bothHandsUp = false;
          s.girl.carryingBasket = false;
          s.girl.holdingMangoGlow = true;

          if (isCheerClapBeat) {
            // Beat 1: Look at each other & smile warmly; Boy raises 1 hand cheering, Girl claps twice!
            s.boy.facing = s.girl.x >= s.boy.x ? 1 : -1;
            s.boy.facingViewer = false;
            s.boy.animState = 'CELEBRATE';
            s.boy.expression = 'laughing';
            s.boy.wavingHand = true;
            s.boy.isClapping = false;
            s.boy.kneeSquash = 0;
            s.boy.yOffset = 0;
            s.boy.nodAmount = 0.6;
            s.boy.isTalking = true;
            s.boy.headLookTarget = { x: s.girl.x, y: GROUND_Y - 130 };
            s.boy.speechText = 'Hoan hô! Hái trúng quả xoài may mắn rồi!';

            s.girl.facing = s.boy.x >= s.girl.x ? 1 : -1;
            s.girl.facingViewer = false;
            s.girl.animState = 'CLAP';
            s.girl.expression = 'laughing';
            s.girl.holdingMangoBothHands = false;
            s.girl.holdingMangoUp = false;
            s.girl.isClapping = true;
            s.girl.wavingHand = false;
            s.girl.yOffset = 0;
            s.girl.nodAmount = 0.45;
            s.girl.isTalking = false;
            s.girl.speechText = null;
            s.girl.headLookTarget = { x: s.boy.x, y: GROUND_Y - 130 };
            s.girl.headTiltExtra = 0;
          } else if (isJoyHopBeat) {
            // Beat 2: Brief knee-bend anticipation then light joyful hop!
            const hp = (p - 0.36) / 0.32;
            const boySquash = hp < 0.25 ? Math.sin((hp / 0.25) * Math.PI) * 0.45 : 0;
            const boyHop = hp >= 0.25 ? Math.sin(((hp - 0.25) / 0.75) * Math.PI) * 32 : 0;
            const girlHp = Math.max(0, Math.min(1, (hp - 0.08) / 0.92));
            const girlHop = girlHp >= 0.22 ? Math.sin(((girlHp - 0.22) / 0.78) * Math.PI) * 34 : 0;

            s.boy.facing = s.girl.x >= s.boy.x ? 1 : -1;
            s.boy.facingViewer = false;
            s.boy.animState = 'CELEBRATE';
            s.boy.expression = 'laughing';
            s.boy.wavingHand = true;
            s.boy.isClapping = false;
            s.boy.kneeSquash = boySquash;
            s.boy.yOffset = boyHop;
            s.boy.nodAmount = 0;
            s.boy.isTalking = false;
            s.boy.speechText = null;

            s.girl.facing = s.boy.x >= s.girl.x ? 1 : -1;
            s.girl.facingViewer = false;
            s.girl.animState = 'CELEBRATE';
            s.girl.expression = 'laughing';
            s.girl.holdingMangoBothHands = false;
            s.girl.holdingMangoUp = true;
            s.girl.isClapping = false;
            s.girl.wavingHand = false;
            s.girl.yOffset = girlHop;
            s.girl.nodAmount = 0;
            s.girl.isTalking = false;
            s.girl.speechText = null;
          } else {
            // Beat 3: Turn toward the viewer and wave cheerfully!
            s.boy.animState = 'WAVE';
            s.boy.expression = 'laughing';
            s.boy.isClapping = false;
            s.boy.facingViewer = true;
            s.boy.wavingHand = true;
            s.boy.kneeSquash = 0;
            s.boy.yOffset = 0;
            s.boy.isTalking = false;
            s.boy.speechText = null;

            s.girl.animState = 'WAVE';
            s.girl.expression = 'laughing';
            s.girl.holdingMangoBothHands = false;
            s.girl.holdingMangoUp = true;
            s.girl.isClapping = false;
            s.girl.facingViewer = true;
            s.girl.wavingHand = true;
            s.girl.yOffset = 0;
            s.girl.isTalking = true;
            s.girl.speechText = 'Xin mời bạn bước lên trả lời câu hỏi nào!';
            s.girl.headTiltExtra = 0;
          }

          if (p >= 1) {
            hr.active = false;
            s.boy.yOffset = 0;
            s.girl.yOffset = 0;
            s.boy.kneeSquash = 0;
            s.boy.bothHandsUp = false;
            s.boy.isClapping = false;
            s.boy.isTalking = false;
            s.boy.speechText = null;
            s.boy.facingViewer = true;
            s.boy.wavingHand = true;
            s.girl.isClapping = false;
            s.girl.isTalking = false;
            s.girl.speechText = null;
            s.girl.holdingMangoBothHands = false;
            s.girl.holdingMangoUp = true;
            s.girl.facingViewer = true;
            s.girl.wavingHand = true;
            s.phase = 'CELEBRATING_REVEAL';
            visualRef.current = s;
            setVisual(s);
            finalizeHarvestBatch(hr.batchMangoes);
            rafId = window.requestAnimationFrame(tick);
            return;
          }
        }

        s.phase = hr.phase;
        visualRef.current = s;
        setVisual(s);
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [finalizeHarvestBatch, spawnCanopyLeaves, spawnLawnImpactBurst, trees]);

  const unpickedMangoes = useMemo(() => mangoes.filter((m) => !m.picked), [mangoes]);
  const isAnimating =
    isStoryPlaying ||
    sceneMode === 'INTRO_PLAYING' ||
    (visual.phase !== 'IDLE' && visual.phase !== 'CELEBRATING_REVEAL');

  const canPickMango =
    sceneMode === 'ORCHARD' &&
    roundStatus === 'PLAYING' &&
    !isAnimating &&
    unpickedMangoes.length > 0;

  const startHarvesting = useCallback(
    (clickedMango: MangoItem, autoChoose = false) => {
      if (
        clickedMango.picked ||
        harvestRef.current.active ||
        sceneMode !== 'ORCHARD' ||
        roundStatus !== 'PLAYING'
      ) {
        return;
      }

      soundEngine.playSelectChime();

      const targetBatchSize = Math.min(pickCount, unpickedMangoes.length);
      const otherCandidates = unpickedMangoes.filter((m) => m.id !== clickedMango.id);
      const others = fisherYatesShuffle(otherCandidates).slice(
        0,
        Math.max(0, targetBatchSize - 1)
      );
      const batchMangoes = [clickedMango, ...others];

      // Pick a visually distinct fallback mango in case STUCK_SWITCH_MANGO occurs
      let fallbackMango: MangoItem | null = null;
      let fallbackBatchMangoes: MangoItem[] = batchMangoes;
      if (otherCandidates.length > 0) {
        const distant = otherCandidates.filter(
          (m) => Math.hypot(m.x - clickedMango.x, m.y - clickedMango.y) >= 135
        );
        const switchPool = distant.length > 0 ? distant : otherCandidates;
        fallbackMango = pickRandomItem(switchPool);
        const fallbackRest = fisherYatesShuffle(
          otherCandidates.filter((m) => m.id !== fallbackMango!.id)
        ).slice(0, Math.max(0, targetBatchSize - 1));
        fallbackBatchMangoes = [fallbackMango, ...fallbackRest];
      }

      // Build 2–3 scanning candidates for Boy's autonomous choosing phase
      const scanPool = fisherYatesShuffle(otherCandidates).slice(0, 2);
      const scanCandidates = [...scanPool, clickedMango];

      const pos = computeHarvestPositions(
        clickedMango,
        visualRef.current.boy.x,
        visualRef.current.girl.x,
        trees
      );
      const gag = drawNextHarvestGag(Boolean(fallbackMango));

      const initialPhase: HarvestPhase = autoChoose ? 'BOY_CHOOSING' : 'LOOKING';

      harvestRef.current = {
        active: true,
        autoChoose,
        scanCandidates,
        lastScanIdx: -1,
        leadMango: clickedMango,
        batchMangoes,
        fallbackMango,
        fallbackBatchMangoes,
        hasSwitchedMango: false,
        gag,
        phase: initialPhase,
        phaseElapsed: 0,
        boyStartX: visualRef.current.boy.x,
        boyTargetX: pos.boyTargetX,
        girlStartX: visualRef.current.girl.x,
        girlTargetX: pos.girlTargetX,
        basketTargetX: pos.basketTargetX,
        moveDuration: pos.moveDuration,
        lastStepIndex: 0,
        dropY: clickedMango.y,
        dropVy: 0,
        dropRot: clickedMango.rotation,
        popPlayed: false,
        gigglePlayed: false,
        sneezePlayed: false,
        glowPlayed: false,
        stuckBoingPlayed: false,
        switchGirlSpoke: false,
        switchBoySpoke: false,
        missedDir: 1,
        missedLandX: pos.girlTargetX + 116,
        missedGirlStartX: pos.girlTargetX,
        missedBounce1Played: false,
        missedBounce2Played: false,
        missedPickupPlayed: false,
      };

      const startVisual = structuredClone(visualRef.current);
      startVisual.phase = initialPhase;
      startVisual.activeGag = gag;
      startVisual.targetMango = autoChoose ? scanCandidates[0] : clickedMango;
      startVisual.boy.speechText = null;
      startVisual.girl.speechText = null;
      startVisual.boy.isClapping = false;
      startVisual.boy.bothHandsUp = false;
      startVisual.boy.pointingForward = false;
      startVisual.boy.facingViewer = false;
      startVisual.boy.wavingHand = false;
      startVisual.girl.isClapping = false;
      startVisual.girl.facingViewer = false;
      startVisual.girl.wavingHand = false;
      startVisual.girl.basketBounce = 0;
      startVisual.girl.holdingMangoBothHands = false;
      startVisual.girl.holdingMangoUp = false;
      startVisual.girl.holdingMangoGlow = false;
      startVisual.boy.holdingPole = true;
      startVisual.boy.holdingSaltJar = false;
      startVisual.boy.showingSaltJar = false;
      visualRef.current = startVisual;
      setVisual(startVisual);
    },
    [drawNextHarvestGag, pickCount, roundStatus, sceneMode, trees, unpickedMangoes]
  );

  const handlePickRandom = useCallback(() => {
    if (!canPickMango || unpickedMangoes.length === 0) return;
    const chosen = pickRandomItem(unpickedMangoes);
    startHarvesting(chosen, true);
  }, [canPickMango, startHarvesting, unpickedMangoes]);

  // Allow teacher 2.4s to click any specific mango on the tree, or let Boy auto-choose & harvest hands-free!
  useEffect(() => {
    if (
      !canPickMango ||
      isListModalOpen ||
      isCalledModalOpen ||
      isQuestionBankOpen ||
      isSpeedMenuOpen ||
      isClassMenuOpen ||
      isQuestionSetMenuOpen ||
      unpickedMangoes.length === 0
    ) {
      return;
    }
    const timer = window.setTimeout(() => {
      handlePickRandom();
    }, Math.round(1250 / playbackSpeed));
    return () => window.clearTimeout(timer);
  }, [
    canPickMango,
    handlePickRandom,
    isCalledModalOpen,
    isClassMenuOpen,
    isListModalOpen,
    isQuestionBankOpen,
    isQuestionSetMenuOpen,
    isSpeedMenuOpen,
    playbackSpeed,
    unpickedMangoes.length,
    pickCount,
  ]);

  const handleContinueNext = useCallback(() => {
    setRevealedBatch([]);
    const remainingAfter = mangoes.filter((m) => !m.picked).length;
    if (remainingAfter === 0) {
      setRoundStatus('FINISHED');
      soundEngine.playGrandVictory();
      const vic = makeOrchardIdleState(trees.length > 1);
      vic.boy.animState = 'CELEBRATE';
      vic.boy.x = 690;
      vic.boy.holdingPole = false;
      vic.boy.facingViewer = true;
      vic.boy.bothHandsUp = true;
      vic.boy.expression = 'laughing';
      vic.girl.animState = 'CELEBRATE';
      vic.girl.x = 870;
      vic.girl.facingViewer = true;
      vic.girl.holdingBasketUp = true;
      vic.girl.expression = 'laughing';
      vic.basketPos.visible = false;
      visualRef.current = vic;
      setVisual(vic);
    } else {
      setRoundStatus('PLAYING');
      setOrchardIdle(trees.length > 1);
    }
  }, [mangoes, setOrchardIdle, trees.length]);

  const handleUndoLastPick = useCallback(() => {
    if (isAnimating || calledRecords.length === 0) return;
    const lastBatchId = calledRecords[calledRecords.length - 1].batchId;
    const removedIds = new Set(
      calledRecords.filter((r) => r.batchId === lastBatchId).map((r) => r.mangoId)
    );
    soundEngine.playUndoSound();
    setCalledRecords((prev) => prev.filter((r) => r.batchId !== lastBatchId));
    setMangoes((prev) =>
      prev.map((m) => (removedIds.has(m.id) ? { ...m, picked: false } : m))
    );
    setRevealedBatch([]);
    setRoundStatus('PLAYING');
    setOrchardIdle(trees.length > 1);
  }, [calledRecords, isAnimating, setOrchardIdle, trees.length]);

  const handleRefreshRound = useCallback(() => {
    if (isAnimating) return;
    buildNewRound(presentStudents, true);
    soundEngine.playBirdChirp();
  }, [buildNewRound, isAnimating, presentStudents]);

  const handleEndSession = useCallback(() => {
    if (isAnimating) return;
    setRevealedBatch([]);
    setSceneMode('ORCHARD');
    setRoundStatus('ENDED_SUMMARY');
    soundEngine.playGrandVictory();
    const vic = makeOrchardIdleState(trees.length > 1);
    vic.boy.animState = 'WAVE';
    vic.boy.x = 690;
    vic.boy.holdingPole = false;
    vic.boy.facingViewer = true;
    vic.boy.wavingHand = true;
    vic.boy.expression = 'laughing';
    vic.girl.animState = 'WAVE';
    vic.girl.x = 870;
    vic.girl.facingViewer = true;
    vic.girl.holdingBasketUp = true;
    vic.girl.wavingHand = true;
    vic.girl.expression = 'laughing';
    vic.basketPos.visible = false;
    visualRef.current = vic;
    setVisual(vic);
  }, [isAnimating, trees.length]);

  const persistClasses = useCallback((nextClasses: ClassGroup[], nextActiveId?: string) => {
    setClasses(nextClasses);
    try {
      window.localStorage.setItem(STORAGE_CLASSES_KEY, JSON.stringify(nextClasses));
    } catch {
      // ignore storage quota
    }
    if (nextActiveId !== undefined) {
      setActiveClassId(nextActiveId);
      try {
        window.localStorage.setItem(STORAGE_ACTIVE_CLASS_KEY, nextActiveId);
      } catch {
        // ignore
      }
    }
  }, []);

  const handleSelectClass = useCallback(
    (classId: string) => {
      if (isAnimating) return;
      const found = classes.find((c) => c.id === classId);
      if (!found) return;
      const nextPresent = getPresentStudentsForClass(found);
      setActiveClassId(found.id);
      try {
        window.localStorage.setItem(STORAGE_ACTIVE_CLASS_KEY, found.id);
        window.localStorage.setItem(STORAGE_STUDENTS_KEY, JSON.stringify(found.students));
      } catch {
        // ignore
      }
      setPickCount((prev) => Math.max(1, Math.min(prev, Math.max(1, nextPresent.length))));
      buildNewRound(nextPresent, sceneMode === 'ORCHARD');
    },
    [buildNewRound, classes, isAnimating, sceneMode]
  );

  const handleSaveClassStudents = useCallback(
    (classId: string, className: string, nextStudents: string[]) => {
      const validSet = new Set(nextStudents);
      const nextClasses = classes.map((c) =>
        c.id === classId
          ? {
              ...c,
              name: className,
              students: nextStudents,
              absentStudents: (c.absentStudents ?? []).filter((name) => validSet.has(name)),
            }
          : c
      );
      const updatedClass = nextClasses.find((c) => c.id === classId);
      const nextPresent = getPresentStudentsForClass(updatedClass);
      persistClasses(nextClasses, classId);
      try {
        window.localStorage.setItem(STORAGE_STUDENTS_KEY, JSON.stringify(nextStudents));
      } catch {
        // ignore
      }
      setPickCount((prev) => Math.max(1, Math.min(prev, Math.max(1, nextPresent.length))));
      buildNewRound(nextPresent, true);
    },
    [buildNewRound, classes, persistClasses]
  );

  const handleUpdateAbsentStudents = useCallback(
    (classId: string, nextAbsentStudents: string[]) => {
      const nextClasses = classes.map((c) =>
        c.id === classId ? { ...c, absentStudents: nextAbsentStudents } : c
      );
      persistClasses(nextClasses);

      if (classId === activeClass?.id) {
        const updatedClass = nextClasses.find((c) => c.id === classId);
        const nextPresent = getPresentStudentsForClass(updatedClass);
        const absentSet = new Set(nextAbsentStudents);
        setPickCount((prev) => Math.max(1, Math.min(prev, Math.max(1, nextPresent.length))));

        if (calledRecords.length === 0) {
          buildNewRound(nextPresent, sceneMode === 'ORCHARD');
        } else {
          const existingNames = new Set(mangoes.map((m) => m.studentName));
          const hasNewlyPresentStudent = nextPresent.some((name) => !existingNames.has(name));
          if (hasNewlyPresentStudent) {
            buildNewRound(nextPresent, true);
          } else {
            setMangoes((prev) => prev.filter((m) => !absentSet.has(m.studentName)));
            setCalledRecords((prev) => prev.filter((r) => !absentSet.has(r.studentName)));
          }
        }
      }
    },
    [activeClass?.id, buildNewRound, calledRecords.length, classes, mangoes, persistClasses, sceneMode]
  );

  const handleCreateClass = useCallback(
    (className: string, starterStudents: string[]) => {
      const created: ClassGroup = {
        id: `class-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        name: className,
        students: starterStudents,
        absentStudents: [],
      };
      const nextClasses = [...classes, created];
      persistClasses(nextClasses, created.id);
      try {
        window.localStorage.setItem(STORAGE_STUDENTS_KEY, JSON.stringify(starterStudents));
      } catch {
        // ignore
      }
      buildNewRound(starterStudents, sceneMode === 'ORCHARD');
    },
    [buildNewRound, classes, persistClasses, sceneMode]
  );

  const handleDeleteClass = useCallback(
    (classId: string) => {
      if (classes.length <= 1) return;
      const remaining = classes.filter((c) => c.id !== classId);
      const nextActive = remaining[0];
      const nextPresent = getPresentStudentsForClass(nextActive);
      persistClasses(remaining, nextActive.id);
      buildNewRound(nextPresent, sceneMode === 'ORCHARD');
    },
    [buildNewRound, classes, persistClasses, sceneMode]
  );

  const handlePickCountInputChange = useCallback(
    (rawVal: string) => {
      setPickCountDraft(rawVal);
      const parsed = parseInt(rawVal, 10);
      if (!Number.isNaN(parsed) && parsed >= 1) {
        setPickCount(Math.max(1, Math.min(Math.max(1, presentStudents.length), parsed)));
      }
    },
    [presentStudents.length]
  );

  const handlePickCountInputBlur = useCallback(() => {
    const parsed = parseInt(pickCountDraft, 10);
    const clamped = Number.isNaN(parsed)
      ? 1
      : Math.max(1, Math.min(Math.max(1, presentStudents.length), parsed));
    setPickCount(clamped);
    setPickCountDraft(String(clamped));
  }, [pickCountDraft, presentStudents.length]);

  const handleUpdateCustomMedia = useCallback((nextMedia: CustomMedia) => {
    setCustomMedia(nextMedia);
    setBgError(false);
    try {
      window.localStorage.setItem(STORAGE_MEDIA_KEY, JSON.stringify(nextMedia));
    } catch {
      // keep in memory
    }
  }, []);

  const handleToggleFullscreen = useCallback(async () => {
    setIsSpeedMenuOpen(false);
    setIsClassMenuOpen(false);
    setIsQuestionSetMenuOpen(false);
    if (!isFullscreen) {
      setIsFullscreen(true);
      try {
        if (!document.fullscreenElement) {
          await (stageRef.current || document.documentElement).requestFullscreen();
        }
      } catch {
        // Fallback to clean in-viewport presentation fullscreen mode cleanly
      }
    } else {
      setIsFullscreen(false);
      try {
        if (document.fullscreenElement) {
          await document.exitFullscreen();
        }
      } catch {
        // ignore
      }
    }
  }, [isFullscreen]);

  const totalRosterStudents = students.length;
  const absentCount = absentStudents.length;
  const totalStudents = presentStudents.length;
  const pickedCount = calledRecords.length;
  const remainingCount = unpickedMangoes.length;
  const isIntro = sceneMode === 'INTRO_READY' || sceneMode === 'INTRO_PLAYING';
  const activeBackdrop = isIntro
    ? SCHOOLYARD_BACKDROP_SRC
    : customMedia.backgroundDataUrl || ORCHARD_BACKDROP_SRC;

  // Playful synchronized idle micro-interactions so the two Chibi characters feel vividly alive!
  let renderedBoy: BoyChibiState = visual.boy;
  let renderedGirl: GirlChibiState = visual.girl;

  if (sceneMode === 'INTRO_READY') {
    const cycle = timeSec % 5.4;
    const boyPlayfulBeat = cycle < 2.4;
    const girlPlayfulBeat = cycle >= 2.2 && cycle < 4.7;
    renderedBoy = {
      ...visual.boy,
      wavingHand: boyPlayfulBeat,
      showingSaltJar: true,
      expression: boyPlayfulBeat ? 'laughing' : 'excited',
      headTiltExtra: boyPlayfulBeat ? 5.5 : 1.5,
      headLookTarget: { x: visual.girl.x, y: GROUND_Y - 122 },
    };
    renderedGirl = {
      ...visual.girl,
      wavingHand: girlPlayfulBeat,
      expression: girlPlayfulBeat ? 'excited' : 'happy',
      headTiltExtra: girlPlayfulBeat ? -6 : -1.5,
      headLookTarget: { x: visual.boy.x, y: GROUND_Y - 122 },
    };
  } else if (
    sceneMode === 'ORCHARD' &&
    !isStoryPlaying &&
    visual.phase === 'IDLE' &&
    roundStatus === 'PLAYING'
  ) {
    const idleCycle = timeSec % 7.6;
    if (idleCycle < 2.7) {
      // Both look curiously up at the swaying green mangoes together!
      renderedBoy = {
        ...visual.boy,
        headLookTarget: { x: 800, y: 265 },
        expression: 'excited',
      };
      renderedGirl = {
        ...visual.girl,
        headLookTarget: { x: 800, y: 265 },
        expression: 'happy',
      };
    } else if (idleCycle < 5.0) {
      // Playfully glance at each other & share a cheerful smile / laugh!
      const sharedGiggle = idleCycle > 3.25 && idleCycle < 4.35;
      renderedBoy = {
        ...visual.boy,
        headLookTarget: { x: visual.girl.x, y: GROUND_Y - 122 },
        headTiltExtra: sharedGiggle ? 5 : 2,
        expression: sharedGiggle ? 'laughing' : 'happy',
      };
      renderedGirl = {
        ...visual.girl,
        headLookTarget: { x: visual.boy.x, y: GROUND_Y - 122 },
        headTiltExtra: sharedGiggle ? -6 : -2,
        expression: sharedGiggle ? 'laughing' : 'excited',
      };
    }
  }

  return (
    <div
      ref={stageRef}
      className="flex h-screen w-screen flex-col overflow-hidden bg-[#dff0d2] text-[#1f3318] select-none"
    >
      {/* === TOP CONTROL BAR (Hidden in Fullscreen; Fullscreen shows ONLY: Bắt đầu, Tốc độ, Số trái, Chọn lớp) === */}
      {!isFullscreen && (
        <header className="z-30 flex min-h-14 shrink-0 flex-wrap items-center justify-between gap-x-2 gap-y-1.5 border-b border-lime-200/90 bg-[#FFFDF6]/96 px-3 py-1.5 shadow-xs backdrop-blur-sm">
          <div className="flex items-center gap-1.5 whitespace-nowrap shrink-0">
            <span className="font-display text-base font-extrabold tracking-tight text-[#244D12] 2xl:text-xl">
              <span className="2xl:hidden">Xoài Xanh</span>
              <span className="hidden 2xl:inline">Xoài Xanh Muối Tây Ninh</span>
            </span>
          </div>

          <nav className="flex flex-wrap items-center gap-1" aria-label="Thanh chức năng">
            <button
              type="button"
              onClick={handleStartIntro}
              disabled={isAnimating}
              title="Xem cảnh mở đầu sân trường & bắt đầu"
              className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-semibold text-[#2E481B] transition-colors hover:bg-lime-100 disabled:opacity-45 whitespace-nowrap shrink-0 cursor-pointer xl:text-sm"
            >
              <Play className="h-3.5 w-3.5 text-emerald-700" />
              Bắt đầu
            </button>

            <button
              type="button"
              onClick={() => {
                setListModalInitialTab('students');
                setIsListModalOpen(true);
              }}
              disabled={isAnimating}
              className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-semibold text-[#2E481B] transition-colors hover:bg-lime-100 disabled:opacity-45 whitespace-nowrap shrink-0 cursor-pointer xl:text-sm"
            >
              <Users className="h-3.5 w-3.5 text-emerald-700" />
              Nhập danh sách
            </button>

            {/* Điểm danh học sinh vắng */}
            <button
              type="button"
              onClick={() => {
                setListModalInitialTab('attendance');
                setIsListModalOpen(true);
              }}
              disabled={isAnimating}
              title="Điểm danh lớp — học sinh vắng sẽ không xuất hiện trên cây xoài"
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2 py-1.5 text-xs font-bold transition-colors disabled:opacity-45 whitespace-nowrap shrink-0 cursor-pointer xl:text-sm ${
                absentCount > 0
                  ? 'border-rose-200 bg-rose-50/90 text-rose-800 hover:bg-rose-100'
                  : 'border-emerald-200 bg-emerald-50/80 text-emerald-900 hover:bg-emerald-100'
              }`}
            >
              <UserCheck className="h-3.5 w-3.5 text-emerald-700" />
              Điểm danh
              {absentCount > 0 && (
                <span className="rounded-md bg-rose-600 px-1.5 py-0.5 text-[10px] font-extrabold text-white tabular-nums">
                  Vắng {absentCount}
                </span>
              )}
            </button>

            {/* Chọn lớp (vertical dropdown) */}
            <div className="relative shrink-0" onClick={(e) => e.stopPropagation()}>
              <button
                type="button"
                disabled={isAnimating}
                onClick={() => {
                  setIsSpeedMenuOpen(false);
                  setIsQuestionSetMenuOpen(false);
                  setIsClassMenuOpen((v) => !v);
                }}
                className="inline-flex items-center gap-1 rounded-lg border border-lime-200 bg-lime-50/90 px-2 py-1.5 text-xs font-bold text-[#244D12] transition-colors hover:bg-lime-100 disabled:opacity-45 whitespace-nowrap cursor-pointer xl:text-sm"
                title="Chọn lớp học"
              >
                <GraduationCap className="h-3.5 w-3.5 text-emerald-700" />
                <span className="max-w-[82px] truncate">{activeClass?.name ?? 'Chọn lớp'}</span>
                <ChevronDown className="h-3.5 w-3.5 text-emerald-700" />
              </button>
              {isClassMenuOpen && (
                <div className="absolute top-full left-0 z-50 mt-1.5 w-52 overflow-hidden rounded-xl border border-lime-200 bg-white py-1 shadow-xl">
                  {classes.map((cls) => {
                    const presentInClass = getPresentStudentsForClass(cls).length;
                    const absentInClass = cls.students.length - presentInClass;
                    return (
                      <button
                        key={cls.id}
                        type="button"
                        onClick={() => {
                          setIsClassMenuOpen(false);
                          handleSelectClass(cls.id);
                        }}
                        className={`flex w-full items-center justify-between px-3 py-2 text-left text-xs font-bold transition-colors cursor-pointer ${
                          cls.id === activeClass?.id
                            ? 'bg-emerald-50 text-emerald-800'
                            : 'text-stone-700 hover:bg-lime-50'
                        }`}
                      >
                        <span className="truncate">{cls.name}</span>
                        <span className="ml-2 text-[11px] font-semibold text-stone-400 tabular-nums">
                          {absentInClass > 0
                            ? `${presentInClass}/${cls.students.length}`
                            : `${cls.students.length} HS`}
                        </span>
                      </button>
                    );
                  })}
                  <div className="my-1 border-t border-lime-100" />
                  <button
                    type="button"
                    onClick={() => {
                      setIsClassMenuOpen(false);
                      setListModalInitialTab('students');
                      setIsListModalOpen(true);
                    }}
                    className="flex w-full items-center gap-1.5 px-3 py-2 text-left text-xs font-extrabold text-emerald-700 hover:bg-emerald-50 cursor-pointer"
                  >
                    + Quản lý / Thêm lớp
                  </button>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={handleUndoLastPick}
              disabled={isAnimating || pickedCount === 0}
              className="inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-semibold text-[#2E481B] transition-colors hover:bg-lime-100 disabled:opacity-40 whitespace-nowrap shrink-0 cursor-pointer xl:text-sm"
            >
              <RotateCcw className="h-3.5 w-3.5 text-orange-600" />
              Chọn lại
            </button>

            <button
              type="button"
              onClick={handleRefreshRound}
              disabled={isAnimating}
              className="inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-semibold text-[#2E481B] transition-colors hover:bg-lime-100 disabled:opacity-45 whitespace-nowrap shrink-0 cursor-pointer xl:text-sm"
            >
              <RefreshCw className="h-3.5 w-3.5 text-amber-700" />
              Làm mới
            </button>

            <button
              type="button"
              onClick={handleEndSession}
              disabled={isAnimating}
              className="inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-semibold text-[#2E481B] transition-colors hover:bg-rose-50 hover:text-rose-800 disabled:opacity-45 whitespace-nowrap shrink-0 cursor-pointer xl:text-sm"
            >
              <Flag className="h-3.5 w-3.5 text-rose-600" />
              Kết thúc
            </button>

            {/* Chọn bộ câu hỏi (vertical dropdown) */}
            <div className="relative shrink-0" onClick={(e) => e.stopPropagation()}>
              <button
                type="button"
                onClick={() => {
                  setIsClassMenuOpen(false);
                  setIsSpeedMenuOpen(false);
                  setIsQuestionSetMenuOpen((v) => !v);
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-violet-200 bg-violet-50/90 px-2.5 py-1.5 text-xs font-bold text-violet-900 transition-colors hover:bg-violet-100 whitespace-nowrap cursor-pointer xl:text-sm"
                title="Chọn bộ câu hỏi đang dùng trên lớp"
              >
                <BookOpen className="h-3.5 w-3.5 text-violet-600 shrink-0" />
                <span className="max-w-[110px] truncate">
                  {activeQuestionSet ? activeQuestionSet.name : 'Chọn bộ câu hỏi'}
                </span>
                {activeQuestionSet && (
                  <span className="rounded-md bg-white px-1.5 py-0.5 text-[10px] font-extrabold text-violet-700 tabular-nums">
                    {activeQuestionSet.questions.length}
                  </span>
                )}
                <ChevronDown className="h-3.5 w-3.5 text-violet-600 shrink-0" />
              </button>
              {isQuestionSetMenuOpen && (
                <div className="absolute top-full right-0 z-50 mt-1.5 w-64 overflow-hidden rounded-xl border border-violet-200 bg-white py-1 shadow-xl">
                  <div className="border-b border-violet-100 px-3 py-1.5 text-[11px] font-extrabold uppercase tracking-wider text-violet-700">
                    Chọn bộ câu hỏi
                  </div>
                  {questionSets.length === 0 ? (
                    <div className="px-3 py-2.5 text-xs font-medium text-stone-500">
                      Chưa có bộ câu hỏi nào.
                    </div>
                  ) : (
                    <div className="max-h-60 overflow-y-auto">
                      {questionSets.map((setItem) => {
                        const isSelected = setItem.id === activeQuestionSet?.id;
                        return (
                          <button
                            key={setItem.id}
                            type="button"
                            onClick={() => {
                              handleSelectActiveQuestionSet(setItem.id);
                              setIsQuestionSetMenuOpen(false);
                            }}
                            className={`flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-xs font-bold transition-colors cursor-pointer ${
                              isSelected
                                ? 'bg-violet-50 text-violet-900'
                                : 'text-stone-700 hover:bg-violet-50/50'
                            }`}
                          >
                            <span className="flex min-w-0 items-center gap-1.5">
                              {isSelected && <Check className="h-3.5 w-3.5 shrink-0 text-violet-600" />}
                              <span className="truncate">{setItem.name}</span>
                            </span>
                            <span className="shrink-0 text-[11px] font-semibold text-stone-400 tabular-nums">
                              {setItem.questions.length} câu
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                  <div className="my-1 border-t border-violet-100" />
                  <button
                    type="button"
                    onClick={() => {
                      setIsQuestionSetMenuOpen(false);
                      setIsQuestionBankOpen(true);
                    }}
                    className="flex w-full items-center gap-1.5 px-3 py-2 text-left text-xs font-extrabold text-indigo-700 hover:bg-indigo-50 cursor-pointer"
                  >
                    <FolderPlus className="h-3.5 w-3.5" />
                    Tạo / Quản lý bộ câu hỏi
                  </button>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => setIsQuestionBankOpen(true)}
              className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50/90 px-2 py-1.5 text-xs font-bold text-indigo-800 transition-colors hover:bg-indigo-100 whitespace-nowrap shrink-0 cursor-pointer xl:text-sm"
              title="Tạo bộ câu hỏi mới, thêm hoặc xóa câu hỏi"
            >
              <FolderPlus className="h-3.5 w-3.5 text-indigo-600" />
              Tạo bộ câu hỏi
            </button>

            <span className="mx-0.5 h-4 w-px bg-lime-200 shrink-0" aria-hidden="true" />

            {/* Tốc độ phát chọn theo kiểu sổ dọc */}
            <div className="relative shrink-0" onClick={(e) => e.stopPropagation()}>
              <button
                type="button"
                onClick={() => {
                  setIsClassMenuOpen(false);
                  setIsQuestionSetMenuOpen(false);
                  setIsSpeedMenuOpen((v) => !v);
                }}
                className="inline-flex items-center gap-1 rounded-lg border border-sky-200 bg-sky-50/90 px-2 py-1.5 text-xs font-bold text-sky-900 transition-colors hover:bg-sky-100 whitespace-nowrap cursor-pointer tabular-nums"
                title="Chọn tốc độ phát"
              >
                <Gauge className="h-3.5 w-3.5 text-sky-600" />
                <span>{playbackSpeed}x</span>
                <ChevronDown className="h-3.5 w-3.5 text-sky-600" />
              </button>
              {isSpeedMenuOpen && (
                <div className="absolute top-full right-0 z-50 mt-1.5 w-44 overflow-hidden rounded-xl border border-sky-200 bg-white py-1 shadow-xl">
                  {PLAYBACK_SPEED_OPTIONS.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => {
                        setPlaybackSpeed(opt.value);
                        setIsSpeedMenuOpen(false);
                      }}
                      className={`flex w-full items-center justify-between px-3 py-2 text-left text-xs font-bold transition-colors cursor-pointer tabular-nums ${
                        playbackSpeed === opt.value
                          ? 'bg-sky-600 text-white'
                          : 'text-slate-700 hover:bg-sky-50'
                      }`}
                    >
                      <span>{opt.label}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Nhạc nền dễ thương */}
            <button
              type="button"
              onClick={() => {
                const next = !bgmEnabled;
                setBgmEnabled(next);
                if (next) {
                  if (!soundEnabled) setSoundEnabled(true);
                  soundEngine.unlockAndMaybeStartBgm();
                }
              }}
              aria-label={bgmEnabled && soundEnabled ? 'Tắt nhạc nền dễ thương' : 'Bật nhạc nền dễ thương'}
              title={bgmEnabled && soundEnabled ? 'Nhạc nền: Đang bật (Nhấn để tắt)' : 'Nhạc nền: Đang tắt (Nhấn để bật)'}
              className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1.5 text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                bgmEnabled && soundEnabled
                  ? 'border-pink-200 bg-pink-50 text-pink-700 hover:bg-pink-100'
                  : 'border-stone-200 bg-stone-50 text-stone-400 hover:bg-stone-100'
              }`}
            >
              <Music className="h-3.5 w-3.5" />
              <span className="hidden 2xl:inline">Nhạc nền</span>
            </button>

            <button
              type="button"
              onClick={() => setSoundEnabled((v) => !v)}
              aria-label={soundEnabled ? 'Tắt âm thanh' : 'Bật âm thanh'}
              title={soundEnabled ? 'Tắt toàn bộ âm thanh' : 'Bật âm thanh'}
              className="inline-flex items-center justify-center rounded-lg p-1.5 text-[#2E481B] hover:bg-lime-100 cursor-pointer shrink-0"
            >
              {soundEnabled ? (
                <Volume2 className="h-4 w-4 text-emerald-700" />
              ) : (
                <VolumeX className="h-4 w-4 text-stone-400" />
              )}
            </button>
          </nav>

          {/* Right side: Số trái / CTA + Nút Phóng toàn màn hình luôn hiển thị rõ ràng */}
          <div className="shrink-0 flex items-center gap-2">
            {isIntro ? (
              <button
                type="button"
                onClick={sceneMode === 'INTRO_READY' ? handleStartIntro : enterOrchardDirect}
                className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-b from-emerald-500 to-emerald-600 px-3.5 py-1.5 text-xs font-bold text-white shadow-sm hover:from-emerald-500 hover:to-emerald-700 whitespace-nowrap shrink-0 cursor-pointer xl:text-sm"
              >
                {sceneMode === 'INTRO_READY' ? (
                  <>
                    <Play className="h-3.5 w-3.5 fill-white" />
                    Bắt đầu
                  </>
                ) : (
                  <>
                    <FastForward className="h-3.5 w-3.5" />
                    Vào vườn ngay
                  </>
                )}
              </button>
            ) : roundStatus === 'FINISHED' || roundStatus === 'ENDED_SUMMARY' ? (
              <button
                type="button"
                onClick={handleRefreshRound}
                className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-b from-orange-500 to-amber-600 px-3.5 py-1.5 text-xs font-bold text-white shadow-sm hover:from-orange-600 hover:to-amber-700 whitespace-nowrap shrink-0 cursor-pointer xl:text-sm"
              >
                <Sparkles className="h-3.5 w-3.5" />
                Vòng mới
              </button>
            ) : (
              <div className="flex items-center gap-1.5 rounded-xl border border-lime-200 bg-lime-50/90 px-2 py-1">
                <label
                  htmlFor="header-pick-count"
                  className="text-xs font-bold text-[#3C5626] whitespace-nowrap"
                >
                  Số trái:
                </label>
                <input
                  id="header-pick-count"
                  type="number"
                  min={1}
                  max={Math.max(1, totalStudents)}
                  disabled={isAnimating}
                  value={pickCountDraft}
                  onChange={(e) => handlePickCountInputChange(e.target.value)}
                  onBlur={handlePickCountInputBlur}
                  title="Giáo viên tự nhập số trái xoài cần hái mỗi lượt"
                  className="w-12 rounded-lg border border-lime-300 bg-white px-1.5 py-0.5 text-center text-xs font-extrabold text-[#1E3510] tabular-nums focus:border-emerald-500 focus:outline-none disabled:opacity-55"
                />
              </div>
            )}

            <button
              type="button"
              onClick={handleToggleFullscreen}
              aria-label="Phóng toàn màn hình"
              title="Phóng toàn màn hình (ẩn nút chức năng phụ)"
              className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-300 bg-emerald-50 px-2.5 py-1.5 text-xs font-extrabold text-emerald-900 shadow-2xs transition-colors hover:bg-emerald-100 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Maximize2 className="h-3.5 w-3.5 text-emerald-700" />
              <span>Toàn màn hình</span>
            </button>
          </div>
        </header>
      )}

      {/* === 16:9 MAIN STAGE === */}
      <main className="relative flex flex-1 min-h-0 items-center justify-center overflow-hidden bg-gradient-to-b from-[#87CEFA] via-[#BCE8FF] to-[#87C957]">
        {/* Hiệu ứng pháo hoa giấy (confetti) bùng nổ khi nhấn 'Kết thúc' hoặc khi đã gọi tên tất cả học sinh */}
        <CelebrationConfetti
          active={roundStatus === 'FINISHED' || roundStatus === 'ENDED_SUMMARY'}
        />
        {/* MINIMAL FULLSCREEN BAR: ONLY Bắt đầu · Tốc độ · Số trái · Chọn lớp (+ subtle exit icon) */}
        {isFullscreen && (
          <div className="absolute top-3 inset-x-4 z-40 flex items-center justify-between pointer-events-none">
            <div className="pointer-events-auto flex flex-wrap items-center gap-2 rounded-2xl border border-white/75 bg-[#FFFDF6]/90 px-3 py-2 shadow-lg backdrop-blur-md">
              {/* 1. Bắt đầu */}
              <button
                type="button"
                disabled={isAnimating && sceneMode === 'ORCHARD'}
                onClick={() => {
                  if (sceneMode === 'INTRO_READY') {
                    handleStartIntro();
                  } else if (sceneMode === 'INTRO_PLAYING') {
                    enterOrchardDirect();
                  } else if (roundStatus === 'FINISHED' || roundStatus === 'ENDED_SUMMARY') {
                    handleRefreshRound();
                  } else if (canPickMango) {
                    handlePickRandom();
                  }
                }}
                className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-b from-emerald-500 to-emerald-600 px-3.5 py-1.5 text-xs font-extrabold text-white shadow-xs transition-colors hover:from-emerald-600 hover:to-emerald-700 disabled:opacity-50 whitespace-nowrap cursor-pointer"
              >
                <Play className="h-3.5 w-3.5 fill-white" />
                Bắt đầu
              </button>

              {/* 2. Tốc độ (sổ dọc) */}
              <div className="relative" onClick={(e) => e.stopPropagation()}>
                <button
                  type="button"
                  onClick={() => {
                    setIsClassMenuOpen(false);
                    setIsSpeedMenuOpen((v) => !v);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-sky-200 bg-sky-50 px-3 py-1.5 text-xs font-extrabold text-sky-900 hover:bg-sky-100 whitespace-nowrap cursor-pointer tabular-nums"
                >
                  <Gauge className="h-3.5 w-3.5 text-sky-600" />
                  <span>Tốc độ {playbackSpeed}x</span>
                  <ChevronDown className="h-3.5 w-3.5 text-sky-600" />
                </button>
                {isSpeedMenuOpen && (
                  <div className="absolute top-full left-0 z-50 mt-1.5 w-44 overflow-hidden rounded-xl border border-sky-200 bg-white py-1 shadow-xl">
                    {PLAYBACK_SPEED_OPTIONS.map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => {
                          setPlaybackSpeed(opt.value);
                          setIsSpeedMenuOpen(false);
                        }}
                        className={`flex w-full items-center justify-between px-3 py-2 text-left text-xs font-bold transition-colors cursor-pointer tabular-nums ${
                          playbackSpeed === opt.value
                            ? 'bg-sky-600 text-white'
                            : 'text-slate-700 hover:bg-sky-50'
                        }`}
                      >
                        <span>{opt.label}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* 3. Số trái (GV tự nhập) */}
              <div className="flex items-center gap-1.5 rounded-xl border border-lime-200 bg-lime-50 px-2.5 py-1">
                <label
                  htmlFor="fs-pick-count"
                  className="text-xs font-extrabold text-[#2E4D18] whitespace-nowrap"
                >
                  Số trái:
                </label>
                <input
                  id="fs-pick-count"
                  type="number"
                  min={1}
                  max={Math.max(1, totalStudents)}
                  disabled={isAnimating}
                  value={pickCountDraft}
                  onChange={(e) => handlePickCountInputChange(e.target.value)}
                  onBlur={handlePickCountInputBlur}
                  className="w-14 rounded-lg border border-lime-300 bg-white px-2 py-0.5 text-center text-xs font-extrabold text-[#1E3510] tabular-nums focus:border-emerald-500 focus:outline-none disabled:opacity-55"
                />
              </div>

              {/* 4. Chọn lớp (sổ dọc) */}
              <div className="relative" onClick={(e) => e.stopPropagation()}>
                <button
                  type="button"
                  disabled={isAnimating}
                  onClick={() => {
                    setIsSpeedMenuOpen(false);
                    setIsClassMenuOpen((v) => !v);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs font-extrabold text-[#5C3D12] hover:bg-amber-100 disabled:opacity-50 whitespace-nowrap cursor-pointer"
                >
                  <GraduationCap className="h-3.5 w-3.5 text-amber-700" />
                  <span className="max-w-[110px] truncate">{activeClass?.name ?? 'Chọn lớp'}</span>
                  <ChevronDown className="h-3.5 w-3.5 text-amber-700" />
                </button>
                {isClassMenuOpen && (
                  <div className="absolute top-full left-0 z-50 mt-1.5 w-48 overflow-hidden rounded-xl border border-amber-200 bg-white py-1 shadow-xl">
                    {classes.map((cls) => {
                      const presentInClass = getPresentStudentsForClass(cls).length;
                      const absentInClass = cls.students.length - presentInClass;
                      return (
                        <button
                          key={cls.id}
                          type="button"
                          onClick={() => {
                            setIsClassMenuOpen(false);
                            handleSelectClass(cls.id);
                          }}
                          className={`flex w-full items-center justify-between px-3 py-2 text-left text-xs font-bold transition-colors cursor-pointer ${
                            cls.id === activeClass?.id
                              ? 'bg-emerald-50 text-emerald-800'
                              : 'text-stone-700 hover:bg-amber-50'
                          }`}
                        >
                          <span className="truncate">{cls.name}</span>
                          <span className="ml-2 text-[11px] font-semibold text-stone-400 tabular-nums">
                            {absentInClass > 0
                              ? `${presentInClass}/${cls.students.length}`
                              : `${cls.students.length} HS`}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            {/* Subtle exit fullscreen button so touchboards can exit effortlessly */}
            <button
              type="button"
              onClick={handleToggleFullscreen}
              aria-label="Thoát toàn màn hình"
              title="Thoát toàn màn hình (ESC)"
              className="pointer-events-auto inline-flex h-9 w-9 items-center justify-center rounded-xl border border-white/75 bg-[#FFFDF6]/85 text-[#2E481B] shadow-md backdrop-blur-md transition-colors hover:bg-white cursor-pointer"
            >
              <Minimize2 className="h-4 w-4" />
            </button>
          </div>
        )}

        {!bgError && (
          <img
            src={activeBackdrop}
            alt={
              isIntro
                ? 'Sân trường buổi sáng tươi vui với hoa phượng đỏ và lối nhỏ ra vườn xoài'
                : 'Vườn xoài xanh mát với bầu trời buổi sáng, núi đồi và thảm cỏ hoa dại'
            }
            referrerPolicy="no-referrer"
            onError={() => setBgError(true)}
            className="pointer-events-none absolute inset-0 h-full w-full object-cover object-center transition-opacity duration-500"
          />
        )}

        <svg
          viewBox={`0 0 ${SCENE_WIDTH} ${SCENE_HEIGHT}`}
          preserveAspectRatio="xMidYMax slice"
          className="relative z-10 h-full w-full"
          role="img"
          aria-label="Sân khấu tương tác hai học sinh Ca Dong hái xoài xanh chấm muối Tây Ninh"
        >
          {!isIntro && (
            <MangoTreeSvg
              trees={trees}
              mangoes={mangoes}
              canPick={canPickMango}
              activeMangoId={visual.targetMango?.id ?? null}
              harvestPhase={visual.phase}
              canopyShakePos={visual.canopyShakePos}
              timeSec={timeSec}
              onSelectMango={startHarvesting}
              onHoverMango={handleHoverMango}
            />
          )}

          <OrchardAmbientSvg
            pickedRecords={calledRecords}
            fallingLeaves={fallingLeaves}
            lawnParticles={lawnParticles}
            basketPos={visual.basketPos}
            boyBackpackGroundPos={visual.boyBackpackGroundPos}
            girlBackpackGroundPos={visual.girlBackpackGroundPos}
            poleOnGroundPos={visual.poleOnGroundPos}
            sneezeButterflyPos={visual.sneezeButterflyPos}
            timeSec={timeSec}
            showOrchardWildlife={!isIntro}
          />

          {visual.fallingMangoPos && visual.targetMango && (() => {
            const startY = visual.targetMango.y;
            const totalDrop = Math.max(80, GROUND_Y - startY);
            const fallProgress = Math.max(
              0,
              Math.min(1, (visual.fallingMangoPos.y - startY) / totalDrop)
            );
            return (
              <g
                transform={`translate(${visual.fallingMangoPos.x}, ${visual.fallingMangoPos.y}) scale(${visual.targetMango.scale * 1.02}) rotate(${visual.fallingMangoPos.rotation})`}
              >
                <MangoFruitSvg
                  variant={visual.targetMango.colorVariant}
                  uid={`fall-${visual.targetMango.id}`}
                  studentName={visual.targetMango.studentName}
                  isFalling={true}
                  fallProgress={fallProgress}
                  showStemAndLeaves={false}
                />
              </g>
            );
          })()}

          {/* Học sinh nữ Ca Dong */}
          <GirlCharacter
            state={renderedGirl}
            timeSec={timeSec}
            targetMango={visual.targetMango}
            pickedRecords={calledRecords}
            customAvatarUrl={customMedia.girlAvatarDataUrl}
          />

          {/* Học sinh nam Ca Dong — nhấp trực tiếp vào bạn nam để bạn tự chọn và hái xoài */}
          <g>
            <BoyCharacter
              state={renderedBoy}
              timeSec={timeSec}
              targetMango={visual.targetMango}
              customAvatarUrl={customMedia.boyAvatarDataUrl}
            />
            {canPickMango && (
              <rect
                x={renderedBoy.x - 58}
                y={GROUND_Y - 220}
                width={116}
                height={224}
                rx={28}
                fill="transparent"
                role="button"
                tabIndex={0}
                aria-label="Nhấn để tự chọn và hái xoài"
                onClick={handlePickRandom}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    handlePickRandom();
                  }
                }}
                style={{ cursor: 'pointer', outline: 'none' }}
              />
            )}
          </g>
        </svg>

        {visual.introTransitionAlpha > 0.01 && (
          <div
            className="pointer-events-none absolute inset-0 z-30 bg-[#FFFBE6]"
            style={{ opacity: visual.introTransitionAlpha }}
          />
        )}

        {sceneMode === 'INTRO_READY' && (
          <div className="absolute inset-x-0 top-7 z-20 flex justify-center px-6">
            <div className="flex max-w-2xl flex-col items-center rounded-3xl border-4 border-lime-400 bg-[#FFFDF6]/94 px-8 py-5 text-center shadow-[0_18px_55px_rgba(24,52,16,0.3)] backdrop-blur-sm">
              <div className="mb-1 flex items-center gap-3">
                <svg viewBox="-34 -38 68 76" className="h-11 w-11">
                  <MangoFruitSvg variant="pale-yellow" uid="intro-crest-m" />
                </svg>
                <svg viewBox="-20 -26 40 52" className="h-10 w-8">
                  <TayNinhSaltJarSvg scale={1.1} />
                </svg>
              </div>
              <h1
                className="font-display text-3xl font-extrabold leading-tight text-[#204810] md:text-4xl"
                style={{ textWrap: 'balance' }}
              >
                XOÀI XANH CHẤM MUỐI TÂY NINH
              </h1>
              <p className="font-display mt-0.5 text-lg font-bold text-orange-600 md:text-xl">
                Ai Được Gọi Tên?
              </p>
              <p className="mt-1.5 text-xs font-medium text-[#526040] tabular-nums">
                {absentCount > 0
                  ? `${activeClass?.name ?? 'Lớp học'}: Có mặt ${totalStudents}/${totalRosterStudents} HS (Vắng ${absentCount}) · Chỉ học sinh có mặt xuất hiện trên cây xoài`
                  : `${activeClass?.name ?? 'Lớp học'} có ${totalStudents} học sinh · Mỗi trái xoài trên cây mang tên một bạn học sinh`}
              </p>

              {/* Teacher enters number of mangoes to harvest */}
              <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
                <label htmlFor="intro-pick-count" className="text-xs font-bold text-[#3C5626]">
                  Nhập số trái xoài hái mỗi lượt:
                </label>
                <input
                  id="intro-pick-count"
                  type="number"
                  min={1}
                  max={Math.max(1, totalStudents)}
                  value={pickCountDraft}
                  onChange={(e) => handlePickCountInputChange(e.target.value)}
                  onBlur={handlePickCountInputBlur}
                  className="w-20 rounded-xl border-2 border-lime-300 bg-white px-3 py-1.5 text-center text-sm font-extrabold text-[#1E3510] tabular-nums focus:border-emerald-500 focus:outline-none"
                />
                <span className="text-xs font-bold text-[#3C5626]">trái</span>
              </div>

              <div className="mt-4 flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={handleStartIntro}
                  className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-b from-emerald-500 to-emerald-600 px-7 py-2.5 text-base font-bold text-white shadow-md transition-transform hover:from-emerald-500 hover:to-emerald-700 active:scale-[0.98] whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Play className="h-5 w-5 fill-white" />
                  BẮT ĐẦU
                </button>
                <button
                  type="button"
                  onClick={enterOrchardDirect}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-lime-300 bg-white px-4 py-2.5 text-sm font-semibold text-[#2E5218] hover:bg-lime-50 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Vào thẳng vườn xoài
                </button>
              </div>
            </div>
          </div>
        )}

        {(sceneMode === 'INTRO_PLAYING' || isStoryPlaying) && (
          <button
            type="button"
            onClick={enterOrchardDirect}
            className="absolute right-6 bottom-5 z-20 inline-flex items-center gap-1.5 rounded-xl border border-amber-300 bg-[#FFFDF6]/92 px-4 py-2 text-xs font-bold text-[#6C3F0E] shadow-md hover:bg-amber-50 cursor-pointer"
          >
            <FastForward className="h-3.5 w-3.5" />
            Bỏ qua đoạn mở đầu
          </button>
        )}

        {sceneMode === 'ORCHARD' && roundStatus === 'REVEAL' && revealedBatch.length > 0 && (
          <RevealModal
            mangoes={revealedBatch}
            pickedTotal={pickedCount}
            remainingCount={remainingCount}
            pickCount={pickCount}
            questionSets={questionSets}
            activeQuestionSet={activeQuestionSet}
            currentQuestion={currentQuestion}
            onSelectQuestionSet={handleSelectActiveQuestionSet}
            onDrawAnotherQuestion={() => drawNextQuestion(currentQuestion?.id)}
            onOpenQuestionBank={() => setIsQuestionBankOpen(true)}
            onChangePickCount={setPickCount}
            onContinue={handleContinueNext}
            onUndo={handleUndoLastPick}
            onFinishSession={handleEndSession}
          />
        )}

        {sceneMode === 'ORCHARD' && (roundStatus === 'FINISHED' || roundStatus === 'ENDED_SUMMARY') && (
          <div
            className="absolute inset-x-0 top-8 z-30 flex justify-center px-6"
            role="status"
            aria-live="polite"
          >
            <div className="animate-reveal-pop flex max-w-2xl flex-col items-center rounded-3xl border-4 border-lime-500 bg-[#FFFDF6]/96 px-8 py-6 text-center shadow-[0_20px_60px_rgba(24,52,16,0.38)] backdrop-blur-sm">
              <h2
                className="font-display text-3xl font-extrabold text-[#204810] md:text-4xl"
                style={{ textWrap: 'balance' }}
              >
                {roundStatus === 'FINISHED'
                  ? 'CHÚC MỪNG! CẢ LỚP ĐÃ ĐƯỢC GỌI TÊN!'
                  : 'TỔNG KẾT BUỔI HÁI XOÀI CHẤM MUỐI TÂY NINH'}
              </h2>
              <p className="mt-2 text-sm font-medium text-[#526040] tabular-nums">
                Hai bạn đã hái được {pickedCount} / {totalStudents} quả xoài xanh trong vòng này.
              </p>
              <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => setIsCalledModalOpen(true)}
                  className="inline-flex items-center gap-2 rounded-xl border border-lime-300 bg-white px-5 py-2.5 text-sm font-bold text-[#2E5218] hover:bg-lime-50 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <ListChecks className="h-4 w-4" />
                  Xem danh sách đã gọi ({pickedCount})
                </button>
                {roundStatus === 'ENDED_SUMMARY' && remainingCount > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setRoundStatus('PLAYING');
                      setOrchardIdle(trees.length > 1);
                    }}
                    className="inline-flex items-center gap-2 rounded-xl border border-amber-300 bg-amber-50 px-5 py-2.5 text-sm font-bold text-[#6E3E0B] hover:bg-amber-100 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Hái tiếp ({remainingCount} quả)
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleRefreshRound}
                  className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-b from-emerald-500 to-emerald-600 px-7 py-2.5 text-base font-bold text-white shadow-md hover:from-emerald-500 hover:to-emerald-700 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <RefreshCw className="h-4 w-4" />
                  BẮT ĐẦU VÒNG MỚI
                </button>
              </div>
            </div>
          </div>
        )}
      </main>

      {/* === BOTTOM STATISTICS BAR (Hidden in Fullscreen mode) === */}
      {!isFullscreen && (
        <footer className="z-20 flex h-12 shrink-0 items-center justify-between gap-6 border-t border-lime-200/90 bg-[#FFFDF6]/96 px-5 text-sm">
          <div className="flex items-center gap-3 font-medium text-[#3C4B2C] tabular-nums whitespace-nowrap overflow-x-auto">
            <span>
              Lớp: <strong className="font-bold text-[#1B3410]">{activeClass?.name ?? 'Mặc định'}</strong>
            </span>
            <span className="text-lime-400" aria-hidden="true">
              ·
            </span>
            <span>
              Có mặt: <strong className="font-bold text-[#1B3410]">{totalStudents}/{totalRosterStudents}</strong>
              {absentCount > 0 && (
                <span className="ml-1 font-bold text-rose-600">(Vắng {absentCount})</span>
              )}
            </span>
            <span className="text-lime-400" aria-hidden="true">
              ·
            </span>
            <span>
              Đã hái: <strong className="font-bold text-orange-600">{pickedCount}</strong>
            </span>
            <span className="text-lime-400" aria-hidden="true">
              ·
            </span>
            <span>
              Còn lại: <strong className="font-bold text-emerald-700">{remainingCount}</strong>
            </span>
            {activeQuestionSet && (
              <>
                <span className="text-lime-400" aria-hidden="true">
                  ·
                </span>
                <span className="hidden lg:inline">
                  Bộ câu hỏi: <strong className="font-bold text-violet-800">{activeQuestionSet.name}</strong>
                </span>
              </>
            )}
          </div>

          <div className="flex min-w-0 items-center gap-3">
            {calledRecords.length > 0 && (
              <div className="hidden xl:flex items-center gap-2 truncate text-xs font-medium text-[#556146]">
                <span className="text-[#788469] shrink-0">Vừa gọi:</span>
                <span className="truncate max-w-md">
                  {calledRecords
                    .slice(-4)
                    .reverse()
                    .map((r) => r.studentName)
                    .join(' · ')}
                </span>
              </div>
            )}

            <button
              type="button"
              onClick={() => setIsCalledModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-lime-200 bg-lime-50 px-3 py-1.5 text-xs font-bold text-[#2A4D16] transition-colors hover:bg-lime-100 whitespace-nowrap shrink-0 cursor-pointer tabular-nums"
            >
              <ListChecks className="h-3.5 w-3.5" />
              Đã gọi ({pickedCount})
            </button>
          </div>
        </footer>
      )}

      <StudentListModal
        isOpen={isListModalOpen}
        initialTab={listModalInitialTab}
        classes={classes}
        activeClassId={activeClass?.id ?? activeClassId}
        currentStudents={students}
        hasPickedInCurrentRound={pickedCount > 0}
        customMedia={customMedia}
        onClose={() => setIsListModalOpen(false)}
        onSelectClass={handleSelectClass}
        onSaveClassStudents={handleSaveClassStudents}
        onUpdateAbsentStudents={handleUpdateAbsentStudents}
        onCreateClass={handleCreateClass}
        onDeleteClass={handleDeleteClass}
        onUpdateCustomMedia={handleUpdateCustomMedia}
      />

      <CalledListModal
        isOpen={isCalledModalOpen}
        calledRecords={calledRecords}
        totalStudents={totalStudents}
        onClose={() => setIsCalledModalOpen(false)}
      />

      {isQuestionBankOpen && (
        <QuestionBankModal
          questionSets={questionSets}
          activeSetId={activeQuestionSetId}
          onSelectActiveSet={handleSelectActiveQuestionSet}
          onUpdateQuestionSets={handleUpdateQuestionSets}
          onClose={() => {
            setIsQuestionBankOpen(false);
            if (roundStatus === 'REVEAL') {
              drawNextQuestion();
            }
          }}
        />
      )}
    </div>
  );
}
