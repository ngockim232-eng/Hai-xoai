import React, { useMemo, useState } from 'react';
import { HarvestPhase, MangoItem, TreeDescriptor } from '../types/game';
import { MangoFruitSvg } from './MangoFruitSvg';

interface MangoTreeSvgProps {
  trees: TreeDescriptor[];
  mangoes: MangoItem[];
  canPick: boolean;
  activeMangoId: string | null;
  harvestPhase: HarvestPhase;
  canopyShakePos: { x: number; y: number; intensity: number } | null;
  timeSec: number;
  onSelectMango: (mango: MangoItem) => void;
  onHoverMango?: (mango: MangoItem) => void;
}

const GRAND_THICK_TREE_PNG = '/assets/grand_thick_mango_tree.png';

const ORCHARD_WILDFLOWERS: ReadonlyArray<{
  dx: number;
  dy: number;
  petal: string;
  center: string;
  s: number;
}> = [
  { dx: -275, dy: 14, petal: '#FBCFE8', center: '#F59E0B', s: 1.06 },
  { dx: -215, dy: 20, petal: '#FFFFFF', center: '#FACC15', s: 1.0 },
  { dx: -162, dy: 18, petal: '#FEF08A', center: '#F97316', s: 0.98 },
  { dx: -108, dy: 24, petal: '#FFFFFF', center: '#FACC15', s: 0.94 },
  { dx: -52, dy: 26, petal: '#E9D5FF', center: '#FACC15', s: 0.9 },
  { dx: 56, dy: 25, petal: '#FDE047', center: '#EA580C', s: 0.98 },
  { dx: 118, dy: 21, petal: '#FBCFE8', center: '#E11D48', s: 1.02 },
  { dx: 176, dy: 18, petal: '#FFFFFF', center: '#FACC15', s: 0.98 },
  { dx: 232, dy: 16, petal: '#BAE6FD', center: '#FACC15', s: 0.95 },
  { dx: 282, dy: 19, petal: '#FEF08A', center: '#EA580C', s: 0.96 },
];

const SchoolGardenSignSvg: React.FC<{ x: number; y: number }> = ({ x, y }) => (
  <g transform={`translate(${x}, ${y})`}>
    <ellipse cx="0" cy="4" rx="74" ry="8" fill="rgba(16, 48, 14, 0.24)" />
    <rect x="-54" y="-118" width="10.5" height="122" rx="4" fill="#925A30" stroke="#532D12" strokeWidth="1.6" />
    <rect x="43.5" y="-118" width="10.5" height="122" rx="4" fill="#824F28" stroke="#532D12" strokeWidth="1.6" />
    <rect x="-51" y="-116" width="2.8" height="116" fill="#D49A6A" opacity="0.48" />
    <rect x="-72" y="-110" width="144" height="74" rx="10" fill="#A56839" stroke="#532D12" strokeWidth="2.2" />
    <rect x="-65" y="-103" width="130" height="60" rx="6" fill="#2A5E3E" stroke="#1B4029" strokeWidth="1.4" />
    <text x="0" y="-85" textAnchor="middle" fontSize="14.2" fontWeight="800" fill="#FFFDF2" style={{ fontFamily: 'var(--font-sans)' }}>
      Vườn trường
    </text>
    <text x="0" y="-68" textAnchor="middle" fontSize="13.2" fontWeight="800" fill="#E9FBD4" style={{ fontFamily: 'var(--font-sans)' }}>
      Xanh - Sạch - Đẹp
    </text>
    <g stroke="#DCEEC6" strokeWidth="1.4" fill="none" strokeLinecap="round" strokeLinejoin="round" opacity="0.9">
      <path d="M -13 -52 Q -6 -55 0 -51 Q 6 -55 13 -52 L 13 -46 Q 6 -49 0 -46 Q -6 -49 -13 -46 Z" />
      <line x1="0" y1="-51" x2="0" y2="-46" />
      <path d="M -37 -50 Q -45 -56 -51 -51 Q -44 -45 -37 -50 Z" />
      <path d="M 37 -50 Q 45 -56 51 -51 Q 44 -45 37 -50 Z" />
    </g>
  </g>
);

