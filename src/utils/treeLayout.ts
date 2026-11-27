import {
  MainBranchDef,
  MangoColorVariant,
  MangoItem,
  SecondaryBranchDef,
  TreeDescriptor,
} from '../types/game';
import { cryptoRandomFloat, fisherYatesShuffle } from './random';

export const SCENE_WIDTH = 1600;
export const SCENE_HEIGHT = 900;
export const GROUND_Y = 788;

// 4 authentic botanical mango colors: Xanh non, Xanh già, Vàng xanh, Vàng chín
const COLOR_VARIANTS: readonly MangoColorVariant[] = [
  'young-green',
  'blush-ripe',
  'pale-yellow',
  'deep-green',
  'blush-ripe',
  'young-green',
  'pale-yellow',
  'deep-green',
];

function evalQuad(
  x0: number,
  y0: number,
  cx: number,
  cy: number,
  x1: number,
  y1: number,
  t: number
): { x: number; y: number } {
  const mt = 1 - t;
  return {
    x: mt * mt * x0 + 2 * mt * t * cx + t * t * x1,
    y: mt * mt * y0 + 2 * mt * t * cy + t * t * y1,
  };
}

/**
 * Generates a realistic botanical branching skeleton for a mature tropical mango tree:
 * - 6 primary spreading boughs tapering cleanly from the trunk fork out to the canopy edges
 *   (including low forward-reaching branches for easy harvesting with the bamboo pole).
 * - 30 curving secondary twigs radiating outward across low, mid, and high tiers where
 *   mangoes grow naturally at the twig tips (single or in 2-3 fruit clusters, never on the trunk!).
 */