/**
 * Fallback botanical vector tree in case a transparent PNG asset fails to load.
 */
const FallbackBotanicalTreeSvg: React.FC<{ tree: TreeDescriptor }> = ({ tree }) => {
  const { trunkX, groundY, canopyCenterX: cx, canopyCenterY: cy, canopyRadiusX: rx, canopyRadiusY: ry, index } = tree;
  return (
    <g>
      <path
        d={`M ${trunkX - 135} ${groundY + 14} C ${trunkX - 82} ${groundY - 40}, ${trunkX - 70} ${cy + ry * 0.5}, ${trunkX - 84} ${cy + ry * 0.15} L ${trunkX + 84} ${cy + ry * 0.15} C ${trunkX + 70} ${cy + ry * 0.5}, ${trunkX + 86} ${groundY - 40}, ${trunkX + 140} ${groundY + 14} Z`}
        fill="#6E4726"
        stroke="#3E2511"
        strokeWidth="2"
      />
      <ellipse cx={cx} cy={cy + 20} rx={rx * 0.98} ry={ry * 0.94} fill={`url(#fallback-canopy-${index})`} />
      <ellipse cx={cx - rx * 0.36} cy={cy - ry * 0.15} rx={rx * 0.5} ry={ry * 0.64} fill="#2B7A31" opacity="0.88" />
      <ellipse cx={cx + rx * 0.34} cy={cy - ry * 0.18} rx={rx * 0.5} ry={ry * 0.65} fill="#398F34" opacity="0.88" />
      <ellipse cx={cx} cy={cy - ry * 0.34} rx={rx * 0.58} ry={ry * 0.52} fill="#52AA36" opacity="0.82" />
    </g>
  );
};

/**
 * Single grand photorealistic transparent-PNG mango tree with a massive thick gnarled trunk,
 * broad buttress roots, and enormous sprawling umbrella canopy ("1 cây thân to, tán lớn").
 */