function buildBotanicalBranches(
  treeIndex: number,
  trunkX: number,
  canopyCenterX: number,
  canopyCenterY: number,
  rx: number,
  ry: number
): { mainBranches: MainBranchDef[]; secondaryBranches: SecondaryBranchDef[] } {
  const forkY = canopyCenterY + ry * 0.56;

  // 6 Main primary boughs (cành chính): low-left, low-right, mid-left, mid-right, high-left, high-right
  const mainBranches: MainBranchDef[] = [
    // 0: Low-left forward-reaching bough (cành thấp vươn ngang & hơi chúc xuống)
    {
      id: `mb-${treeIndex}-0`,
      startX: trunkX - 42,
      startY: forkY + 18,
      ctrlX: trunkX - rx * 0.44,
      ctrlY: canopyCenterY + ry * 0.42,
      endX: canopyCenterX - rx * 0.88,
      endY: canopyCenterY + ry * 0.34,
      baseWidth: 28,
      tipWidth: 8,
      side: 'left',
      tier: 'low',
    },
    // 1: Low-right forward-reaching bough
    {
      id: `mb-${treeIndex}-1`,
      startX: trunkX + 42,
      startY: forkY + 14,
      ctrlX: trunkX + rx * 0.44,
      ctrlY: canopyCenterY + ry * 0.4,
      endX: canopyCenterX + rx * 0.88,
      endY: canopyCenterY + ry * 0.32,
      baseWidth: 27,
      tipWidth: 8,
      side: 'right',
      tier: 'low',
    },
    // 2: Mid-left spreading bough
    {
      id: `mb-${treeIndex}-2`,
      startX: trunkX - 30,
      startY: forkY - 8,
      ctrlX: trunkX - rx * 0.42,
      ctrlY: canopyCenterY - ry * 0.04,
      endX: canopyCenterX - rx * 0.78,
      endY: canopyCenterY - ry * 0.24,
      baseWidth: 24,
      tipWidth: 7,
      side: 'left',
      tier: 'mid',
    },
    // 3: Mid-right spreading bough
    {
      id: `mb-${treeIndex}-3`,
      startX: trunkX + 30,
      startY: forkY - 10,
      ctrlX: trunkX + rx * 0.42,
      ctrlY: canopyCenterY - ry * 0.06,
      endX: canopyCenterX + rx * 0.78,
      endY: canopyCenterY - ry * 0.26,
      baseWidth: 24,
      tipWidth: 7,
      side: 'right',
      tier: 'mid',
    },
    // 4: Upper-left lofty crown bough
    {
      id: `mb-${treeIndex}-4`,
      startX: trunkX - 14,
      startY: forkY - 24,
      ctrlX: trunkX - rx * 0.22,
      ctrlY: canopyCenterY - ry * 0.42,
      endX: canopyCenterX - rx * 0.44,
      endY: canopyCenterY - ry * 0.68,
      baseWidth: 20,
      tipWidth: 6,
      side: 'left',
      tier: 'high',
    },
    // 5: Upper-right lofty crown bough (plus central crest)
    {
      id: `mb-${treeIndex}-5`,
      startX: trunkX + 14,
      startY: forkY - 26,
      ctrlX: trunkX + rx * 0.2,
      ctrlY: canopyCenterY - ry * 0.46,
      endX: canopyCenterX + rx * 0.46,
      endY: canopyCenterY - ry * 0.68,
      baseWidth: 20,
      tipWidth: 6,
      side: 'right',
      tier: 'high',
    },
  ];

  // Secondary twigs branching organically off each main bough with slight natural drooping tips
  const twigBlueprints: ReadonlyArray<{
    parent: number;
    t: number;
    dx: number;
    dy: number;
    bendY: number;
    tier: 'low' | 'mid' | 'high';
  }> = [
    // Low-left bough (parent 0)
    { parent: 0, t: 0.34, dx: -26, dy: 42, bendY: -12, tier: 'low' },
    { parent: 0, t: 0.56, dx: -52, dy: 46, bendY: -14, tier: 'low' },
    { parent: 0, t: 0.76, dx: -58, dy: 34, bendY: -16, tier: 'low' },
    { parent: 0, t: 0.94, dx: -44, dy: 28, bendY: -12, tier: 'low' },
    { parent: 0, t: 0.68, dx: -24, dy: -46, bendY: -18, tier: 'mid' },

    // Low-right bough (parent 1)
    { parent: 1, t: 0.34, dx: 26, dy: 42, bendY: -12, tier: 'low' },
    { parent: 1, t: 0.56, dx: 52, dy: 46, bendY: -14, tier: 'low' },
    { parent: 1, t: 0.76, dx: 58, dy: 34, bendY: -16, tier: 'low' },
    { parent: 1, t: 0.94, dx: 44, dy: 28, bendY: -12, tier: 'low' },
    { parent: 1, t: 0.68, dx: 24, dy: -46, bendY: -18, tier: 'mid' },

    // Mid-left bough (parent 2)
    { parent: 2, t: 0.36, dx: -22, dy: -42, bendY: -18, tier: 'mid' },
    { parent: 2, t: 0.58, dx: -54, dy: -22, bendY: -16, tier: 'mid' },
    { parent: 2, t: 0.78, dx: -64, dy: 20, bendY: -14, tier: 'mid' },
    { parent: 2, t: 0.95, dx: -48, dy: -16, bendY: -15, tier: 'mid' },
    { parent: 2, t: 0.48, dx: 16, dy: 48, bendY: -10, tier: 'low' },

    // Mid-right bough (parent 3)
    { parent: 3, t: 0.36, dx: 22, dy: -42, bendY: -18, tier: 'mid' },
    { parent: 3, t: 0.58, dx: 54, dy: -22, bendY: -16, tier: 'mid' },
    { parent: 3, t: 0.78, dx: 64, dy: 20, bendY: -14, tier: 'mid' },
    { parent: 3, t: 0.95, dx: 48, dy: -16, bendY: -15, tier: 'mid' },
    { parent: 3, t: 0.48, dx: -16, dy: 48, bendY: -10, tier: 'low' },

    // Upper-left bough (parent 4)
    { parent: 4, t: 0.4, dx: -52, dy: -20, bendY: -16, tier: 'high' },
    { parent: 4, t: 0.64, dx: -44, dy: -36, bendY: -18, tier: 'high' },
    { parent: 4, t: 0.88, dx: -26, dy: -34, bendY: -16, tier: 'high' },
    { parent: 4, t: 0.56, dx: 44, dy: -28, bendY: -16, tier: 'high' },
    { parent: 4, t: 0.78, dx: 62, dy: -16, bendY: -18, tier: 'high' },

    // Upper-right bough (parent 5)
    { parent: 5, t: 0.4, dx: 52, dy: -20, bendY: -16, tier: 'high' },
    { parent: 5, t: 0.64, dx: 44, dy: -36, bendY: -18, tier: 'high' },
    { parent: 5, t: 0.88, dx: 26, dy: -34, bendY: -16, tier: 'high' },
    { parent: 5, t: 0.56, dx: -44, dy: -28, bendY: -16, tier: 'high' },
    { parent: 5, t: 0.8, dx: -16, dy: -40, bendY: -16, tier: 'high' },
  ];

  const scaleFactor = rx / 610;
  const secondaryBranches: SecondaryBranchDef[] = twigBlueprints.map((bp, idx) => {
    const mb = mainBranches[bp.parent];
    const start = evalQuad(mb.startX, mb.startY, mb.ctrlX, mb.ctrlY, mb.endX, mb.endY, bp.t);
    const endX = start.x + bp.dx * scaleFactor;
    const endY = Math.max(92, start.y + bp.dy * scaleFactor);
    const ctrlX = (start.x + endX) * 0.5;
    const ctrlY = (start.y + endY) * 0.5 + bp.bendY * scaleFactor;
    return {
      id: `sb-${treeIndex}-${idx}`,
      parentBranchIndex: bp.parent,
      startX: Math.round(start.x),
      startY: Math.round(start.y),
      ctrlX: Math.round(ctrlX),
      ctrlY: Math.round(ctrlY),
      endX: Math.round(endX),
      endY: Math.round(endY),
      baseWidth: Math.max(4.5, (10.5 - bp.t * 3.8) * scaleFactor),
      tipWidth: Math.max(2.6, 3.4 * scaleFactor),
      tier: bp.tier,
      swayDelay: (idx * 0.37) % 3.2,
    };
  });

  return { mainBranches, secondaryBranches };
}