const SingleRealisticMangoTree: React.FC<{
  tree: TreeDescriptor;
  isTwoTreeMode: boolean;
  shakeOffsetX: number;
  shakeOffsetY: number;
  showGardenSign?: boolean;
}> = ({ tree, shakeOffsetX, shakeOffsetY, showGardenSign = false }) => {
  const [imgError, setImgError] = useState(false);
  const { trunkX, groundY, canopyCenterX: cx, canopyCenterY: cy, canopyRadiusX: rx, canopyRadiusY: ry, index } = tree;

  // Massive grand framing (1349x724 native aspect 1.863) so the thick trunk stands proudly
  // at center (x=800) with buttress roots flush on GROUND_Y and canopy spanning ~1490px wide!
  const imgWidth = 1490;
  const imgHeight = 800;
  const imgX = trunkX - imgWidth * 0.496;
  const imgY = groundY + 20 - imgHeight;

  return (
    <g data-part={`MangoTree-${index}`}>
      {/* 1. Wide grand orchard canopy shade & dappled morning sunlight on the lawn */}
      <g data-part="Roots">
        <ellipse cx={trunkX + 8} cy={groundY + 15} rx={rx * 1.04} ry={64} fill={`url(#tree-ground-shadow-${index})`} />
        <ellipse cx={trunkX} cy={groundY + 14} rx={rx * 0.58} ry={32} fill="rgba(14, 54, 18, 0.32)" />
        {/* Warm dappled sunbeams peeking onto the grass */}
        <g fill="rgba(254, 255, 198, 0.28)">
          <ellipse cx={trunkX - rx * 0.62} cy={groundY + 12} rx="46" ry="9" />
          <ellipse cx={trunkX - rx * 0.28} cy={groundY + 27} rx="36" ry="7.5" />
          <ellipse cx={trunkX + rx * 0.3} cy={groundY + 25} rx="48" ry="9.5" />
          <ellipse cx={trunkX + rx * 0.64} cy={groundY + 12} rx="38" ry="8" />
        </g>
        {/* Ground contact ambient occlusion directly beneath the massive flared buttress roots */}
        <ellipse cx={trunkX} cy={groundY + 16} rx={248} ry="18" fill="rgba(22, 36, 10, 0.42)" />
      </g>

      {/* 2. Photorealistic transparent-PNG grand thick mango tree with gentle wind breathing + harvest shake */}
      <g transform={`translate(${shakeOffsetX}, ${shakeOffsetY})`}>
        <g
          className="animate-branch-sway"
          style={{
            transformOrigin: `${trunkX}px ${groundY}px`,
            animationDuration: '8.2s',
            animationDelay: `${index * 1.4}s`,
          }}
        >
          {imgError ? (
            <FallbackBotanicalTreeSvg tree={tree} />
          ) : (
            <image
              href={GRAND_THICK_TREE_PNG}
              x={imgX}
              y={imgY}
              width={imgWidth}
              height={imgHeight}
              preserveAspectRatio="none"
              filter={`url(#tree-realistic-shadow-${index})`}
              onError={() => setImgError(true)}
            />
          )}
        </g>

        {/* Soft natural golden sunbeams slanting across the sprawling lush foliage */}
        <g style={{ pointerEvents: 'none' }}>
          <polygon
            points={`${cx + rx * 0.14},${cy - ry * 0.92} ${cx + rx * 0.48},${cy - ry * 0.86} ${cx + rx * 0.04},${cy + ry * 0.8} ${cx - rx * 0.24},${cy + ry * 0.74}`}
            fill={`url(#sunbeam-grad-${index})`}
          />
          <polygon
            points={`${cx - rx * 0.44},${cy - ry * 0.86} ${cx - rx * 0.18},${cy - ry * 0.92} ${cx - rx * 0.54},${cy + ry * 0.72} ${cx - rx * 0.74},${cy + ry * 0.68}`}
            fill={`url(#sunbeam-grad-${index})`}
            opacity="0.65"
          />
        </g>
      </g>

      {showGardenSign && <SchoolGardenSignSvg x={trunkX + 365} y={groundY - 8} />}

      {/* 3. Foreground lush grass tufts & orchard wildflowers blending the massive roots into the lawn */}
      <g style={{ pointerEvents: 'none' }}>
        <path
          d={`M ${trunkX - 244} ${groundY + 20} Q ${trunkX - 222} ${groundY - 12} ${trunkX - 196} ${groundY + 18} Q ${trunkX - 174} ${groundY - 20} ${trunkX - 148} ${groundY + 17} Q ${trunkX - 124} ${groundY - 12} ${trunkX - 102} ${groundY + 19} Q ${trunkX - 80} ${groundY - 4} ${trunkX - 58} ${groundY + 21} Z`}
          fill="#2E8B2B"
        />
        <path
          d={`M ${trunkX - 224} ${groundY + 21} Q ${trunkX - 202} ${groundY - 4} ${trunkX - 178} ${groundY + 20} Q ${trunkX - 156} ${groundY - 13} ${trunkX - 130} ${groundY + 20} Q ${trunkX - 108} ${groundY} ${trunkX - 84} ${groundY + 21} Z`}
          fill="#67C23A"
        />
        <path
          d={`M ${trunkX + 68} ${groundY + 20} Q ${trunkX + 92} ${groundY - 12} ${trunkX + 116} ${groundY + 18} Q ${trunkX + 140} ${groundY - 20} ${trunkX + 166} ${groundY + 17} Q ${trunkX + 190} ${groundY - 11} ${trunkX + 214} ${groundY + 19} Q ${trunkX + 234} ${groundY - 3} ${trunkX + 252} ${groundY + 21} Z`}
          fill="#2B8428"
        />
        <path
          d={`M ${trunkX + 88} ${groundY + 21} Q ${trunkX + 110} ${groundY - 3} ${trunkX + 134} ${groundY + 20} Q ${trunkX + 158} ${groundY - 12} ${trunkX + 184} ${groundY + 20} Q ${trunkX + 206} ${groundY} ${trunkX + 228} ${groundY + 21} Z`}
          fill="#6DC93E"
        />
        {ORCHARD_WILDFLOWERS.map((fl, i) => (
          <g key={i} transform={`translate(${trunkX + fl.dx}, ${groundY + fl.dy}) scale(${fl.s})`}>
            {[0, 72, 144, 216, 288].map((deg) => (
              <ellipse key={deg} cx="0" cy="-3.6" rx="2.1" ry="3.2" fill={fl.petal} transform={`rotate(${deg})`} />
            ))}
            <circle cx="0" cy="0" r="2.0" fill={fl.center} />
          </g>
        ))}
      </g>
    </g>
  );
};