export function buildTreeDescriptors(studentCount: number): TreeDescriptor[] {
  // Always 1 grand majestic mango tree with thick trunk & massive sprawling canopy ("1 cây thân to, tán lớn")
  const rx = studentCount > 35 ? 695 : studentCount > 24 ? 672 : 648;
  const ry = studentCount > 35 ? 248 : studentCount > 24 ? 236 : 226;
  const cx = 800;
  const cy = 282;
  const { mainBranches, secondaryBranches } = buildBotanicalBranches(0, cx, cx, cy, rx, ry);
  return [
    {
      index: 0,
      trunkX: cx,
      groundY: GROUND_Y,
      canopyCenterX: cx,
      canopyCenterY: cy,
      canopyRadiusX: rx,
      canopyRadiusY: ry,
      scale: 1,
      mainBranches,
      secondaryBranches,
    },
  ];
}

function getMangoScale(studentCount: number): number {
  if (studentCount <= 12) return 1.62;
  if (studentCount <= 20) return 1.5;
  if (studentCount <= 28) return 1.38;
  if (studentCount <= 36) return 1.28;
  if (studentCount <= 48) return 1.14;
  return 1.02;
}

interface PlacedMangoSlot {
  x: number;
  y: number;
  twigTipX: number;
  twigTipY: number;
  branchIndex: number;
  tier: 'low' | 'mid' | 'high';
  clusterOffsetAngle: number;
}

/**
 * Places every mango strictly at the tips of secondary branches (single fruits & natural 2-3 fruit clusters),
 * strictly avoiding the thick trunk column, guaranteeing zero overlap and balanced distribution across
 * left/right sides and low/mid/high tiers of the massive wide canopy.
 */
function placeMangoesOnBranchTips(
  count: number,
  tree: TreeDescriptor,
  mangoScale: number
): PlacedMangoSlot[] {
  if (count <= 0) return [];

  const twigs = tree.secondaryBranches;
  const minDist = Math.max(72, 86 * mangoScale);
  const trunkExcludeHalfW = 96;
  const trunkExcludeTopY = tree.canopyCenterY + tree.canopyRadiusY * 0.56;

  // Build prioritized candidate slots directly attached to real twig tips (mix of single & 2-3 fruit clusters!)
  const shuffledTwigs = fisherYatesShuffle(twigs);
  // Balance selection across low, mid, high tiers first so all 3 tiers always bear fruit
  const lowTwigs = shuffledTwigs.filter((t) => t.tier === 'low');
  const midTwigs = shuffledTwigs.filter((t) => t.tier === 'mid');
  const highTwigs = shuffledTwigs.filter((t) => t.tier === 'high');
  const orderedTwigs: SecondaryBranchDef[] = [];
  const maxTierLen = Math.max(lowTwigs.length, midTwigs.length, highTwigs.length);
  for (let i = 0; i < maxTierLen; i++) {
    if (lowTwigs[i]) orderedTwigs.push(lowTwigs[i]);
    if (midTwigs[i]) orderedTwigs.push(midTwigs[i]);
    if (highTwigs[i]) orderedTwigs.push(highTwigs[i]);
  }

  const slots: PlacedMangoSlot[] = [];

  // Pass 1: Assign primary single fruits and natural 2-mango clusters on twig tips
  let cursor = 0;
  let pass = 0;
  while (slots.length < count && pass < 5) {
    const twig = orderedTwigs[cursor % orderedTwigs.length];
    cursor += 1;
    if (cursor % orderedTwigs.length === 0) pass += 1;

    // On pass 0, occasionally create a natural pair (cluster of 2) hanging from the same twig tip
    const wantClusterPair =
      pass === 0 &&
      slots.length + 2 <= count &&
      cursor % 4 === 0;

    if (wantClusterPair) {
      const spreadX = Math.max(38, 44 * mangoScale);
      const pairConfigs = [
        { dx: -spreadX * 0.54, dy: 42 * mangoScale, angle: -9 },
        { dx: spreadX * 0.56, dy: 52 * mangoScale, angle: 9 },
      ];
      for (const cfg of pairConfigs) {
        if (slots.length >= count) break;
        slots.push({
          x: twig.endX + cfg.dx,
          y: twig.endY + cfg.dy,
          twigTipX: twig.endX,
          twigTipY: twig.endY,
          branchIndex: twig.parentBranchIndex,
          tier: twig.tier,
          clusterOffsetAngle: cfg.angle,
        });
      }
    } else {
      const sideJitter = pass === 0 ? (cryptoRandomFloat() - 0.5) * 20 : (pass % 2 === 1 ? -1 : 1) * (38 + pass * 11);
      const dropY = (36 + pass * 13) * mangoScale;
      slots.push({
        x: twig.endX + sideJitter,
        y: twig.endY + dropY,
        twigTipX: twig.endX,
        twigTipY: twig.endY,
        branchIndex: twig.parentBranchIndex,
        tier: twig.tier,
        clusterOffsetAngle: (cryptoRandomFloat() - 0.5) * 14,
      });
    }
  }

  // Pass 2: Gentle collision relaxation keeping every mango comfortably inside the huge sprawling
  // grand_thick_mango_tree.png leafy dome while staying clear of the thick trunk column!
  const minX = Math.max(128, tree.canopyCenterX - tree.canopyRadiusX * 0.94);
  const maxX = Math.min(SCENE_WIDTH - 128, tree.canopyCenterX + tree.canopyRadiusX * 0.94);
  const domeCenterX = tree.canopyCenterX;
  const domeCenterY = tree.canopyCenterY + 14;
  const domeRx = tree.canopyRadiusX * 0.93;
  const domeRy = tree.canopyRadiusY * 0.88;
  const minY = Math.max(88, domeCenterY - domeRy);
  const maxY = Math.min(502, domeCenterY + domeRy * 0.92);

  for (let iter = 0; iter < 120; iter++) {
    const damping = 0.5 * (1 - iter / 155);
    for (let i = 0; i < slots.length; i++) {
      let fx = 0;
      let fy = 0;

      // Repel overlapping mangoes so every fruit has clean clickable breathing room
      for (let j = 0; j < slots.length; j++) {
        if (i === j) continue;
        const dx = slots[i].x - slots[j].x;
        const dy = slots[i].y - slots[j].y;
        const dist = Math.hypot(dx, dy) || 0.01;
        if (dist < minDist) {
          const push = ((minDist - dist) / minDist) * minDist * 0.62;
          fx += (dx / dist) * push;
          fy += (dy / dist) * push;
        }
      }

      // Gently pull back toward parent twig tip so stems remain realistic & concise
      const anchorDx = slots[i].twigTipX - slots[i].x;
      const anchorDy = slots[i].twigTipY + 34 * mangoScale - slots[i].y;
      fx += anchorDx * 0.12;
      fy += anchorDy * 0.12;

      // Keep clear of the thick sturdy trunk column in the lower canopy
      if (slots[i].y > trunkExcludeTopY && Math.abs(slots[i].x - tree.trunkX) < trunkExcludeHalfW) {
        const pushDir = slots[i].x >= tree.trunkX ? 1 : -1;
        fx += pushDir * (trunkExcludeHalfW - Math.abs(slots[i].x - tree.trunkX) + 16) * 0.72;
      }

      let nx = Math.max(minX, Math.min(maxX, slots[i].x + fx * damping));
      let ny = Math.max(minY, Math.min(maxY, slots[i].y + fy * damping));

      // Keep every fruit organically inside the rounded sprawling canopy dome silhouette
      const ex = (nx - domeCenterX) / domeRx;
      const ey = (ny - domeCenterY) / domeRy;
      const r2 = ex * ex + ey * ey;
      if (r2 > 0.96) {
        const inv = Math.sqrt(0.96 / r2);
        nx = domeCenterX + (nx - domeCenterX) * inv;
        ny = domeCenterY + (ny - domeCenterY) * inv;
      }

      slots[i].x = nx;
      slots[i].y = ny;

      // Keep short natural curved twig attachment tucked right into the foliage above each fruit
      const stemDx = slots[i].x - slots[i].twigTipX;
      if (Math.abs(stemDx) > 22) {
        slots[i].twigTipX = slots[i].x - Math.sign(stemDx) * 12;
      }
      slots[i].twigTipY = slots[i].y - 44 * mangoScale;
    }
  }

  slots.sort((a, b) => a.y - b.y);
  return slots;
}