export const MangoTreeSvg: React.FC<MangoTreeSvgProps> = ({
  trees,
  mangoes,
  canPick,
  activeMangoId,
  harvestPhase,
  canopyShakePos,
  timeSec,
  onSelectMango,
  onHoverMango,
}) => {
  const [hoveredId, setHoveredId] = useState<string | null>(null);

  const isDetachedPhase =
    harvestPhase === 'GAG_MISSED_BASKET' ||
    harvestPhase === 'DROPPING_TO_POUCH' ||
    harvestPhase === 'LOWERING_TO_BASKET' ||
    harvestPhase === 'JOY_JUMP' ||
    harvestPhase === 'GIRL_PICKS_FROM_BASKET' ||
    harvestPhase === 'GAG_HIDE_MANGO' ||
    harvestPhase === 'CELEBRATING_REVEAL';

  const isPreHarvestPhase =
    harvestPhase === 'BOY_CHOOSING' ||
    harvestPhase === 'LOOKING' ||
    harvestPhase === 'POSITIONING' ||
    harvestPhase === 'RAISING_POLE';

  const isTwoTreeMode = trees.length > 1;

  const treeShakes = useMemo(() => {
    return trees.map((tree) => {
      const isShakingTree =
        canopyShakePos &&
        Math.abs(canopyShakePos.x - tree.canopyCenterX) < tree.canopyRadiusX + 140;
      const sx = isShakingTree ? Math.sin(timeSec * 44) * 6.8 * canopyShakePos.intensity : 0;
      const sy = isShakingTree ? Math.cos(timeSec * 54) * 3.1 * canopyShakePos.intensity : 0;
      return { sx, sy };
    });
  }, [canopyShakePos, timeSec, trees]);

  return (
    <g>
      <defs>
        {trees.map((t) => (
          <React.Fragment key={t.index}>
            <filter id={`tree-realistic-shadow-${t.index}`} x="-6%" y="-6%" width="112%" height="114%">
              <feDropShadow dx="0" dy="8" stdDeviation="7" floodColor="#133A14" floodOpacity="0.22" />
            </filter>
            <radialGradient id={`tree-ground-shadow-${t.index}`} cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="rgba(16, 62, 20, 0.38)" />
              <stop offset="68%" stopColor="rgba(22, 74, 24, 0.2)" />
              <stop offset="100%" stopColor="rgba(22, 74, 24, 0)" />
            </radialGradient>
            <radialGradient id={`fallback-canopy-${t.index}`} cx="42%" cy="32%" r="70%">
              <stop offset="0%" stopColor="#46A336" />
              <stop offset="65%" stopColor="#236E2A" />
              <stop offset="100%" stopColor="#14491D" />
            </radialGradient>
            <linearGradient id={`sunbeam-grad-${t.index}`} x1="50%" y1="0%" x2="35%" y2="100%">
              <stop offset="0%" stopColor="#FFF9C4" stopOpacity="0.28" />
              <stop offset="55%" stopColor="#F8FFB8" stopOpacity="0.1" />
              <stop offset="100%" stopColor="#EEFFAA" stopOpacity="0" />
            </linearGradient>
          </React.Fragment>
        ))}
      </defs>

      {trees.map((tree, idx) => (
        <SingleRealisticMangoTree
          key={tree.index}
          tree={tree}
          isTwoTreeMode={isTwoTreeMode}
          shakeOffsetX={treeShakes[idx]?.sx ?? 0}
          shakeOffsetY={treeShakes[idx]?.sy ?? 0}
          showGardenSign={trees.length === 1 || tree.index === trees.length - 1}
        />
      ))}

      {/* Short organic stems attaching each mango naturally into the realistic leafy canopy */}
      <g data-part="Stems">
        {mangoes.map((mango) => {
          const isDetached = mango.picked || (mango.id === activeMangoId && isDetachedPhase);
          if (isDetached) {
            return (
              <path
                key={`stub-${mango.id}`}
                d={`M ${mango.twigTipX} ${mango.twigTipY} Q ${(mango.twigTipX + mango.stemX) * 0.5} ${mango.twigTipY + 6} ${mango.twigTipX + (mango.stemX - mango.twigTipX) * 0.25} ${mango.twigTipY + 10}`}
                stroke="#465E1E"
                strokeWidth="2.1"
                strokeLinecap="round"
                fill="none"
                opacity="0.7"
              />
            );
          }

          const ctrlX = (mango.twigTipX + mango.stemX) * 0.5 + (mango.rotation > 0 ? 3.5 : -3.5);
          const ctrlY = (mango.twigTipY + mango.stemY) * 0.5 + 2.5;
          return (
            <path
              key={`stem-${mango.id}`}
              d={`M ${mango.twigTipX} ${mango.twigTipY} Q ${ctrlX} ${ctrlY} ${mango.stemX} ${mango.stemY + 4}`}
              stroke="#3E581A"
              strokeWidth="2.6"
              strokeLinecap="round"
              fill="none"
              opacity="0.92"
            />
          );
        })}
      </g>

      {/* Interactive 3D mangoes with student names hanging cleanly across the realistic canopy */}
      <g data-part="Mangoes">
        {mangoes.map((mango) => {
          if (mango.picked || (mango.id === activeMangoId && isDetachedPhase)) {
            return null;
          }

          const isBeingTwisted =
            mango.id === activeMangoId &&
            (harvestPhase === 'HOOKING_TWISTING' ||
              (harvestPhase === 'GAG_STUCK_SWITCH' && Boolean(canopyShakePos)));
          const isTargeted = mango.id === activeMangoId;
          const isHovered = canPick && hoveredId === mango.id;
          const isVibrating = isHovered || (isTargeted && isPreHarvestPhase);
          const mangoAnimClass = isBeingTwisted
            ? 'animate-mango-tug'
            : isVibrating
              ? 'animate-mango-vibrate'
              : canPick
                ? 'animate-mango-ready-quiver'
                : 'animate-mango-breeze';

          return (
            <g
              key={mango.id}
              data-mango-id={mango.id}
              transform={`translate(${mango.x}, ${mango.y})`}
              role="button"
              tabIndex={canPick ? 0 : -1}
              aria-label={`Chọn hái quả xoài của ${mango.studentName}`}
              onClick={() => {
                if (canPick) {
                  setHoveredId(null);
                  onSelectMango(mango);
                }
              }}
              onKeyDown={(e) => {
                if (canPick && (e.key === 'Enter' || e.key === ' ')) {
                  e.preventDefault();
                  setHoveredId(null);
                  onSelectMango(mango);
                }
              }}
              onMouseEnter={() => {
                if (canPick) {
                  setHoveredId(mango.id);
                  onHoverMango?.(mango);
                }
              }}
              onMouseLeave={() => {
                if (hoveredId === mango.id) setHoveredId(null);
              }}
              style={{ cursor: canPick ? 'pointer' : 'default', outline: 'none' }}
            >
              <circle cx="0" cy="0" r={Math.max(42, 46 * mango.scale)} fill="transparent" />
              <g
                className={mangoAnimClass}
                style={{
                  animationDelay:
                    isBeingTwisted || isVibrating ? '0s' : `${mango.swayOffset}s`,
                }}
              >
                <g
                  transform={`scale(${mango.scale * (isHovered ? 1.15 : isTargeted ? 1.1 : 1)}) rotate(${mango.rotation})`}
                  style={{ transition: 'transform 160ms cubic-bezier(0.16, 1, 0.3, 1)' }}
                >
                  <MangoFruitSvg
                    variant={mango.colorVariant}
                    uid={mango.id}
                    studentName={mango.studentName}
                    highlight={isHovered || isTargeted}
                  />
                </g>
              </g>
            </g>
          );
        })}
      </g>
    </g>
  );
};