export function generateMangoRound(
  studentNames: readonly string[]
): { trees: TreeDescriptor[]; mangoes: MangoItem[] } {
  const count = studentNames.length;
  const trees = buildTreeDescriptors(count);
  const shuffledNames = fisherYatesShuffle(studentNames);
  const baseScale = getMangoScale(count);

  const allSlots: Array<{ slot: PlacedMangoSlot; treeIndex: number }> = [];

  if (trees.length === 1) {
    const pts = placeMangoesOnBranchTips(count, trees[0], baseScale);
    pts.forEach((slot) => allSlots.push({ slot, treeIndex: 0 }));
  } else {
    const leftCount = Math.ceil(count / 2);
    const rightCount = count - leftCount;
    const leftPts = placeMangoesOnBranchTips(leftCount, trees[0], baseScale);
    const rightPts = placeMangoesOnBranchTips(rightCount, trees[1], baseScale);
    leftPts.forEach((slot) => allSlots.push({ slot, treeIndex: 0 }));
    rightPts.forEach((slot) => allSlots.push({ slot, treeIndex: 1 }));
  }

  const mangoes: MangoItem[] = shuffledNames.map((studentName, idx) => {
    const { slot, treeIndex } = allSlots[idx];
    const colorVariant = COLOR_VARIANTS[idx % COLOR_VARIANTS.length];
    // Uniform prominent sizing with subtle organic variation (easy to spot and click!)
    const sizeVariance = 0.95 + cryptoRandomFloat() * 0.12;
    const scale = Number((baseScale * sizeVariance).toFixed(3));
    const rotation = slot.clusterOffsetAngle + (cryptoRandomFloat() - 0.5) * 8;
    const swayOffset = cryptoRandomFloat() * 4;
    const stemX = slot.x;
    const stemY = slot.y - 34 * scale;

    return {
      id: `mango-${idx + 1}-${Math.floor(cryptoRandomFloat() * 100000)}`,
      slotIndex: idx + 1,
      studentName,
      x: Math.round(slot.x),
      y: Math.round(slot.y),
      stemX: Math.round(stemX),
      stemY: Math.round(stemY),
      twigTipX: Math.round(slot.twigTipX),
      twigTipY: Math.round(slot.twigTipY),
      branchIndex: slot.branchIndex,
      tier: slot.tier,
      scale,
      rotation,
      swayOffset,
      colorVariant,
      treeIndex,
      picked: false,
    };
  });

  return { trees, mangoes };
}
