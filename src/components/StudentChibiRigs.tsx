import React from 'react';
import {
  BoyChibiState,
  CalledRecord,
  ChibiExpression,
  GirlChibiState,
  MangoItem,
} from '../types/game';
import { GROUND_Y, SCENE_WIDTH } from '../utils/treeLayout';
import { MangoFruitSvg } from './MangoFruitSvg';

interface Vec2 {
  x: number;
  y: number;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/**
 * Smooth 2-bone analytical Inverse Kinematics with soft hyper-extension damping
 * (prevents robotic knee/elbow snapping when limbs approach full reach).
 */
function solveTwoBoneIK(
  origin: Vec2,
  target: Vec2,
  len1: number,
  len2: number,
  bendSign: 1 | -1
): { joint: Vec2; end: Vec2; upperDeg: number; lowerDeg: number } {
  const dx = target.x - origin.x;
  const dy = target.y - origin.y;
  const rawDist = Math.hypot(dx, dy) || 0.001;
  const maxHard = len1 + len2 - 0.6;
  const minReach = Math.abs(len1 - len2) + 1.0;

  // Soft-IK damping zone: smoothly eases extension in the last 13% of limb length
  const softStart = maxHard * 0.87;
  const softSpan = maxHard - softStart;
  let dist: number;
  if (rawDist > softStart) {
    const excess = (rawDist - softStart) / Math.max(softSpan, 0.001);
    dist = softStart + softSpan * (1 - Math.exp(-excess));
  } else {
    dist = rawDist;
  }
  dist = clamp(dist, minReach, maxHard);

  const ux = dx / rawDist;
  const uy = dy / rawDist;
  const softEnd: Vec2 = {
    x: origin.x + ux * dist,
    y: origin.y + uy * dist,
  };

  const baseAngle = Math.atan2(dy, dx);
  const cosAngle = clamp((len1 * len1 + dist * dist - len2 * len2) / (2 * len1 * dist), -1, 1);
  const offsetAngle = Math.acos(cosAngle) * bendSign;
  const jointAngle = baseAngle + offsetAngle;

  const joint: Vec2 = {
    x: origin.x + Math.cos(jointAngle) * len1,
    y: origin.y + Math.sin(jointAngle) * len1,
  };

  return {
    joint,
    end: softEnd,
    upperDeg: (Math.atan2(joint.y - origin.y, joint.x - origin.x) * 180) / Math.PI,
    lowerDeg: (Math.atan2(softEnd.y - joint.y, softEnd.x - joint.x) * 180) / Math.PI,
  };
}

/**
 * Anatomically correct elbow bend direction in SVG screen coordinates (+X right, +Y down):
 * - Reaching right (dx > 0): +1 bends elbow naturally DOWNWARD / BACKWARD (never upward into the face!)
 * - Reaching left  (dx < 0): -1 bends elbow naturally DOWNWARD / BACKWARD
 * - Near-vertical  (|dx| <= 8): uses fallbackFacing so arms bend outward/backward naturally.
 */
function getNaturalElbowSign(origin: Vec2, target: Vec2, fallbackSign: 1 | -1): 1 | -1 {
  const dx = target.x - origin.x;
  if (Math.abs(dx) > 8) {
    return dx >= 0 ? 1 : -1;
  }
  return fallbackSign;
}

/**
 * Prevents the thumb from flipping upside-down when an arm points left (|angle| > 90 deg).
 */
function shouldFlipHandY(angleDeg: number): boolean {
  let norm = ((angleDeg + 180) % 360 + 360) % 360 - 180;
  if (norm === -180) norm = 180;
  return Math.abs(norm) > 90;
}

interface SmoothedVecState {
  x: number;
  y: number;
  t: number;
}

/**
 * Frame-rate-independent exponential smoothing for hand targets so arms glide smoothly
 * across gesture/phase transitions without jarring snaps (snaps cleanly on teleports > 170px).
 */
function smoothVec2Step(
  ref: React.MutableRefObject<SmoothedVecState | null>,
  target: Vec2,
  timeSec: number,
  speed = 16
): Vec2 {
  const prev = ref.current;
  if (!prev) {
    ref.current = { x: target.x, y: target.y, t: timeSec };
    return target;
  }
  const dt = timeSec - prev.t;
  const dist = Math.hypot(target.x - prev.x, target.y - prev.y);
  if (dt <= 0 || dt > 0.25 || dist > 170) {
    ref.current = { x: target.x, y: target.y, t: timeSec };
    return target;
  }
  const alpha = 1 - Math.exp(-speed * dt);
  const nx = prev.x + (target.x - prev.x) * alpha;
  const ny = prev.y + (target.y - prev.y) * alpha;
  ref.current = { x: nx, y: ny, t: timeSec };
  return { x: nx, y: ny };
}

/**
 * 3D-shaded tapered capsule bone segment from joint A to joint B with cylindrical specular rim.
 */
const CapsuleLimb3D: React.FC<{
  a: Vec2;
  b: Vec2;
  r1: number;
  r2: number;
  fill: string;
  stroke: string;
  highlightOpacity?: number;
}> = ({ a, b, r1, r2, fill, stroke, highlightOpacity = 0.28 }) => {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy) || 0.001;
  const deg = (Math.atan2(dy, dx) * 180) / Math.PI;
  return (
    <g transform={`translate(${a.x}, ${a.y}) rotate(${deg})`}>
      <path
        d={`M 0 ${-r1} L ${len} ${-r2} A ${r2} ${r2} 0 0 1 ${len} ${r2} L 0 ${r1} A ${r1} ${r1} 0 0 1 0 ${-r1} Z`}
        fill={fill}
        stroke={stroke}
        strokeWidth="1.35"
        strokeLinejoin="round"
      />
      {/* Soft cylindrical 3D specular sheen along upper curve */}
      <line
        x1={r1 * 0.35}
        y1={-r1 * 0.44}
        x2={Math.max(r1 * 0.5, len - r2 * 0.35)}
        y2={-r2 * 0.44}
        stroke={`rgba(255,255,255,${highlightOpacity})`}
        strokeWidth={Math.max(1.8, (r1 + r2) * 0.22)}
        strokeLinecap="round"
      />
    </g>
  );
};

/**
 * Cute 3D puffy school-shirt short sleeve wrapped cleanly over the upper arm bone.
 */
const PuffySleeve3D: React.FC<{
  shoulder: Vec2;
  elbow: Vec2;
  radius?: number;
  fill: string;
  stroke?: string;
}> = ({ shoulder, elbow, radius = 9.4, fill, stroke = '#94A3B8' }) => {
  const dx = elbow.x - shoulder.x;
  const dy = elbow.y - shoulder.y;
  const len = Math.hypot(dx, dy) || 0.001;
  const sleeveLen = Math.min(len * 0.72, 22);
  const deg = (Math.atan2(dy, dx) * 180) / Math.PI;
  return (
    <g transform={`translate(${shoulder.x}, ${shoulder.y}) rotate(${deg})`}>
      <path
        d={`M -2 ${-radius * 0.88}
            C ${sleeveLen * 0.35} ${-radius * 1.12}, ${sleeveLen * 0.78} ${-radius * 1.08}, ${sleeveLen} ${-radius * 0.92}
            Q ${sleeveLen + 3.2} 0 ${sleeveLen} ${radius * 0.92}
            C ${sleeveLen * 0.78} ${radius * 1.08}, ${sleeveLen * 0.35} ${radius * 1.12}, -2 ${radius * 0.88}
            A ${radius * 0.88} ${radius * 0.88} 0 0 1 -2 ${-radius * 0.88} Z`}
        fill={fill}
        stroke={stroke}
        strokeWidth="1.4"
        strokeLinejoin="round"
      />
      {/* Crisp curved cuff hem detail & soft specular highlight */}
      <path
        d={`M ${sleeveLen - 2.4} ${-radius * 0.82} Q ${sleeveLen + 0.6} 0 ${sleeveLen - 2.4} ${radius * 0.82}`}
        fill="none"
        stroke="#CBD5E1"
        strokeWidth="1.2"
        strokeLinecap="round"
      />
      <line
        x1="2"
        y1={-radius * 0.45}
        x2={sleeveLen - 4}
        y2={-radius * 0.48}
        stroke="rgba(255,255,255,0.75)"
        strokeWidth="2.6"
        strokeLinecap="round"
      />
    </g>
  );
};

/**
 * Cute 4-point sparkle star used in eyes & playful celebration accents.
 */
const SparkleStar: React.FC<{ cx: number; cy: number; r: number; fill?: string; opacity?: number }> = ({
  cx,
  cy,
  r,
  fill = '#FFFBEB',
  opacity = 1,
}) => (
  <path
    d={`M ${cx} ${cy - r} Q ${cx} ${cy} ${cx + r} ${cy} Q ${cx} ${cy} ${cx} ${cy + r} Q ${cx} ${cy} ${cx - r} ${cy} Q ${cx} ${cy} ${cx} ${cy - r} Z`}
    fill={fill}
    opacity={opacity}
  />
);

/**
 * Dynamic anime/chibi emotion VFX floating smoothly beside the character's head
 * (exclamation marks, sweat-drop, sparkles, music note, question mark, wink glint, sneeze puff).
 */
const ChibiEmotionFx: React.FC<{
  expression: ChibiExpression;
  timeSec: number;
  facing: 1 | -1;
}> = ({ expression, timeSec, facing }) => {
  const bob = Math.sin(timeSec * 8.5) * 3.2;
  const side = facing;

  if (expression === 'surprised') {
    const pop = 1 + Math.sin(timeSec * 18) * 0.1;
    return (
      <g transform={`translate(${side * 46}, ${-66 + bob}) scale(${pop})`}>
        <g transform="rotate(10)">
          <rect x="-4" y="-18" width="6.5" height="16" rx="3.2" fill="#EF4444" stroke="#FFFDF8" strokeWidth="1.8" />
          <circle cx="-0.8" cy="3.5" r="3.4" fill="#EF4444" stroke="#FFFDF8" strokeWidth="1.6" />
        </g>
        <g transform="translate(11, 3) rotate(22) scale(0.84)">
          <rect x="-4" y="-18" width="6.5" height="16" rx="3.2" fill="#F97316" stroke="#FFFDF8" strokeWidth="1.8" />
          <circle cx="-0.8" cy="3.5" r="3.4" fill="#F97316" stroke="#FFFDF8" strokeWidth="1.6" />
        </g>
      </g>
    );
  }

  if (expression === 'confused') {
    const tilt = Math.sin(timeSec * 5.2) * 12;
    return (
      <g transform={`translate(${side * 42}, ${-68 + bob}) rotate(${tilt})`}>
        <text
          x="0"
          y="0"
          textAnchor="middle"
          fontSize="26"
          fontWeight="900"
          fill="#F59E0B"
          stroke="#FFFDF8"
          strokeWidth="3.8"
          paintOrder="stroke"
          style={{ fontFamily: 'var(--font-display)' }}
        >
          ?
        </text>
      </g>
    );
  }

  if (expression === 'focused') {
    const dropY = (timeSec * 14) % 9;
    return (
      <g transform={`translate(${side * 34}, ${-46 + dropY * 0.6})`}>
        <path
          d="M 0 -8 C 4.5 -1, 5.5 4, 0 6.5 C -5.5 4, -4.5 -1, 0 -8 Z"
          fill="#60A5FA"
          stroke="#FFFFFF"
          strokeWidth="1.5"
        />
        <ellipse cx="-1.3" cy="0.5" rx="1.2" ry="2.2" fill="#FFFFFF" opacity="0.85" />
      </g>
    );
  }

  if (expression === 'excited') {
    const pulse = 0.85 + Math.sin(timeSec * 11) * 0.22;
    return (
      <g>
        <g transform={`translate(${-46}, ${-52 + bob * 0.8}) scale(${pulse})`}>
          <SparkleStar cx={0} cy={0} r={8.5} fill="#FACC15" />
          <SparkleStar cx={0} cy={0} r={4.2} fill="#FFFFFF" />
        </g>
        <g transform={`translate(${46}, ${-58 - bob * 0.8}) scale(${1.1 - pulse * 0.15})`}>
          <SparkleStar cx={0} cy={0} r={7.2} fill="#FB7185" />
          <SparkleStar cx={0} cy={0} r={3.5} fill="#FFFFFF" />
        </g>
      </g>
    );
  }

  if (expression === 'laughing') {
    const sway = Math.sin(timeSec * 7.5) * 10;
    return (
      <g transform={`translate(${side * 46}, ${-60 + bob}) rotate(${sway})`}>
        <text
          x="0"
          y="0"
          textAnchor="middle"
          fontSize="22"
          fontWeight="900"
          fill="#FB7185"
          stroke="#FFFDF8"
          strokeWidth="3.2"
          paintOrder="stroke"
        >
          ♪
        </text>
      </g>
    );
  }

  if (expression === 'cheeky') {
    const pulse = 0.85 + Math.sin(timeSec * 13) * 0.2;
    return (
      <g transform={`translate(${side * 42}, ${-40 + bob * 0.5}) scale(${pulse})`}>
        <SparkleStar cx={0} cy={0} r={8} fill="#F472B6" />
        <SparkleStar cx={0} cy={0} r={4} fill="#FEF08A" />
      </g>
    );
  }

  if (expression === 'sneezing') {
    const puff = 0.7 + Math.abs(Math.sin(timeSec * 16)) * 0.5;
    return (
      <g transform={`translate(${side * 44}, -16) scale(${puff})`} opacity="0.9">
        <circle cx="0" cy="0" r="6" fill="#FFFFFF" stroke="#CBD5E1" strokeWidth="1.2" />
        <circle cx={side * 8} cy="-4" r="4.5" fill="#FFFFFF" stroke="#CBD5E1" strokeWidth="1.1" />
        <circle cx={side * 12} cy="4" r="3.4" fill="#FFFFFF" stroke="#CBD5E1" strokeWidth="1" />
      </g>
    );
  }

  return null;
};

/**
 * Cute bouncy cartoon dust clouds kicking up behind agile running or skipping sneakers!
 */
const ChibiRunningDustFx: React.FC<{
  x: number;
  facing: 1 | -1;
  walkCycle: number;
  active: boolean;
}> = ({ x, facing, walkCycle, active }) => {
  if (!active) return null;
  const phase = (walkCycle / Math.PI) % 1;
  const drift = phase * 34;
  const opacity = clamp((1 - phase) * 0.78, 0, 0.78);
  const scale = 0.55 + phase * 0.75;
  return (
    <g
      transform={`translate(${x - facing * (22 + drift)}, ${GROUND_Y - 4 - phase * 10}) scale(${scale})`}
      opacity={opacity}
    >
      <circle cx="0" cy="0" r="9" fill="#FFFDF5" />
      <circle cx={-facing * 8} cy="3" r="6.5" fill="#F8F4E3" />
      <circle cx={facing * 6} cy="-5" r="5.5" fill="#FFFFFF" />
    </g>
  );
};

/**
 * Articulated cute 3D Chibi hand (aligned to forearm angle) with thumb, open wave, pointing finger, or grip pose.
 */
const ChibiHandSvg: React.FC<{
  x: number;
  y: number;
  angleDeg: number;
  skinGradId: string;
  pose?: 'relaxed' | 'open' | 'point' | 'grip';
  scale?: number;
  flipY?: boolean;
}> = ({ x, y, angleDeg, skinGradId, pose = 'relaxed', scale = 1, flipY = false }) => (
  <g transform={`translate(${x}, ${y}) rotate(${angleDeg}) scale(${scale}, ${flipY ? -scale : scale})`}>
    {pose === 'point' ? (
      <>
        {/* Cute pointing index finger */}
        <path
          d="M 2 -4.5 L 14 -4.2 C 16.5 -4.1, 16.5 0.3, 13.8 0.4 L 3 1.2 Z"
          fill={`url(#${skinGradId})`}
          stroke="#B87A50"
          strokeWidth="1.2"
          strokeLinejoin="round"
        />
        {/* Soft palm & curled fingers */}
        <ellipse cx="0" cy="1.2" rx="7.2" ry="6.2" fill={`url(#${skinGradId})`} stroke="#B87A50" strokeWidth="1.2" />
        {/* Cute thumb */}
        <ellipse cx="-1.5" cy="-5.2" rx="4.2" ry="2.7" transform="rotate(-24 -1.5 -5.2)" fill={`url(#${skinGradId})`} stroke="#B87A50" strokeWidth="1.15" />
      </>
    ) : pose === 'open' ? (
      <>
        {/* Spread playful chibi fingers */}
        <ellipse cx="6.2" cy="-5.0" rx="4.4" ry="2.3" transform="rotate(-24 6.2 -5.0)" fill={`url(#${skinGradId})`} stroke="#B87A50" strokeWidth="1.05" />
        <ellipse cx="8.2" cy="-0.8" rx="4.6" ry="2.3" transform="rotate(-4 8.2 -0.8)" fill={`url(#${skinGradId})`} stroke="#B87A50" strokeWidth="1.05" />
        <ellipse cx="6.8" cy="3.6" rx="4.2" ry="2.2" transform="rotate(18 6.8 3.6)" fill={`url(#${skinGradId})`} stroke="#B87A50" strokeWidth="1.05" />
        {/* Plump chibi palm */}
        <circle cx="0" cy="0" r="7.4" fill={`url(#${skinGradId})`} stroke="#B87A50" strokeWidth="1.2" />
        {/* Cute thumb */}
        <ellipse cx="-1.2" cy="-6.6" rx="4.0" ry="2.5" transform="rotate(-42 -1.2 -6.6)" fill={`url(#${skinGradId})`} stroke="#B87A50" strokeWidth="1.1" />
        <ellipse cx="-1.5" cy="-1.5" rx="2.6" ry="1.8" fill="rgba(255,255,255,0.42)" />
      </>
    ) : pose === 'grip' ? (
      <>
        <ellipse cx="0.6" cy="0.4" rx="7.6" ry="6.8" fill={`url(#${skinGradId})`} stroke="#B87A50" strokeWidth="1.25" />
        <path d="M -2.5 -2.2 Q 2.5 -3.6 5.4 -0.8" stroke="#C58258" strokeWidth="1.1" fill="none" strokeLinecap="round" />
        <ellipse cx="-2.2" cy="-4.6" rx="4.1" ry="2.6" transform="rotate(-18 -2.2 -4.6)" fill={`url(#${skinGradId})`} stroke="#B87A50" strokeWidth="1.15" />
        <ellipse cx="-1.4" cy="-0.8" rx="2.2" ry="1.4" fill="rgba(255,255,255,0.38)" />
      </>
    ) : (
      <>
        {/* Soft plump chibi mitten hand with expressive thumb */}
        <ellipse cx="1.2" cy="0.4" rx="7.9" ry="6.6" fill={`url(#${skinGradId})`} stroke="#B87A50" strokeWidth="1.2" />
        <ellipse cx="-1.2" cy="-5.4" rx="4.1" ry="2.6" transform="rotate(-30 -1.2 -5.4)" fill={`url(#${skinGradId})`} stroke="#B87A50" strokeWidth="1.15" />
        <ellipse cx="-1.5" cy="-1.2" rx="2.5" ry="1.5" fill="rgba(255,255,255,0.42)" />
      </>
    )}
  </g>
);

/**
 * Jar of Muối Tôm Tây Ninh with glossy 3D glass rim, red screw lid & vivid orange-red shrimp salt grains.
 */
export const TayNinhSaltJarSvg: React.FC<{ scale?: number }> = ({ scale = 1 }) => (
  <g transform={`scale(${scale})`}>
    <rect x="-12.5" y="-14" width="25" height="29" rx="7" fill="#FFF7ED" stroke="#9A3412" strokeWidth="1.6" />
    <rect x="-10.2" y="-5.5" width="20.4" height="18" rx="4.5" fill="#EA580C" />
    <rect x="-10.2" y="4" width="20.4" height="8.5" rx="4" fill="#C2410C" opacity="0.45" />
    <circle cx="-5" cy="-1" r="1.4" fill="#FDBA74" />
    <circle cx="4" cy="1" r="1.5" fill="#9A3412" />
    <circle cx="-2" cy="6" r="1.4" fill="#FDE047" />
    <circle cx="5" cy="8" r="1.3" fill="#FED7AA" />
    <circle cx="-6" cy="9" r="1.2" fill="#7C2D12" />
    <rect x="-10.5" y="-3" width="21" height="10" rx="2" fill="#FFFBEB" opacity="0.96" />
    <text
      x="0"
      y="1.2"
      textAnchor="middle"
      dominantBaseline="middle"
      fontSize="4.6"
      fontWeight="800"
      fill="#C2410C"
      style={{ fontFamily: 'var(--font-sans)' }}
    >
      MUỐI
    </text>
    <text
      x="0"
      y="5.6"
      textAnchor="middle"
      dominantBaseline="middle"
      fontSize="3.8"
      fontWeight="700"
      fill="#9A3412"
      style={{ fontFamily: 'var(--font-sans)' }}
    >
      TÂY NINH
    </text>
    <rect x="-11.5" y="-20.5" width="23" height="7.5" rx="3.4" fill="#EF4444" stroke="#7F1D1D" strokeWidth="1.4" />
    <rect x="-9" y="-19.5" width="18" height="2.4" rx="1.2" fill="#FCA5A5" opacity="0.7" />
    <line x1="-8" y1="-10" x2="-8" y2="10" stroke="rgba(255,255,255,0.75)" strokeWidth="2.4" strokeLinecap="round" />
    <circle cx="-8" cy="-12" r="1.2" fill="#FFFFFF" />
  </g>
);

/**
 * Boy's bright royal-blue chibi school backpack placed safely beside the mango tree roots (matching image_5b1551ec.png).
 */
export const BoyGroundedBackpackSvg: React.FC<{ x: number; y: number }> = ({ x, y }) => (
  <g transform={`translate(${x}, ${y})`}>
    <ellipse cx="0" cy="16" rx="28" ry="7" fill="rgba(22, 60, 18, 0.24)" />
    {/* Side pocket with bottle accent */}
    <g transform="translate(-21.5, 1)">
      <rect x="-4.5" y="-8" width="9" height="17" rx="3.5" fill="#1D4ED8" stroke="#1E3A8A" strokeWidth="1.2" />
      <line x1="-2" y1="-5" x2="-2" y2="5" stroke="#93C5FD" strokeWidth="1.4" strokeLinecap="round" opacity="0.7" />
    </g>
    {/* Top loop handle */}
    <path d="M -8 -24 Q 0 -35 8 -24" fill="none" stroke="#1E3A8A" strokeWidth="3.2" strokeLinecap="round" />
    {/* Main bright royal-blue rounded backpack body */}
    <rect x="-19.5" y="-26" width="39" height="40" rx="15" fill="#2563EB" stroke="#1E3A8A" strokeWidth="1.8" />
    <path d="M -14 -21 Q 0 -27 14 -21" fill="none" stroke="rgba(191,219,254,0.72)" strokeWidth="3" strokeLinecap="round" />
    {/* Rounded royal-blue front zipper pocket */}
    <rect x="-14.5" y="-6.5" width="29" height="17.5" rx="7" fill="#3B82F6" stroke="#1E3A8A" strokeWidth="1.4" />
    <path d="M -11 -15.5 Q 0 -19.5 11 -15.5" fill="none" stroke="#93C5FD" strokeWidth="1.5" strokeLinecap="round" />
    <line x1="-10.5" y1="-2" x2="10.5" y2="-2" stroke="#1E3A8A" strokeWidth="1.2" strokeLinecap="round" />
    <circle cx="7" cy="-2" r="1.8" fill="#FDE047" />
  </g>
);

/**
 * Bamboo mango-harvesting pole with golden woven rattan catching net resting on the grass (matching image_5b1551ec.png).
 */
export const GroundedPoleSvg: React.FC<{ x: number; y: number }> = ({ x, y }) => (
  <g transform={`translate(${x}, ${y}) rotate(-7)`}>
    <ellipse cx="0" cy="9" rx="95" ry="6" fill="rgba(22, 60, 18, 0.2)" />
    <line x1="-88" y1="0" x2="88" y2="0" stroke="#784C12" strokeWidth="10" strokeLinecap="round" />
    <line x1="-88" y1="0" x2="88" y2="0" stroke="#E5B952" strokeWidth="6.6" strokeLinecap="round" />
    <line x1="-86" y1="-1.5" x2="86" y2="-1.5" stroke="#FEF3B2" strokeWidth="2" strokeLinecap="round" opacity="0.75" />
    {[-52, -16, 20, 56].map((nx) => (
      <rect key={nx} x={nx - 1.8} y="-5" width="3.6" height="10" rx="1.3" fill="#8C5918" />
    ))}
    {/* Woven rattan collar + golden braided catching net basket */}
    <rect x="78" y="-5.6" width="11" height="11.2" rx="2.4" fill="#D99B3C" stroke="#784410" strokeWidth="1.2" />
    <path d="M 88 -12 C 110 -16, 120 -6, 118 8 C 115 20, 96 22, 86 12 Z" fill="rgba(251, 191, 36, 0.32)" stroke="#B46914" strokeWidth="2.1" />
    <path d="M 92 -10 L 106 16 M 101 -12 L 114 11 M 90 4 L 115 -5 M 93 12 L 116 4" stroke="#B46914" strokeWidth="1.25" opacity="0.82" />
    <ellipse cx="87" cy="0" rx="5.5" ry="13" fill="none" stroke="#92400E" strokeWidth="2.4" />
  </g>
);

/**
 * Girl's cute pastel-pink chibi school backpack placed safely on the grass (matching image_5b1551ec.png).
 */
export const GirlGroundedBackpackSvg: React.FC<{ x: number; y: number }> = ({ x, y }) => (
  <g transform={`translate(${x}, ${y})`}>
    <ellipse cx="0" cy="16" rx="27" ry="7" fill="rgba(22, 60, 18, 0.24)" />
    <path d="M -8 -23 Q 0 -34 8 -23" fill="none" stroke="#BE185D" strokeWidth="3.2" strokeLinecap="round" />
    <rect x="-18.5" y="-25" width="37" height="39" rx="15" fill="#F472B6" stroke="#BE185D" strokeWidth="1.8" />
    <path d="M -13 -20 Q 0 -26 13 -20" fill="none" stroke="rgba(255,241,247,0.82)" strokeWidth="3" strokeLinecap="round" />
    <rect x="-13.5" y="-6" width="27" height="17" rx="7" fill="#FBCFE8" stroke="#DB2777" strokeWidth="1.4" />
    <line x1="-10" y1="-2" x2="10" y2="-2" stroke="#BE185D" strokeWidth="1.15" strokeLinecap="round" />
    <circle cx="6.5" cy="-2" r="1.7" fill="#FDE047" />
    {/* Side pocket accent */}
    <rect x="16" y="-5" width="5.5" height="15" rx="2.5" fill="#EC4899" stroke="#BE185D" strokeWidth="1.1" />
  </g>
);

/**
 * Woven 3D-shaded bamboo harvest basket encircled by a Ca Dong geometric brocade band (matching reference photo).
 */
export const BambooBasketSvg: React.FC<{
  pickedRecords: CalledRecord[];
  scale?: number;
  uidPrefix?: string;
}> = ({ pickedRecords, scale = 1, uidPrefix = 'bsk' }) => {
  const visible = pickedRecords.slice(-12);
  return (
    <g transform={`scale(${scale})`}>
      {/* Sturdy arched woven bamboo handle (quai cầm chắc chắn) behind rim */}
      <path
        d="M -39 -24 C -36 -62, 36 -62, 39 -24"
        fill="none"
        stroke="#6D3C10"
        strokeWidth="8.2"
        strokeLinecap="round"
      />
      <path
        d="M -39 -24 C -36 -62, 36 -62, 39 -24"
        fill="none"
        stroke="#E4AA56"
        strokeWidth="4.8"
        strokeLinecap="round"
      />
      <path
        d="M -34 -32 C -26 -55, 26 -55, 34 -32"
        fill="none"
        stroke="rgba(255, 248, 220, 0.62)"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
      {/* Woven rattan bindings anchoring handle to basket rim */}
      <rect x="-43" y="-28" width="7" height="7.5" rx="2" fill="#B91C1C" stroke="#7F1D1D" strokeWidth="0.9" />
      <rect x="36" y="-28" width="7" height="7.5" rx="2" fill="#B91C1C" stroke="#7F1D1D" strokeWidth="0.9" />
      <ellipse cx="0" cy="-24" rx="45" ry="12.5" fill="#784414" />
      {visible.map((rec, i) => {
        const row = Math.floor(i / 4);
        const col = i % 4;
        const mx = (col - 1.5) * 16 + (row % 2 === 1 ? 6 : 0);
        const my = -26 - row * 12;
        const rot = ((i * 37) % 44) - 22;
        return (
          <g key={rec.mangoId} transform={`translate(${mx}, ${my}) scale(0.42) rotate(${rot})`}>
            <MangoFruitSvg
              variant={rec.colorVariant}
              uid={`${uidPrefix}-${rec.mangoId}`}
              showStemAndLeaves={false}
            />
          </g>
        );
      })}
      {/* Main woven bamboo shell */}
      <path
        d="M -45 -24 L -34 11 C -31 19, 31 19, 34 11 L 45 -24 Z"
        fill="#D6943F"
        stroke="#734112"
        strokeWidth="2.1"
      />
      <path d="M -39 -22 L -29 11 C -26 16, -14 17, -12 12 L -17 -22 Z" fill="rgba(255,244,214,0.26)" />
      {/* Woven vertical ribs */}
      <path d="M -26 -22 L -21 14 M -9 -21 L -7 16 M 9 -21 L 7 16 M 26 -22 L 21 14" stroke="#8A4F17" strokeWidth="1.4" opacity="0.55" />
      <path d="M -42 -15 Q 0 -6 42 -15" stroke="#8A4F17" strokeWidth="2.0" fill="none" opacity="0.6" />
      {/* Prominent Ca Dong red/white/yellow geometric diamond brocade band wrapped around basket */}
      <path
        d="M -41 -12 Q 0 -2 41 -12 L 38 1 Q 0 11 -38 1 Z"
        fill="#B91C1C"
        stroke="#7F1D1D"
        strokeWidth="1.2"
      />
      <path d="M -40.5 -10.8 Q 0 -1.2 40.5 -10.8" fill="none" stroke="#FDE047" strokeWidth="1.3" />
      <path d="M -38.5 -0.2 Q 0 9.4 38.5 -0.2" fill="none" stroke="#FDE047" strokeWidth="1.3" />
      {[-28, -14, 0, 14, 28].map((dx) => {
        const yCurve = (1 - (dx / 42) * (dx / 42)) * 4.2 - 5.2;
        return (
          <g key={dx} transform={`translate(${dx}, ${yCurve})`}>
            <polygon points="0,-4.4 5.4,0 0,4.4 -5.4,0" fill="#18181B" stroke="#FFFFFF" strokeWidth="1.15" />
            <polygon points="0,-2.0 2.4,0 0,2.0 -2.4,0" fill="#FDE047" />
          </g>
        );
      })}
      {/* Lower woven rattan band */}
      <path d="M -36 5 Q 0 14 36 5" stroke="#8A4F17" strokeWidth="2.0" fill="none" opacity="0.68" />
      {/* Braided top rim */}
      <path
        d="M -48 -26 Q 0 -15 48 -26 Q 49 -19 44 -18 Q 0 -7 -44 -18 Q -49 -19 -48 -26 Z"
        fill="#F4C275"
        stroke="#734112"
        strokeWidth="2"
      />
      <path d="M -34 -22 Q -10 -17 14 -20" stroke="rgba(255,255,255,0.55)" strokeWidth="2" strokeLinecap="round" fill="none" />
    </g>
  );
};

interface BrowMusclePoints {
  outerY: number;
  midY: number;
  innerY: number;
}

interface FacialMuscleRig {
  cheekPuff: number;
  jawDrop: number;
  cheekLiftL: number;
  cheekLiftR: number;
  blushScale: number;
  blushOpacityBoost: number;
  lowerLidLift: number;
  eyeWidthScale: number;
  eyeHeightScale: number;
  pupilScale: number;
  noseLift: number;
  browL: BrowMusclePoints;
  browR: BrowMusclePoints;
  talkOpen: number;
  talkWidth: number;
  laughPulse: number;
  smileTension: number;
}

/**
 * Coupled 3D Chibi Facial Muscle Rig (blendshape driver):
 * Coordinates cheeks, jaw, eyebrows, lower eyelids, nose, and mouth muscles together!
 */
function computeFacialMuscleRig(
  expression: ChibiExpression,
  isTalking: boolean,
  timeSec: number,
  facing: 1 | -1,
  isGirl: boolean
): FacialMuscleRig {
  const phase = isGirl ? 1.35 : 0;
  // Multi-harmonic natural Vietnamese speech syllable envelope (varied "a / ô / ê / i" shapes)
  const rawSyllable = isTalking
    ? clamp(
        0.34 +
          Math.sin(timeSec * 14.5 + phase) * 0.34 +
          Math.sin(timeSec * 23.2 + phase * 1.7) * 0.24 +
          Math.cos(timeSec * 9.1) * 0.14,
        0.06,
        1
      )
    : 0;
  const talkWidth = isTalking
    ? clamp(0.86 + Math.cos(timeSec * 11.4 + phase) * 0.28, 0.56, 1.2)
    : 1;
  const microBreath = Math.sin(timeSec * 2.8 + phase);
  const laughPulse =
    expression === 'laughing' || expression === 'excited'
      ? Math.sin(timeSec * 11.5 + phase) * 0.5 + 0.5
      : 0;

  let cheekPuff = 0.6 + microBreath * 0.32;
  let jawDrop = rawSyllable * 1.9;
  let cheekLiftL = 0.8 + microBreath * 0.25 + rawSyllable * 0.6;
  let cheekLiftR = 0.8 + microBreath * 0.25 + rawSyllable * 0.6;
  let blushScale = 1.0 + rawSyllable * 0.04;
  let blushOpacityBoost = 0;
  let lowerLidLift = 0.6 + rawSyllable * 0.4;
  let eyeWidthScale = 1.0;
  let eyeHeightScale = 1.0;
  let pupilScale = 1.0;
  let noseLift = rawSyllable * 0.4;
  let smileTension = 0.55;

  // Base relaxed friendly eyebrows (higher Y = lower on screen; negative Y is up)
  let browL: BrowMusclePoints = {
    outerY: -48.6 - rawSyllable * 1.2 - microBreath * 0.35,
    midY: -52.4 - rawSyllable * 1.5 - microBreath * 0.45,
    innerY: -48.6 - rawSyllable * 1.1 - microBreath * 0.35,
  };
  let browR: BrowMusclePoints = { ...browL };

  if (expression === 'laughing') {
    cheekPuff = 2.4 + laughPulse * 0.85;
    jawDrop = Math.max(jawDrop, 1.4 + laughPulse * 0.8);
    cheekLiftL = 3.2 + laughPulse * 0.9;
    cheekLiftR = 3.2 + laughPulse * 0.9;
    blushScale = 1.14 + laughPulse * 0.06;
    blushOpacityBoost = 0.14;
    lowerLidLift = 2.6;
    noseLift = 1.2 + laughPulse * 0.4;
    smileTension = 1.0;
    browL = { outerY: -49.5, midY: -54.2 - laughPulse * 0.9, innerY: -49.8 };
    browR = { ...browL };
  } else if (expression === 'excited') {
    cheekPuff = 2.0 + laughPulse * 0.7;
    jawDrop = Math.max(jawDrop, 1.5 + laughPulse * 0.6);
    cheekLiftL = 2.4 + laughPulse * 0.8;
    cheekLiftR = 2.4 + laughPulse * 0.8;
    blushScale = 1.12 + laughPulse * 0.05;
    blushOpacityBoost = 0.12;
    lowerLidLift = 1.8 + laughPulse * 0.5;
    eyeWidthScale = 1.07;
    eyeHeightScale = 1.09;
    pupilScale = 1.08;
    noseLift = 0.9 + laughPulse * 0.3;
    smileTension = 0.95;
    browL = { outerY: -50.8, midY: -56.4 - laughPulse * 1.1, innerY: -51.0 };
    browR = { ...browL };
  } else if (expression === 'surprised') {
    const tremor = Math.sin(timeSec * 14) * 0.4;
    cheekPuff = 0.2;
    jawDrop = Math.max(jawDrop, 2.2 + tremor * 0.4);
    cheekLiftL = -0.6;
    cheekLiftR = -0.6;
    blushScale = 1.08;
    blushOpacityBoost = 0.08;
    lowerLidLift = 0;
    eyeWidthScale = 1.1;
    eyeHeightScale = 1.12;
    pupilScale = 0.9;
    noseLift = -0.3;
    smileTension = 0.15;
    browL = { outerY: -51.4, midY: -57.2 - tremor, innerY: -51.8 };
    browR = { ...browL };
  } else if (expression === 'focused') {
    const focusPulse = Math.sin(timeSec * 4.2) * 0.35;
    cheekPuff = -0.5;
    jawDrop = rawSyllable * 1.2;
    cheekLiftL = 0.3;
    cheekLiftR = 0.3;
    blushScale = 0.96;
    lowerLidLift = 1.1;
    eyeWidthScale = 1.01;
    eyeHeightScale = 0.95;
    pupilScale = 0.94;
    noseLift = 0.2;
    smileTension = 0.25;
    browL = { outerY: -49.2, midY: -49.0 + focusPulse, innerY: -44.8 + focusPulse };
    browR = { outerY: -49.2, midY: -49.0 + focusPulse, innerY: -44.8 + focusPulse };
  } else if (expression === 'confused') {
    const quirk = Math.sin(timeSec * 5.2) * 0.9;
    cheekPuff = 0.4;
    cheekLiftL = 1.0;
    cheekLiftR = -0.3;
    lowerLidLift = 0.5;
    browL = { outerY: -47.2, midY: -53.2 - quirk, innerY: -47.0 };
    browR = { outerY: -51.2 + quirk, midY: -46.8 + quirk, innerY: -49.8 };
  } else if (expression === 'cheeky') {
    const winkSide = facing === 1 ? 1 : -1;
    cheekPuff = 1.8 + Math.sin(timeSec * 6.5) * 0.4;
    cheekLiftL = winkSide === -1 ? 3.2 : 1.4;
    cheekLiftR = winkSide === 1 ? 3.2 : 1.4;
    blushScale = 1.12;
    blushOpacityBoost = 0.12;
    lowerLidLift = 1.6;
    noseLift = 0.8;
    smileTension = 0.9;
    browL =
      winkSide === -1
        ? { outerY: -47.2, midY: -49.4, innerY: -46.8 }
        : { outerY: -50.2, midY: -55.2, innerY: -49.8 };
    browR =
      winkSide === 1
        ? { outerY: -47.2, midY: -49.4, innerY: -46.8 }
        : { outerY: -50.2, midY: -55.2, innerY: -49.8 };
  } else if (expression === 'sneezing') {
    const scrunch = Math.sin(timeSec * 24) * 0.7;
    cheekPuff = 1.5;
    jawDrop = 1.9 + scrunch * 0.5;
    cheekLiftL = 2.8;
    cheekLiftR = 2.8;
    blushScale = 1.16;
    blushOpacityBoost = 0.16;
    noseLift = 1.9 + scrunch * 0.4;
    browL = { outerY: -47.0, midY: -48.2, innerY: -43.8 };
    browR = { ...browL };
  }

  return {
    cheekPuff,
    jawDrop,
    cheekLiftL,
    cheekLiftR,
    blushScale,
    blushOpacityBoost,
    lowerLidLift,
    eyeWidthScale,
    eyeHeightScale,
    pupilScale,
    noseLift,
    browL,
    browR,
    talkOpen: rawSyllable,
    talkWidth,
    laughPulse,
    smileTension,
  };
}

/**
 * Generates an extra-round, soft mochi-doll Chibi face contour whose lower cheeks and chin
 * subtly puff and drop in sync with the FacialMuscleRig!
 */
function buildMochiFacePath(cheekPuff: number, jawDrop: number, isGirl: boolean): string {
  const sideX = (isGirl ? 38.4 : 38.8) + cheekPuff * 0.5;
  const cheekSwirlX = (isGirl ? 48.2 : 48.8) + cheekPuff * 1.25;
  const lowerCheekX = (isGirl ? 34.4 : 34.8) + cheekPuff * 0.72;
  const chinY = 3.8 + jawDrop;
  const topY = isGirl ? -67.8 : -68.4;
  return `M ${-sideX} -32.6
          C ${-cheekSwirlX} -6.2, ${-lowerCheekX} ${chinY - 0.1}, 0 ${chinY}
          C ${lowerCheekX} ${chinY - 0.1}, ${cheekSwirlX} -6.2, ${sideX} -32.6
          C ${sideX - 0.6} -57.2, 23.2 ${topY}, 0 ${topY}
          C -23.2 ${topY}, ${-(sideX - 0.6)} -57.2, ${-sideX} -32.6 Z`;
}

/**
 * PREMIUM CUTE 3D CHIBI FACIAL SYSTEM
 * Coupled facial-muscle rig (brows, plump mochi cheeks, lower eyelids, nose & multi-vowel mouths)
 * with extra-large, deep, jewel-like sparkling 3D eyes!
 */
const SuperCuteChibiFace: React.FC<{
  uid: string;
  facing: 1 | -1;
  facingViewer: boolean;
  expression: ChibiExpression;
  isTalking: boolean;
  isBlinking: boolean;
  eyeLookX: number;
  eyeLookY: number;
  timeSec: number;
  rig: FacialMuscleRig;
  skinGradId: string;
  isGirl?: boolean;
}> = ({
  uid,
  facing,
  facingViewer,
  expression,
  isTalking,
  isBlinking,
  eyeLookX,
  eyeLookY,
  timeSec,
  rig,
  skinGradId,
  isGirl = false,
}) => {
  const cx = facingViewer ? 0 : facing * 3.0;
  // Subtle micro eye-glint drift so the characters always feel truly alive
  const microLookX = Math.sin(timeSec * 1.9 + (isGirl ? 1.1 : 0)) * 0.35;
  const lx = (facingViewer ? 0 : eyeLookX * 0.58) + microLookX;
  const ly = facingViewer ? -0.35 : eyeLookY * 0.58;
  const sparklePulse = 0.88 + Math.sin(timeSec * 7.2 + (isGirl ? 1.4 : 0)) * 0.16;

  const renderGlossyEye = (side: -1 | 1) => {
    const ex = cx + side * 14.5;
    const ey = -30.0;
    const rx = (isGirl ? 11.4 : 10.9) * rig.eyeWidthScale;
    const ry = (isGirl ? 13.1 : 12.5) * rig.eyeHeightScale;
    const irx = (isGirl ? 8.9 : 8.5) * rig.eyeWidthScale;
    const iry = (isGirl ? 10.4 : 10.0) * rig.eyeHeightScale;
    const eyeClipId = `${uid}-eyeclip-${side === -1 ? 'l' : 'r'}`;

    // Cheeky playful wink on one eye!
    if (expression === 'cheeky' && side === (facing === 1 ? 1 : -1)) {
      return (
        <g key={side} stroke="#361E11" strokeWidth="3.7" strokeLinecap="round" fill="none">
          <path d={`M ${ex - 9.0} ${ey + 2.0} Q ${ex} ${ey - 9.4} ${ex + 9.0} ${ey + 2.0}`} />
          <path d={`M ${ex + side * 7.8} ${ey - 0.4} L ${ex + side * 11.8} ${ey - 3.6}`} strokeWidth="2.4" />
          {/* Cute lifted lower cheek squint line */}
          <path d={`M ${ex - 7.5} ${ey + 6.4} Q ${ex} ${ey + 3.6} ${ex + 7.5} ${ey + 6.4}`} stroke="#D9886A" strokeWidth="1.45" opacity="0.58" />
        </g>
      );
    }

    const cheekPushY = ey + ry - rig.lowerLidLift * 0.85;

    return (
      <g key={side}>
        <defs>
          <clipPath id={eyeClipId}>
            <ellipse cx={ex} cy={ey} rx={rx} ry={ry} />
          </clipPath>
        </defs>

        {/* Soft 3D orbital shadow around upper eye */}
        <ellipse cx={ex} cy={ey - 1.2} rx={rx + 1.4} ry={ry + 0.8} fill="rgba(165, 92, 68, 0.22)" />
        {/* Pearly curved 3D sclera */}
        <ellipse cx={ex} cy={ey} rx={rx} ry={ry} fill={`url(#${uid}-sclera)`} stroke="#361C10" strokeWidth="1.45" />

        {/* Spherical multi-layered 3D jewel iris clipped cleanly inside eyeball */}
        <g clipPath={`url(#${eyeClipId})`}>
          {/* Outer deep limbal depth ring */}
          <ellipse cx={ex + lx} cy={ey + 0.6 + ly} rx={irx + 0.6} ry={iry + 0.6} fill="#140804" />
          {/* Deep rich radial 3D iris */}
          <ellipse cx={ex + lx} cy={ey + 0.6 + ly} rx={irx} ry={iry} fill={`url(#${uid}-iris)`} />
          {/* Translucent warm amber iris inner ring for gem-like depth */}
          <ellipse
            cx={ex + lx}
            cy={ey + 0.8 + ly}
            rx={irx * 0.84}
            ry={iry * 0.84}
            fill="none"
            stroke={isGirl ? '#F59E0B' : '#D97706'}
            strokeWidth="1.35"
            opacity="0.58"
          />
          {/* Luminous glowing golden-honey lower iris caustic crescent */}
          <path
            d={`M ${ex + lx - irx * 0.82} ${ey + 3.2 + ly}
                Q ${ex + lx} ${ey + iry + 2.2 + ly} ${ex + lx + irx * 0.82} ${ey + 3.2 + ly}
                Q ${ex + lx} ${ey + iry * 0.38 + ly} ${ex + lx - irx * 0.82} ${ey + 3.2 + ly} Z`}
            fill={`url(#${uid}-caustic)`}
            opacity="0.92"
          />
          {/* Delicate crystal light-caustic facets in lower iris */}
          <ellipse cx={ex - 2.2 + lx} cy={ey + 5.8 + ly} rx="2.0" ry="1.15" fill="#FEF08A" opacity="0.78" />
          <ellipse cx={ex + 2.4 + lx} cy={ey + 5.6 + ly} rx="1.6" ry="0.95" fill="#FDE68A" opacity="0.72" />

          {/* Deep velvety reactive pupil */}
          <ellipse
            cx={ex + lx}
            cy={ey + 0.25 + ly}
            rx={irx * 0.49 * rig.pupilScale}
            ry={iry * 0.51 * rig.pupilScale}
            fill="#120703"
          />

          {/* Soft curved upper-lid shadow cast onto upper eyeball for spherical depth */}
          <path
            d={`M ${ex - rx - 2} ${ey - ry - 2} L ${ex + rx + 2} ${ey - ry - 2} L ${ex + rx + 2} ${ey - ry * 0.24} Q ${ex} ${ey - ry * 0.54} ${ex - rx - 2} ${ey - ry * 0.24} Z`}
            fill="rgba(30, 14, 6, 0.26)"
          />

          {/* Wet glossy corneal reflection ribbon across top of iris */}
          <path
            d={`M ${ex - rx * 0.64 + lx * 0.3} ${ey - ry * 0.46 + ly * 0.3} Q ${ex + lx * 0.2} ${ey - ry * 0.78 + ly * 0.3} ${ex + rx * 0.54 + lx * 0.3} ${ey - ry * 0.44 + ly * 0.3}`}
            fill="none"
            stroke="rgba(255, 255, 255, 0.38)"
            strokeWidth="2.3"
            strokeLinecap="round"
          />

          {/* Large dreamy primary 3D catchlight */}
          <ellipse
            cx={ex - 3.6 + lx * 0.5}
            cy={ey - 4.4 + ly * 0.5}
            rx={4.25 * sparklePulse}
            ry={3.65 * sparklePulse}
            transform={`rotate(-22 ${ex - 3.6 + lx * 0.5} ${ey - 4.4 + ly * 0.5})`}
            fill="#FFFFFF"
          />
          {/* Secondary crystal pearl catchlights & micro glints */}
          <circle cx={ex + 3.8 + lx * 0.68} cy={ey + 4.3 + ly * 0.68} r={2.35} fill="#FFFBEB" opacity="0.96" />
          <circle cx={ex + 4.0 + lx * 0.54} cy={ey - 4.0 + ly * 0.54} r={1.45} fill="#FFFFFF" opacity="0.94" />
          <circle cx={ex - 4.0 + lx * 0.64} cy={ey + 3.3 + ly * 0.64} r={1.15} fill="#FEF3C7" opacity="0.88" />
          <circle cx={ex + 0.6 + lx * 0.65} cy={ey + 6.4 + ly * 0.65} r={0.95} fill="#FFFFFF" opacity="0.82" />

          {/* Sparkling 4-point starlight right inside the deep glossy eye! */}
          <SparkleStar
            cx={ex - 2.8 + lx * 0.55}
            cy={ey - 3.6 + ly * 0.55}
            r={(expression === 'excited' || expression === 'surprised' ? 5.8 : 3.4) * sparklePulse}
            fill={expression === 'excited' ? '#FEF08A' : '#FFFFFF'}
            opacity={expression === 'excited' || expression === 'surprised' ? 0.99 : 0.85}
          />
          {/* Extra starry-eye shimmer when super excited! */}
          {expression === 'excited' && (
            <SparkleStar
              cx={ex + 1.2 + lx * 0.65}
              cy={ey + 2.4 + ly * 0.65}
              r={4.2 * sparklePulse}
              fill="#FDE047"
              opacity={0.95}
            />
          )}
          {/* Subtle comic shock ring inside eye when surprised! */}
          {expression === 'surprised' && (
            <ellipse
              cx={ex + lx}
              cy={ey + 0.3 + ly}
              rx={irx * 0.66}
              ry={iry * 0.66}
              fill="none"
              stroke="rgba(255,255,255,0.65)"
              strokeWidth="1.2"
            />
          )}

          {/* Lower-eyelid cheek-lift muscle push when smiling/excited so the smile reaches the eyes! */}
          {rig.lowerLidLift > 0.7 && (
            <path
              d={`M ${ex - rx - 2} ${ey + ry + 3} L ${ex - rx - 2} ${cheekPushY + 1.8} Q ${ex} ${cheekPushY - 2.2} ${ex + rx + 2} ${cheekPushY + 1.8} L ${ex + rx + 2} ${ey + ry + 3} Z`}
              fill={`url(#${skinGradId})`}
            />
          )}
        </g>

        {/* Subtle glossy lower waterline shine / smiling lower eyelid rim */}
        <path
          d={`M ${ex - rx * 0.52} ${cheekPushY - 0.3} Q ${ex} ${cheekPushY + (rig.lowerLidLift > 1.2 ? -1.4 : 0.9)} ${ex + rx * 0.52} ${cheekPushY - 0.3}`}
          fill="none"
          stroke={rig.lowerLidLift > 1.4 ? '#C98562' : 'rgba(255, 250, 240, 0.76)'}
          strokeWidth={rig.lowerLidLift > 1.4 ? '1.35' : '1.4'}
          strokeLinecap="round"
        />

        {/* Lush curved upper lash arc for ultra-cute 3D Chibi appeal */}
        <path
          d={`M ${ex - rx - 1.1} ${ey - 1.2} Q ${ex} ${ey - ry - 4.4} ${ex + rx + 1.1} ${ey - 1.2}`}
          fill="none"
          stroke="#1F0F07"
          strokeWidth={isGirl ? 4.1 : 3.4}
          strokeLinecap="round"
        />
        {/* Soft upper eyelid crease */}
        <path
          d={`M ${ex - rx * 0.62} ${ey - ry - 3.6} Q ${ex} ${ey - ry - 5.9} ${ex + rx * 0.62} ${ey - ry - 3.6}`}
          fill="none"
          stroke="#B57554"
          strokeWidth="1.15"
          strokeLinecap="round"
          opacity="0.7"
        />
        {/* Cute curved corner eyelashes for Girl */}
        {isGirl && (
          <>
            <path
              d={`M ${ex + side * (rx - 0.3)} ${ey - 3.9} Q ${ex + side * (rx + 4.2)} ${ey - 6.8} ${ex + side * (rx + 5.2)} ${ey - 9.5}`}
              stroke="#1F0F07"
              strokeWidth="2.45"
              strokeLinecap="round"
              fill="none"
            />
            <path
              d={`M ${ex + side * (rx + 0.4)} ${ey - 0.8} L ${ex + side * (rx + 3.9)} ${ey - 3.0}`}
              stroke="#1F0F07"
              strokeWidth="1.85"
              strokeLinecap="round"
              fill="none"
            />
          </>
        )}
      </g>
    );
  };

  const cheekYL = -15.4 - rig.cheekLiftL;
  const cheekYR = -15.4 - rig.cheekLiftR;

  return (
    <g>
      <defs>
        <radialGradient id={`${uid}-cheek`} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#FF4F7B" stopOpacity={clamp((isGirl ? 0.72 : 0.62) + rig.blushOpacityBoost, 0.5, 0.88)} />
          <stop offset="54%" stopColor="#FF85A2" stopOpacity={clamp((isGirl ? 0.42 : 0.34) + rig.blushOpacityBoost * 0.6, 0.25, 0.62)} />
          <stop offset="100%" stopColor="#FF8FA3" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={`${uid}-sclera`} x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#DCE6F5" />
          <stop offset="28%" stopColor="#FFFFFF" />
          <stop offset="100%" stopColor="#FFFDF9" />
        </linearGradient>
        <radialGradient id={`${uid}-iris`} cx="45%" cy="30%" r="70%">
          <stop offset="0%" stopColor={isGirl ? '#884B25' : '#6F3D1E'} />
          <stop offset="52%" stopColor="#321A0C" />
          <stop offset="86%" stopColor="#1B0D06" />
          <stop offset="100%" stopColor="#100602" />
        </radialGradient>
        <linearGradient id={`${uid}-caustic`} x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor={isGirl ? '#F59E0B' : '#D97706'} stopOpacity="0.45" />
          <stop offset="100%" stopColor={isGirl ? '#FDE047' : '#FCD34D'} stopOpacity="0.95" />
        </linearGradient>
      </defs>

      {/* Dynamic Mochi Cheek Muscles: wider plush rosy cheeks synchronized with expressions! */}
      <g transform={`translate(${cx - 26.2}, ${cheekYL}) scale(${rig.blushScale})`}>
        <ellipse cx="0" cy="0" rx="15.8" ry="10.0" fill={`url(#${uid}-cheek)`} />
        <ellipse cx="2.0" cy="-3.0" rx="4.6" ry="2.0" fill="#FFFFFF" opacity="0.72" transform="rotate(-14 2.0 -3.0)" />
        <circle cx="-3.6" cy="-0.8" r="1.35" fill="#FFFFFF" opacity="0.58" />
        <path d="M -2.8 1.6 L -0.7 -1.0 M 1.8 1.9 L 3.9 -0.7" stroke="#FF3B6B" strokeWidth="1.25" strokeLinecap="round" opacity="0.44" />
      </g>
      <g transform={`translate(${cx + 26.2}, ${cheekYR}) scale(${rig.blushScale})`}>
        <ellipse cx="0" cy="0" rx="15.8" ry="10.0" fill={`url(#${uid}-cheek)`} />
        <ellipse cx="-2.0" cy="-3.0" rx="4.6" ry="2.0" fill="#FFFFFF" opacity="0.72" transform="rotate(14 -2.0 -3.0)" />
        <circle cx="3.6" cy="-0.8" r="1.35" fill="#FFFFFF" opacity="0.58" />
        <path d="M -3.9 -0.7 L -1.8 1.9 M 0.7 -1.0 L 2.8 1.6" stroke="#FF3B6B" strokeWidth="1.25" strokeLinecap="round" opacity="0.44" />
      </g>

      {/* Sparkling Huge Deep 3D Chibi Eyes */}
      {expression === 'sneezing' ? (
        <g stroke="#361E11" strokeWidth="3.6" strokeLinecap="round" strokeLinejoin="round" fill="none">
          <path d={`M ${cx - 22.8} -35.8 L ${cx - 10.2} -30.0 L ${cx - 22.8} -24.4`} />
          <path d={`M ${cx + 22.8} -35.8 L ${cx + 10.2} -30.0 L ${cx + 22.8} -24.4`} />
        </g>
      ) : expression === 'laughing' ? (
        /* Joyful wide curved laughing eyes ("cười tít mắt") with tiny crystal joy-tear glints */
        <g stroke="#361E11" strokeWidth="3.8" strokeLinecap="round" fill="none">
          <path d={`M ${cx - 23.6} ${-27.0 - rig.laughPulse * 0.9} Q ${cx - 14.5} ${-43.2 - rig.laughPulse * 1.4} ${cx - 5.6} ${-27.0 - rig.laughPulse * 0.9}`} />
          <path d={`M ${cx + 5.6} ${-27.0 - rig.laughPulse * 0.9} Q ${cx + 14.5} ${-43.2 - rig.laughPulse * 1.4} ${cx + 23.6} ${-27.0 - rig.laughPulse * 0.9}`} />
          <path d={`M ${cx - 20.2} ${-22.2 - rig.laughPulse * 0.8} Q ${cx - 14.5} ${-25.6 - rig.laughPulse * 0.8} ${cx - 8.6} ${-22.2 - rig.laughPulse * 0.8}`} stroke="#D9886A" strokeWidth="1.65" opacity="0.62" />
          <path d={`M ${cx + 8.6} ${-22.2 - rig.laughPulse * 0.8} Q ${cx + 14.5} ${-25.6 - rig.laughPulse * 0.8} ${cx + 20.2} ${-22.2 - rig.laughPulse * 0.8}`} stroke="#D9886A" strokeWidth="1.65" opacity="0.62" />
          {/* Adorable sparkling tears of joy at outer eye corners */}
          <ellipse cx={cx - 24.4} cy={-24.2} rx="2.6" ry="1.8" transform={`rotate(-25 ${cx - 24.4} -24.2)`} fill="#7DD3FC" stroke="none" opacity="0.88" />
          <ellipse cx={cx + 24.4} cy={-24.2} rx="2.6" ry="1.8" transform={`rotate(25 ${cx + 24.4} -24.2)`} fill="#7DD3FC" stroke="none" opacity="0.88" />
        </g>
      ) : isBlinking ? (
        <g stroke="#361E11" strokeWidth="3.4" strokeLinecap="round" fill="none">
          <path d={`M ${cx - 22.4} -30.0 Q ${cx - 14.5} -23.0 ${cx - 6.6} -30.0`} />
          <path d={`M ${cx + 6.6} -30.0 Q ${cx + 14.5} -23.0 ${cx + 22.4} -30.0`} />
        </g>
      ) : (
        <g>
          {renderGlossyEye(-1)}
          {renderGlossyEye(1)}
        </g>
      )}

      {/* Parametric 3-point Flexible Eyebrow Muscles */}
      <path
        d={`M ${cx - 21.4} ${rig.browL.outerY} Q ${cx - 14.5} ${rig.browL.midY} ${cx - 7.6} ${rig.browL.innerY}`}
        stroke="#331D10"
        strokeWidth={isGirl ? 2.35 : 2.8}
        strokeLinecap="round"
        fill="none"
      />
      <path
        d={`M ${cx + 7.6} ${rig.browR.innerY} Q ${cx + 14.5} ${rig.browR.midY} ${cx + 21.4} ${rig.browR.outerY}`}
        stroke="#331D10"
        strokeWidth={isGirl ? 2.35 : 2.8}
        strokeLinecap="round"
        fill="none"
      />

      {/* Tiny 3D button nose lifted gently by cheek/smile muscles */}
      <g transform={`translate(0, ${-rig.noseLift})`}>
        <ellipse cx={cx + (facingViewer ? 0 : facing * 1.1)} cy="-19.8" rx="2.25" ry="1.65" fill="#DF956F" opacity="0.84" />
        <circle cx={cx + (facingViewer ? -0.5 : facing * 0.8)} cy="-20.4" r="0.88" fill="#FFF3E6" opacity="0.9" />
      </g>

      {/* Flexible Animated Mouth Muscles with multi-vowel lip shapes, dimples & bouncy tongue */}
      <g transform={`translate(0, ${1.9 + rig.jawDrop * 0.35})`}>
        {isTalking ? (
          <g>
            {/* Dynamic vowel-shaped mouth cavity */}
            <path
              d={`M ${cx - (6.4 + rig.talkOpen * 3.0) * rig.talkWidth} ${-15.4 - rig.talkOpen * 0.8}
                  Q ${cx} ${-15.2 - rig.talkOpen * 1.6} ${cx + (6.4 + rig.talkOpen * 3.0) * rig.talkWidth} ${-15.4 - rig.talkOpen * 0.8}
                  Q ${cx} ${-11.2 + rig.talkOpen * 7.4} ${cx - (6.4 + rig.talkOpen * 3.0) * rig.talkWidth} ${-15.4 - rig.talkOpen * 0.8} Z`}
              fill="#A82A2A"
              stroke="#5D1616"
              strokeWidth="1.35"
              strokeLinejoin="round"
            />
            {rig.talkOpen > 0.3 && (
              <ellipse
                cx={cx}
                cy={-11.8 + rig.talkOpen * 2.2}
                rx={(3.4 + rig.talkOpen * 1.4) * rig.talkWidth}
                ry={1.5 + rig.talkOpen * 1.25}
                fill="#FF8296"
              />
            )}
            <path
              d={`M ${cx - (4.0 + rig.talkOpen * 1.2) * rig.talkWidth} ${-15.0 - rig.talkOpen * 0.7} Q ${cx} ${-14.1 - rig.talkOpen * 0.7} ${cx + (4.0 + rig.talkOpen * 1.2) * rig.talkWidth} ${-15.0 - rig.talkOpen * 0.7}`}
              stroke="#FFFFFF"
              strokeWidth="2.0"
              strokeLinecap="round"
              fill="none"
            />
            {/* Soft smiling cheek-corner dimples */}
            <circle cx={cx - (7.2 + rig.talkOpen * 3.0) * rig.talkWidth} cy={-15.6} r="0.85" fill="#C97B5A" opacity="0.55" />
            <circle cx={cx + (7.2 + rig.talkOpen * 3.0) * rig.talkWidth} cy={-15.6} r="0.85" fill="#C97B5A" opacity="0.55" />
          </g>
        ) : expression === 'surprised' || expression === 'sneezing' ? (
          <g>
            <ellipse
              cx={cx}
              cy="-13.6"
              rx={5.3 + Math.sin(timeSec * 14) * 0.35}
              ry={6.4 + Math.cos(timeSec * 14) * 0.45}
              fill="#A82A2A"
              stroke="#5D1616"
              strokeWidth="1.4"
            />
            <ellipse cx={cx} cy="-10.6" rx="3.3" ry="2.2" fill="#FF8296" />
          </g>
        ) : expression === 'confused' ? (
          <path
            d={`M ${cx - 6.4} -14.0 Q ${cx - 2} ${-17.6 + Math.sin(timeSec * 5) * 0.8} ${cx + 2} -14.0 Q ${cx + 5.2} -11.6 ${cx + 7.5} -15.2`}
            stroke="#7A3420"
            strokeWidth="2.45"
            strokeLinecap="round"
            fill="none"
          />
        ) : expression === 'laughing' || expression === 'excited' ? (
          <g>
            <path
              d={`M ${cx - 11.2 - rig.laughPulse * 0.8} -18.0
                  Q ${cx} ${-3.6 + rig.laughPulse * 1.4} ${cx + 11.2 + rig.laughPulse * 0.8} -18.0
                  Q ${cx} -15.0 ${cx - 11.2 - rig.laughPulse * 0.8} -18.0 Z`}
              fill="#B52B2B"
              stroke="#5D1616"
              strokeWidth="1.35"
              strokeLinejoin="round"
            />
            {/* Cute bouncing rosy tongue */}
            <path
              d={`M ${cx - 5.6} ${-11.2 + rig.laughPulse * 0.7} Q ${cx} ${-14.6 + rig.laughPulse * 0.5} ${cx + 5.6} ${-11.2 + rig.laughPulse * 0.7} Q ${cx} ${-7.0 + rig.laughPulse * 0.9} ${cx - 5.6} ${-11.2 + rig.laughPulse * 0.7} Z`}
              fill="#FF8396"
            />
            {/* Bright upper teeth highlight */}
            <path d={`M ${cx - 7.8} -16.5 Q ${cx} -15.1 ${cx + 7.8} -16.5`} stroke="#FFFFFF" strokeWidth="2.5" strokeLinecap="round" fill="none" />
            {/* Cute laugh dimples at mouth corners */}
            <path d={`M ${cx - 12.6} -17.2 Q ${cx - 13.4} -18.5 ${cx - 12.2} -19.6`} stroke="#C97B5A" strokeWidth="1.2" strokeLinecap="round" fill="none" opacity="0.6" />
            <path d={`M ${cx + 12.6} -17.2 Q ${cx + 13.4} -18.5 ${cx + 12.2} -19.6`} stroke="#C97B5A" strokeWidth="1.2" strokeLinecap="round" fill="none" opacity="0.6" />
          </g>
        ) : expression === 'focused' ? (
          /* Cute pursed determined mouth with gentle concentration breathing */
          <g transform={`translate(${facing * 0.8}, 0)`}>
            <path
              d={`M ${cx - 5.4} -14.2 Q ${cx} ${-12.4 + Math.sin(timeSec * 4.2) * 0.45} ${cx + 5.4} -14.2`}
              stroke="#7A3420"
              strokeWidth="2.45"
              strokeLinecap="round"
              fill="none"
            />
            <circle cx={cx - 5.9} cy="-14.4" r="0.95" fill="#C97B5A" opacity="0.72" />
            <circle cx={cx + 5.9} cy="-14.4" r="0.95" fill="#C97B5A" opacity="0.72" />
          </g>
        ) : expression === 'cheeky' ? (
          <g>
            <path
              d={`M ${cx - 8.6} -15.2 Q ${cx + 1} -8.8 ${cx + 9.8} -17.6`}
              stroke="#7A3420"
              strokeWidth="2.55"
              strokeLinecap="round"
              fill="none"
            />
            {/* Cute bouncing playful tongue peek! */}
            <path
              d={`M ${cx + 1.5} -12.6 C ${cx + 2.5} ${-6.8 + Math.sin(timeSec * 8) * 0.7}, ${cx + 8.8} ${-7.6 + Math.sin(timeSec * 8) * 0.7}, ${cx + 7.0} -14.0 Z`}
              fill="#FF7B93"
              stroke="#9D2842"
              strokeWidth="1.2"
            />
          </g>
        ) : (
          <g>
            {/* Warm adorable dimpled smile with subtle breathing curve */}
            <path
              d={`M ${cx - 9.2} ${-16.4 - rig.smileTension * 0.4} Q ${cx} ${-8.4 - Math.sin(timeSec * 2.8) * 0.55} ${cx + 9.2} ${-16.4 - rig.smileTension * 0.4}`}
              stroke="#7A3420"
              strokeWidth="2.55"
              strokeLinecap="round"
              fill="none"
            />
            <circle cx={cx - 10.0} cy="-16.8" r="0.9" fill="#C97B5A" opacity="0.5" />
            <circle cx={cx + 10.0} cy="-16.8" r="0.9" fill="#C97B5A" opacity="0.5" />
            <path
              d={`M ${cx - 3.6} -10.5 Q ${cx} -9.2 ${cx + 3.6} -10.5`}
              stroke="#FFFFFF"
              strokeWidth="1.35"
              strokeLinecap="round"
              opacity="0.55"
              fill="none"
            />
          </g>
        )}
      </g>
    </g>
  );
};

const ChibiSpeechBubble: React.FC<{
  text: string;
  anchorX: number;
  anchorY: number;
  borderColor: string;
  textColor: string;
}> = ({ text, anchorX, anchorY, borderColor, textColor }) => {
  const estWidth = clamp(text.length * 9.8 + 46, 214, 444);
  const halfW = estWidth / 2;
  const bx = clamp(anchorX, halfW + 24, SCENE_WIDTH - halfW - 24);
  const by = Math.max(88, anchorY);
  const tailOffset = clamp(anchorX - bx, -halfW + 34, halfW - 34);

  return (
    <g transform={`translate(${bx}, ${by})`}>
      <rect x={-halfW + 2} y="-28" width={estWidth} height="54" rx="22" fill="rgba(26, 48, 16, 0.14)" />
      <rect
        x={-halfW}
        y="-32"
        width={estWidth}
        height="54"
        rx="22"
        fill="#FFFDF8"
        stroke={borderColor}
        strokeWidth="3"
      />
      <path
        d={`M ${tailOffset - 12} 22 L ${tailOffset} 38 L ${tailOffset + 12} 22 Z`}
        fill="#FFFDF8"
        stroke={borderColor}
        strokeWidth="3"
        strokeLinejoin="round"
      />
      <rect x={-halfW + 4} y="-28" width={estWidth - 8} height="46" rx="18" fill="#FFFDF8" />
      <text
        x="0"
        y="-4"
        textAnchor="middle"
        dominantBaseline="middle"
        fill={textColor}
        fontSize="17"
        fontWeight="700"
        style={{ fontFamily: 'var(--font-display)' }}
      >
        {text}
      </text>
    </g>
  );
};

interface BoyChibiSvgProps {
  state: BoyChibiState;
  timeSec: number;
  targetMango: MangoItem | null;
  customAvatarUrl: string | null;
}

/**
 * NHÂN VẬT 1 – HỌC SINH NAM CA DONG PREMIUM CUTE 3D CHIBI (12–14 tuổi)
 */
export const BoyChibiSvg: React.FC<BoyChibiSvgProps> = ({
  state,
  timeSec,
  targetMango,
  customAvatarUrl,
}) => {
  const [spriteError, setSpriteError] = React.useState(false);
  const boyBackSmoothRef = React.useRef<SmoothedVecState | null>(null);
  const boyFrontSmoothRef = React.useRef<SmoothedVecState | null>(null);

  const {
    animState,
    x,
    yOffset,
    facing,
    facingViewer,
    walkCycle,
    locomotion,
    isTalking,
    isClapping,
    bothHandsUp,
    pointingForward,
    pointingAtSaltJar,
    handOnForeheadShade,
    kneeSquash,
    bendingDown,
    nodAmount,
    expression,
    headLookTarget,
    headTiltExtra,
    wearingBackpack,
    holdingSaltJar,
    showingSaltJar,
    wavingHand,
    holdingPole,
    poleTip,
    poleTwistDeg,
    mangoInPouch,
    pouchSquash,
    speechText,
  } = state;

  const isRunning = locomotion === 'run';
  const isSkipping = locomotion === 'skip';
  const isWalking = locomotion === 'walk';
  const isMoving = isRunning || isSkipping || isWalking;

  const blinkPhase = (timeSec + 0.65) % 3.85;
  const isBlinking = blinkPhase > 3.71;

  // Smooth organic breathing, lively idle weight-shift & extra-bouncy Chibi squash-and-stretch
  const idleBreath = !isMoving && yOffset === 0 ? Math.sin(timeSec * 3.1) : 0;
  const idleSway = !isMoving && yOffset === 0 ? Math.sin(timeSec * 1.8) : 0;
  const idleBob = idleBreath * 3.1;
  const strideBob = isRunning
    ? Math.abs(Math.sin(walkCycle)) * 18.5
    : isSkipping
      ? Math.abs(Math.sin(walkCycle)) * 23.0
      : isWalking
        ? Math.abs(Math.sin(walkCycle)) * 8.2
        : 0;

  // Agile Chibi squash & stretch for bouncy energetic motion + crisp knee anticipation
  const jumpStretch = yOffset > 2 ? clamp(yOffset / 390, 0, 0.11) : 0;
  const brakeSquash = kneeSquash * 0.085;
  const moveElastic = isMoving ? Math.cos(walkCycle * 2) * (isRunning ? 0.058 : 0.028) : idleBreath * 0.018;
  const bodyScaleX = 1 - jumpStretch + brakeSquash + moveElastic;
  const bodyScaleY = 1 + jumpStretch - brakeSquash - moveElastic;

  const bendShiftY = bendingDown * 23 + kneeSquash * 14;
  const hipX = x + idleSway * 2.8;
  const hipY = GROUND_Y - 62 - strideBob - yOffset + idleBob + bendShiftY * 0.55;

  let torsoLean = idleSway * 3.2;
  if (bendingDown > 0.05) torsoLean = facing * bendingDown * 30;
  else if (isRunning) torsoLean = facing * (17 + Math.sin(walkCycle * 2) * 2.8);
  else if (isSkipping) torsoLean = facing * (11 + Math.sin(walkCycle) * 3.8);
  else if (isWalking) torsoLean = facing * (6.4 + Math.sin(walkCycle * 2) * 1.8);
  else if (holdingPole && poleTip) torsoLean = -facing * 7.5;
  else if (expression === 'sneezing') torsoLean = facing * 16;
  else if (showingSaltJar) torsoLean = facing * 6.8 + Math.sin(timeSec * 4.8) * 2.0;
  else if (bothHandsUp) torsoLean = Math.sin(timeSec * 6.4) * 6.0;

  const torsoRad = (torsoLean * Math.PI) / 180;
  const torsoLen = 47;
  const neckPos: Vec2 = {
    x: hipX + Math.sin(torsoRad) * torsoLen,
    y: hipY - Math.cos(torsoRad) * torsoLen,
  };
  const shoulderRoll = isMoving ? Math.sin(walkCycle) * 3.5 : idleSway * 1.6;
  const backShoulder: Vec2 = { x: neckPos.x - (facingViewer ? 16 : facing * 14), y: neckPos.y + 11 - shoulderRoll * 0.4 };
  const frontShoulder: Vec2 = { x: neckPos.x + (facingViewer ? 16 : facing * 13), y: neckPos.y + 12 + shoulderRoll * 0.4 };

  // === ARTICULATED 2-BONE IK LEGS WITH AGILE ANKLE PITCH ===
  const strideLen = isRunning ? 39 : isSkipping ? 31 : 25;
  const footLift = isRunning ? 28 : isSkipping ? 24 : 13.5;
  let backFootTarget: Vec2;
  let frontFootTarget: Vec2;
  let backFootPitch = 0;
  let frontFootPitch = 0;

  if (isMoving) {
    const s1 = Math.sin(walkCycle);
    const c1 = Math.cos(walkCycle);
    const s2 = Math.sin(walkCycle + Math.PI);
    const c2 = Math.cos(walkCycle + Math.PI);
    const lift1 = Math.max(0, c1) * footLift;
    const lift2 = Math.max(0, c2) * footLift;
    backFootTarget = { x: x + s1 * strideLen, y: GROUND_Y - yOffset - lift1 };
    frontFootTarget = { x: x + s2 * strideLen, y: GROUND_Y - yOffset - lift2 };
    // Dynamic heel-strike & agile toe push-off rotation!
    backFootPitch = c1 > 0 ? clamp(-s1 * 24 + 8, -24, 28) : clamp(s1 * 10, -8, 12);
    frontFootPitch = c2 > 0 ? clamp(-s2 * 24 + 8, -24, 28) : clamp(s2 * 10, -8, 12);
  } else if (yOffset > 2) {
    const kick = Math.sin(timeSec * 14) * 5;
    backFootTarget = { x: x - 19 - kick * 0.5, y: GROUND_Y - yOffset - 13 };
    frontFootTarget = { x: x + 19 + kick * 0.5, y: GROUND_Y - yOffset - 13 };
    backFootPitch = 22;
    frontFootPitch = 22;
  } else if (holdingPole && poleTip) {
    backFootTarget = { x: x - facing * 22, y: GROUND_Y };
    frontFootTarget = { x: x + facing * 22, y: GROUND_Y };
  } else if (kneeSquash > 0.05 || bendingDown > 0.05) {
    // Wider planted stance when braking knees or bending down!
    backFootTarget = { x: x - facing * 18, y: GROUND_Y };
    frontFootTarget = { x: x + facing * 19, y: GROUND_Y };
  } else {
    // Playful subtle idle toe-tap on front foot
    const tap = Math.max(0, Math.sin(timeSec * 3.1 - 0.6) - 0.72) * 3.5;
    backFootTarget = { x: x - 12, y: GROUND_Y };
    frontFootTarget = { x: x + 13, y: GROUND_Y - tap * 2.2 };
    frontFootPitch = -tap * 14;
  }

  const backHip: Vec2 = { x: hipX - 9, y: hipY + 3 };
  const frontHip: Vec2 = { x: hipX + 9, y: hipY + 3 };
  const backLeg = solveTwoBoneIK(backHip, backFootTarget, 34, 33, facingViewer ? -1 : facing);
  const frontLeg = solveTwoBoneIK(frontHip, frontFootTarget, 34, 33, facingViewer ? 1 : facing);

  // === HEAD TILT, NODDING & SMOOTH EYE TRACKING ===
  let headTiltDeg =
    headTiltExtra +
    Math.sin(timeSec * 14.5) * nodAmount * 13 +
    (animState === 'SURPRISE' || expression === 'surprised' ? -facing * 8.5 : 0);
  let eyeLookX = facing * 2.4;
  let eyeLookY = 0;

  if (expression === 'confused') {
    headTiltDeg += Math.sin(timeSec * 6.5) * 14;
    eyeLookX = Math.sin(timeSec * 6.5) * 5;
  } else if (expression === 'sneezing') {
    headTiltDeg += facing * 16;
  } else if (facingViewer) {
    headTiltDeg += Math.sin(timeSec * 3.4) * 4.2;
    eyeLookX = 0;
    eyeLookY = -0.5;
  } else if (headLookTarget) {
    const dx = headLookTarget.x - neckPos.x;
    const dy = headLookTarget.y - (neckPos.y - 28);
    const angleUp = Math.atan2(-dy, Math.abs(dx) + 45);
    headTiltDeg += -facing * clamp((angleUp * 180) / Math.PI, -8, 36) * 0.56;
    const len = Math.hypot(dx, dy) || 1;
    eyeLookX = clamp((dx / len) * 5.2, -5.2, 5.2);
    eyeLookY = clamp((dy / len) * 5.2, -5.2, 4);
  } else if (!isMoving) {
    headTiltDeg += Math.sin(timeSec * 1.45) * 4.5;
    eyeLookX = Math.sin(timeSec * 1.15) * 3.2;
    eyeLookY = -1.2;
  }

  // Secondary follow-through physics: scarf, backpack, ahoge hair tuft
  const scarfTrail = isRunning
    ? -facing * (24 + Math.sin(walkCycle * 2 - 0.5) * 8)
    : isMoving
      ? -facing * (10 + Math.sin(walkCycle * 2 - 0.4) * 5)
      : Math.sin(timeSec * 3.0 - 0.4) * 4.5;
  const backpackBounceY = isRunning
    ? Math.cos(walkCycle * 2 - 0.35) * 6.5
    : isMoving
      ? Math.cos(walkCycle * 2 - 0.35) * 3.5
      : Math.sin(timeSec * 2.5 - 0.4) * 1.2;
  const tuftSway = isMoving
    ? -facing * 7 + Math.sin(walkCycle * 2 - 0.6) * 6
    : Math.sin(timeSec * 3.2) * 3.5;

  // === BAMBOO POLE & 2-BONE IK ARMS ===
  const restTip: Vec2 = { x: x + facing * 90, y: hipY - 180 + Math.sin(timeSec * 2.4) * 3 };
  const restButt: Vec2 = { x: x - facing * 24, y: hipY + 34 };
  let activeTip: Vec2 = restTip;
  let activeButt: Vec2 = restButt;

  if (holdingPole && poleTip) {
    activeTip = poleTip;
    const adx = activeTip.x - (hipX + facing * 16);
    const ady = activeTip.y - (hipY - 30);
    const adist = Math.hypot(adx, ady) || 1;
    activeButt = {
      x: hipX + facing * 6 - (adx / adist) * 52,
      y: hipY - 12 - (ady / adist) * 52,
    };
  }

  const poleDx = activeTip.x - activeButt.x;
  const poleDy = activeTip.y - activeButt.y;
  const poleLen = Math.hypot(poleDx, poleDy) || 1;
  const poleUx = poleDx / poleLen;
  const poleUy = poleDy / poleLen;
  const poleAngleDeg = (Math.atan2(poleDy, poleDx) * 180) / Math.PI;

  let backHandTarget: Vec2;
  let frontHandTarget: Vec2;

  if (holdingPole) {
    const g1 = clamp(50, 26, poleLen * 0.42);
    const g2 = clamp(96, 56, poleLen * 0.66);
    backHandTarget = { x: activeButt.x + poleUx * g1, y: activeButt.y + poleUy * g1 };
    frontHandTarget = { x: activeButt.x + poleUx * g2, y: activeButt.y + poleUy * g2 };
  } else if (bendingDown > 0.08) {
    // Scene 5: Naturally reaches down with both hands to set backpack / lift bamboo pole
    frontHandTarget = { x: x + facing * 30, y: GROUND_Y - 26 };
    backHandTarget = { x: x + facing * 14, y: GROUND_Y - 30 };
  } else if (handOnForeheadShade) {
    // Scene 4: One hand lifted to forehead shading eyes from the sun while scanning the mango canopy!
    frontHandTarget = { x: neckPos.x + facing * 20, y: neckPos.y - 46 };
    backHandTarget = { x: x - facing * 20, y: hipY + 8 };
  } else if (bothHandsUp) {
    const bounce = Math.sin(timeSec * 9.5) * 6;
    backHandTarget = { x: x - 34, y: neckPos.y - 38 + bounce };
    frontHandTarget = { x: x + 34, y: neckPos.y - 38 - bounce };
  } else if (facingViewer && wavingHand) {
    frontHandTarget = { x: x + 36 + Math.sin(timeSec * 12) * 12, y: neckPos.y - 36 };
    backHandTarget = { x: x - 26, y: hipY + 4 };
  } else if (isClapping) {
    const clapGap = 4 + Math.abs(Math.sin(timeSec * 13)) * 18;
    backHandTarget = { x: hipX + facing * (20 - clapGap * 0.45), y: neckPos.y + 18 };
    frontHandTarget = { x: hipX + facing * (20 + clapGap * 0.45), y: neckPos.y + 18 };
  } else if (showingSaltJar) {
    // Scene 1: Right hand lifts Muối Tây Ninh jar up to face level, left hand points right at the jar!
    const jarBob = Math.sin(timeSec * 6.5) * 3.5;
    frontHandTarget = { x: x + facing * 44, y: neckPos.y - 16 + jarBob };
    backHandTarget = pointingAtSaltJar
      ? { x: x + facing * 24, y: neckPos.y - 12 + jarBob }
      : wavingHand
        ? { x: x - facing * 34 + Math.sin(timeSec * 10) * 9, y: neckPos.y - 28 }
        : { x: x - facing * 22, y: hipY + 6 };
  } else if (pointingForward) {
    frontHandTarget = { x: x + facing * 48, y: neckPos.y - 12 + Math.sin(timeSec * 6) * 3 };
    backHandTarget = { x: hipX - facing * 14, y: hipY + 4 };
  } else if (wavingHand) {
    frontHandTarget = { x: x + facing * 36 + Math.sin(timeSec * 11.5) * 12, y: neckPos.y - 34 };
    backHandTarget = holdingSaltJar
      ? { x: x - facing * 20, y: hipY + 2 }
      : { x: x - facing * 24, y: hipY + 6 };
  } else if (yOffset > 2) {
    backHandTarget = { x: x - 32, y: neckPos.y - 36 };
    frontHandTarget = { x: x + 34, y: neckPos.y - 38 };
  } else if (isRunning) {
    const swing = -Math.sin(walkCycle) * 34;
    const arcLiftB = Math.max(0, -Math.sin(walkCycle)) * 18;
    const arcLiftF = Math.max(0, Math.sin(walkCycle)) * 18;
    backHandTarget = { x: hipX - swing, y: hipY - 6 - arcLiftB };
    frontHandTarget = holdingSaltJar
      ? { x: x + facing * 30, y: neckPos.y + 4 + Math.sin(walkCycle * 2) * 6 }
      : { x: hipX + swing, y: hipY - 6 - arcLiftF };
  } else if (isMoving) {
    const swing = -Math.sin(walkCycle) * 26;
    backHandTarget = { x: hipX - swing, y: hipY + 5 - Math.abs(Math.sin(walkCycle)) * 7 };
    frontHandTarget = holdingSaltJar
      ? { x: x + facing * 29, y: neckPos.y + 8 + Math.sin(walkCycle) * 5 }
      : { x: hipX + swing, y: hipY + 5 - Math.abs(Math.sin(walkCycle)) * 7 };
  } else {
    // Lively agile breathing arm sway so hands never look stiff
    const swayF = Math.sin(timeSec * 2.4) * 4.5;
    const swayB = Math.cos(timeSec * 2.2) * 4.2;
    frontHandTarget = holdingSaltJar
      ? { x: x + facing * 30 + swayF * 0.35, y: neckPos.y + 9 + Math.sin(timeSec * 3.4) * 3.2 }
      : { x: x + facing * 22 + swayF, y: hipY + 7 + Math.sin(timeSec * 2.9) * 3 };
    backHandTarget = { x: x - facing * 21 - swayB, y: hipY + 7 + Math.cos(timeSec * 2.7) * 2.8 };
  }

  const backArm = solveTwoBoneIK(
    backShoulder,
    backHandTarget,
    29,
    28,
    getNaturalElbowSign(backShoulder, backHandTarget, facing)
  );
  const frontArm = solveTwoBoneIK(
    frontShoulder,
    frontHandTarget,
    29,
    28,
    getNaturalElbowSign(frontShoulder, frontHandTarget, facing)
  );
  // Subtle wrist follow-through lag for fluid 3D cartoon overlap!
  const wristLagB = isMoving ? Math.cos(walkCycle - 0.5) * 14 : Math.sin(timeSec * 3.1 - 0.4) * 6;
  const wristLagF = wavingHand
    ? Math.cos(timeSec * 11.5 - 0.45) * 20
    : isMoving
      ? -Math.cos(walkCycle - 0.5) * 14
      : Math.cos(timeSec * 2.9 - 0.4) * 6;
  const backForearmDeg = backArm.lowerDeg + (holdingPole ? 0 : wristLagB);
  const frontForearmDeg = frontArm.lowerDeg + (holdingPole || showingSaltJar ? 0 : wristLagF);
  const backHandPose: 'relaxed' | 'open' | 'point' | 'grip' = holdingPole
    ? 'grip'
    : pointingAtSaltJar
      ? 'point'
      : bothHandsUp || isClapping
        ? 'open'
        : 'relaxed';
  const frontHandPose: 'relaxed' | 'open' | 'point' | 'grip' = holdingPole || (holdingSaltJar && !isClapping && !bothHandsUp && !pointingForward)
    ? 'grip'
    : pointingForward
      ? 'point'
      : wavingHand || bothHandsUp || isClapping || handOnForeheadShade
        ? 'open'
        : 'relaxed';
  const bambooSegments = Math.max(3, Math.floor(poleLen / 65));

  // === MULTI-PART ARTICULATED LIVE2D / SPINE2D 3D PIXAR CHIBI PUPPET RIG (100% faithful to reference artwork!) ===
  if (!spriteError && !customAvatarUrl) {
    const useLaughHead =
      expression === 'laughing' ||
      expression === 'excited' ||
      bothHandsUp ||
      isClapping ||
      yOffset > 8 ||
      (facingViewer && wavingHand);

    const rigFacing: 1 | -1 = facingViewer ? 1 : facing;
    const boyHeadHref = useLaughHead ? '/assets/rig/boy_head_laugh.png' : '/assets/rig/boy_head_open.png';

    // Planted stance with natural knee flex when aiming/raising pole (ZERO foot sliding on grass!)
    const aimingKneeFlex = holdingPole && poleTip ? 0.24 : holdingPole ? 0.12 : 0;
    const effectiveKnee = Math.max(kneeSquash, aimingKneeFlex);
    const rigHipX = x + idleSway * 2.2;
    const baseHipAboveGround = 77;
    const kneeDrop = effectiveKnee * 11 + bendingDown * 18;
    const rigHipY = GROUND_Y - baseHipAboveGround - strideBob - yOffset + idleBob + kneeDrop;

    // Independent torso lean: leans naturally slightly forward when lifting bamboo pole!
    let rigTorsoLean = idleSway * 2.6;
    if (bendingDown > 0.05) rigTorsoLean = rigFacing * bendingDown * 26;
    else if (isRunning) rigTorsoLean = rigFacing * (13.5 + Math.sin(walkCycle * 2) * 2.5);
    else if (isSkipping) rigTorsoLean = rigFacing * (9.0 + Math.sin(walkCycle) * 3.6);
    else if (isWalking) rigTorsoLean = rigFacing * (5.2 + Math.sin(walkCycle * 2) * 1.6);
    else if (holdingPole && poleTip) rigTorsoLean = rigFacing * 6.5 + Math.sin(timeSec * 2.2) * 1.1;
    else if (expression === 'sneezing') rigTorsoLean = rigFacing * 15;
    else if (showingSaltJar) rigTorsoLean = rigFacing * 5.8 + Math.sin(timeSec * 4.8) * 1.8;
    else if (bothHandsUp || isClapping || (facingViewer && wavingHand)) rigTorsoLean = Math.sin(timeSec * 6.4) * 4.5;

    const rigTorsoRad = (rigTorsoLean * Math.PI) / 180;
    const cosT = Math.cos(rigTorsoRad);
    const sinT = Math.sin(rigTorsoRad);
    const torsoToWorld = (lx: number, ly: number): Vec2 => ({
      x: rigHipX + lx * rigFacing * cosT - ly * sinT,
      y: rigHipY + lx * rigFacing * sinT + ly * cosT,
    });

    // Subtle shoulder motion following arm effort when raising/steering bamboo pole
    const poleEffortLift = holdingPole && poleTip ? clamp((GROUND_Y - 260 - poleTip.y) / 180, -1, 1) * 4.5 : 0;
    const rigBackShoulder = torsoToWorld(23, -58 - poleEffortLift * 0.7 + shoulderRoll * 0.45);
    const rigFrontShoulder = torsoToWorld(-21, -56 - poleEffortLift * 0.4 - shoulderRoll * 0.45);
    const rigNeckPos = torsoToWorld(0, -72);

    // Independent head tilt: looks UP smoothly at the mango, playful idle tilts left/right, joyful nod!
    const idleHeadCuriosity = !isMoving && !headLookTarget ? Math.sin(timeSec * 1.35) * 6.2 : 0;
    let rigHeadTiltDeg =
      headTiltExtra +
      Math.sin(timeSec * 14.5) * nodAmount * 12 +
      idleHeadCuriosity +
      (animState === 'SURPRISE' || expression === 'surprised' ? -rigFacing * 7.0 : 0);

    if (expression === 'confused') {
      rigHeadTiltDeg += Math.sin(timeSec * 6.5) * 12;
    } else if (expression === 'sneezing') {
      rigHeadTiltDeg += rigFacing * 14;
    } else if (facingViewer) {
      rigHeadTiltDeg += Math.sin(timeSec * 3.4) * 4.0;
    } else if (headLookTarget) {
      const hdx = headLookTarget.x - rigNeckPos.x;
      const hdy = headLookTarget.y - (rigNeckPos.y - 30);
      const angleUp = Math.atan2(-hdy, Math.abs(hdx) + 45);
      rigHeadTiltDeg += -rigFacing * clamp((angleUp * 180) / Math.PI, -10, 32) * 0.58;
    }

    // Bamboo harvesting pole aligned cleanly in front of Boy's shoulders & hands
    const polePivot = torsoToWorld(26, -34);
    const spTip: Vec2 =
      holdingPole && poleTip
        ? poleTip
        : { x: rigHipX + rigFacing * 106, y: rigHipY - 178 + Math.sin(timeSec * 2.4) * 3 };
    const spDx = spTip.x - polePivot.x;
    const spDy = spTip.y - polePivot.y;
    const spDist = Math.hypot(spDx, spDy) || 1;
    const spUx = spDx / spDist;
    const spUy = spDy / spDist;
    const spButt: Vec2 = {
      x: polePivot.x - spUx * 56,
      y: polePivot.y - spUy * 56,
    };
    const spFullLen = Math.hypot(spTip.x - spButt.x, spTip.y - spButt.y) || 1;
    const spAngleDeg = (Math.atan2(spTip.y - spButt.y, spTip.x - spButt.x) * 180) / Math.PI;
    const spSegments = Math.max(3, Math.floor(spFullLen / 64));

    // Independent 2-bone IK arms: lower hand holds pole shaft firmly, upper hand guides pole tip!
    let rigBackHand: Vec2;
    let rigFrontHand: Vec2;

    if (holdingPole) {
      // Lower hand (front arm) holds lower body of bamboo pole; upper hand (back arm) controls pole direction!
      const gLower = clamp(42, 22, spFullLen * 0.34);
      const gUpper = clamp(88, 54, spFullLen * 0.62);
      rigFrontHand = { x: spButt.x + spUx * gLower, y: spButt.y + spUy * gLower };
      rigBackHand = { x: spButt.x + spUx * gUpper, y: spButt.y + spUy * gUpper };
    } else if (bendingDown > 0.08) {
      rigFrontHand = { x: rigHipX + rigFacing * 30, y: GROUND_Y - 26 };
      rigBackHand = { x: rigHipX + rigFacing * 14, y: GROUND_Y - 30 };
    } else if (handOnForeheadShade) {
      rigFrontHand = { x: rigNeckPos.x + rigFacing * 24, y: rigNeckPos.y - 46 };
      rigBackHand = torsoToWorld(22, -4);
    } else if (bothHandsUp) {
      const b = Math.sin(timeSec * 9.5) * 6;
      rigBackHand = { x: rigHipX + rigFacing * 44, y: rigNeckPos.y - 42 + b };
      rigFrontHand = { x: rigHipX - rigFacing * 42, y: rigNeckPos.y - 44 - b };
    } else if (wavingHand && !showingSaltJar) {
      // Single-hand joyful celebration raise / friendly wave toward viewer!
      const waveSwing = Math.sin(timeSec * 11.5) * 12;
      rigFrontHand = { x: rigHipX + (facingViewer ? -42 : rigFacing * 40) + waveSwing, y: rigNeckPos.y - 44 };
      rigBackHand = torsoToWorld(24, -4 + Math.sin(timeSec * 3.1) * 3);
    } else if (isClapping) {
      const clapGap = 4 + Math.abs(Math.sin(timeSec * 13)) * 18;
      const midX = facingViewer ? rigHipX : rigHipX + rigFacing * 24;
      rigBackHand = { x: midX - clapGap * 0.48, y: rigNeckPos.y + 18 };
      rigFrontHand = { x: midX + clapGap * 0.48, y: rigNeckPos.y + 18 };
    } else if (showingSaltJar) {
      const jarBob = Math.sin(timeSec * 6.5) * 3.5;
      rigFrontHand = { x: rigHipX + rigFacing * 48, y: rigNeckPos.y - 16 + jarBob };
      rigBackHand = pointingAtSaltJar
        ? { x: rigHipX + rigFacing * 26, y: rigNeckPos.y - 10 + jarBob }
        : torsoToWorld(22, -6);
    } else if (pointingForward) {
      rigFrontHand = { x: rigHipX + rigFacing * 52, y: rigNeckPos.y - 10 + Math.sin(timeSec * 6) * 3 };
      rigBackHand = torsoToWorld(22, -2);
    } else if (yOffset > 4) {
      rigBackHand = { x: rigHipX + rigFacing * 42, y: rigNeckPos.y - 40 };
      rigFrontHand = { x: rigHipX - rigFacing * 38, y: rigNeckPos.y - 42 };
    } else if (isMoving) {
      const swing = -Math.sin(walkCycle) * (isRunning ? 34 : 24);
      const liftB = Math.max(0, -Math.sin(walkCycle)) * (isRunning ? 16 : 8);
      const liftF = Math.max(0, Math.sin(walkCycle)) * (isRunning ? 16 : 8);
      rigBackHand = { x: rigHipX - swing, y: rigHipY - 12 - liftB };
      rigFrontHand = holdingSaltJar
        ? { x: rigHipX + rigFacing * 34, y: rigNeckPos.y + 8 + Math.sin(walkCycle * 2) * 5 }
        : { x: rigHipX + swing, y: rigHipY - 12 - liftF };
    } else {
      const swayF = Math.sin(timeSec * 2.4) * 4.8;
      const swayB = Math.cos(timeSec * 2.2) * 4.4;
      rigFrontHand = holdingSaltJar
        ? { x: rigHipX + rigFacing * 36 + swayF * 0.3, y: rigNeckPos.y + 6 + Math.sin(timeSec * 3.4) * 3.2 }
        : torsoToWorld(-26 + swayF * 0.5, -2 + Math.sin(timeSec * 2.9) * 3);
      rigBackHand = torsoToWorld(28 - swayB * 0.5, -3 + Math.cos(timeSec * 2.7) * 3);
    }

    const smoothSpeed = holdingPole ? 22 : isClapping || wavingHand ? 24 : 15;
    const smoothBackHand = smoothVec2Step(boyBackSmoothRef, rigBackHand, timeSec, smoothSpeed);
    const smoothFrontHand = smoothVec2Step(boyFrontSmoothRef, rigFrontHand, timeSec, smoothSpeed);
    const rigBackArm = solveTwoBoneIK(
      rigBackShoulder,
      smoothBackHand,
      30,
      29,
      getNaturalElbowSign(rigBackShoulder, smoothBackHand, rigFacing)
    );
    const rigFrontArm = solveTwoBoneIK(
      rigFrontShoulder,
      smoothFrontHand,
      30,
      29,
      getNaturalElbowSign(rigFrontShoulder, smoothFrontHand, rigFacing)
    );
    const rigBackHandDeg = rigBackArm.lowerDeg + (holdingPole ? 0 : wristLagB * 0.45);
    const rigFrontHandDeg = rigFrontArm.lowerDeg + (holdingPole || showingSaltJar ? 0 : wristLagF * 0.45);

    // Zero-foot-slide planted legs when standing/aiming/bending; smooth swinging stride when walking/running!
    const legPlantedScaleY = clamp((GROUND_Y + 3 - rigHipY) / 77.7, 0.72, 1.12);
    const legStrideDeg = isRunning ? 26 : isSkipping ? 24 : isWalking ? 15 : 0;
    const legLRot = isMoving ? Math.sin(walkCycle) * legStrideDeg : yOffset > 4 ? -12 : 0;
    const legRRot = isMoving ? -Math.sin(walkCycle) * legStrideDeg : yOffset > 4 ? 12 : 0;
    const legLLift = isMoving ? Math.max(0, Math.cos(walkCycle)) * (isRunning ? 14 : 7) : 0;
    const legRLift = isMoving ? Math.max(0, -Math.cos(walkCycle)) * (isRunning ? 14 : 7) : 0;
    const shadowScale = clamp(1 - (yOffset + strideBob * 0.55) / 260, 0.5, 1.04);
    const talkPulse = isTalking ? Math.abs(Math.sin(timeSec * 15.5)) : 0;
    const cheekGlowOpacity = useLaughHead || expression === 'happy' ? 0.24 + Math.sin(timeSec * 4.5) * 0.06 : 0.12;

    return (
      <g style={{ pointerEvents: 'none' }}>
        <defs>
          <filter id="boy-rig-shadow" x="-16%" y="-10%" width="132%" height="124%">
            <feDropShadow dx="0" dy="4.5" stdDeviation="3.8" floodColor="#1E293B" floodOpacity="0.22" />
          </filter>
          <radialGradient id="boy-rig-skin-3d" cx="36%" cy="26%" r="74%">
            <stop offset="0%" stopColor="#FFF5EA" />
            <stop offset="44%" stopColor="#FFDDBB" />
            <stop offset="78%" stopColor="#F2B284" />
            <stop offset="100%" stopColor="#D68C60" />
          </radialGradient>
          <linearGradient id="boy-rig-shirt-3d" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#FFFFFF" />
            <stop offset="68%" stopColor="#F1F5F9" />
            <stop offset="100%" stopColor="#CBD5E1" />
          </linearGradient>
          <linearGradient id="boy-sprite-pouch-net" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#FEF08A" stopOpacity="0.72" />
            <stop offset="52%" stopColor="#F59E0B" stopOpacity="0.48" />
            <stop offset="100%" stopColor="#B45309" stopOpacity="0.62" />
          </linearGradient>
        </defs>

        {/* Grounded ambient shadow */}
        <ellipse
          cx={x}
          cy={GROUND_Y + 4}
          rx={52 * shadowScale}
          ry={12 * shadowScale}
          fill="#1B3A14"
          opacity={0.32 * shadowScale}
        />

        {/* Agile dust puffs behind sneakers when running/skipping */}
        <ChibiRunningDustFx x={x} facing={facing} walkCycle={walkCycle} active={isRunning || isSkipping} />

        <g filter="url(#boy-rig-shadow)">
          {/* 1. INDEPENDENT PLANTED / STRIDING LEGS (ZERO foot sliding when standing or aiming!) */}
          <g transform={`translate(${rigHipX}, ${rigHipY}) scale(${rigFacing}, 1)`}>
            {/* Left leg */}
            <g
              transform={
                isMoving || yOffset > 4
                  ? `translate(-14, 2) rotate(${legLRot}) translate(14, ${-2 - legLLift})`
                  : `scale(${1 + (1 - legPlantedScaleY) * 0.25}, ${legPlantedScaleY})`
              }
            >
              <image
                href="/assets/rig/boy_leg_l.png"
                x={-46.6}
                y={0}
                width={48.1}
                height={77.7}
                onError={() => setSpriteError(true)}
              />
            </g>
            {/* Right leg */}
            <g
              transform={
                isMoving || yOffset > 4
                  ? `translate(14, 2) rotate(${legRRot}) translate(-14, ${-2 - legRLift})`
                  : `scale(${1 + (1 - legPlantedScaleY) * 0.25}, ${legPlantedScaleY})`
              }
            >
              <image
                href="/assets/rig/boy_leg_r.png"
                x={-1.5}
                y={0}
                width={47.4}
                height={77.7}
                onError={() => setSpriteError(true)}
              />
            </g>
          </g>

          {/* 2. INDEPENDENT SWAYING ROYAL-BLUE BACKPACK */}
          {wearingBackpack && (
            <g
              transform={`translate(${rigHipX}, ${rigHipY}) rotate(${rigTorsoLean + scarfTrail * 0.14}) scale(${rigFacing}, 1) translate(0, ${backpackBounceY * 0.65})`}
            >
              <image
                href="/assets/rig/boy_backpack.png"
                x={-48.8}
                y={-54.8}
                width={24.4}
                height={54.8}
                onError={() => setSpriteError(true)}
              />
            </g>
          )}

          {/* 3. INDEPENDENT BACK ARM (2-Bone IK — upper guide hand on bamboo pole, behind torso & pole!) */}
          <g>
            <CapsuleLimb3D
              a={rigBackArm.joint}
              b={rigBackArm.end}
              r1={6.4}
              r2={5.4}
              fill="#F3BE95"
              stroke="#B87A52"
              highlightOpacity={0.32}
            />
            <PuffySleeve3D
              shoulder={rigBackShoulder}
              elbow={rigBackArm.joint}
              radius={9.8}
              fill="url(#boy-rig-shirt-3d)"
              stroke="#94A3B8"
            />
            <ChibiHandSvg
              x={rigBackArm.end.x}
              y={rigBackArm.end.y}
              angleDeg={rigBackHandDeg}
              skinGradId="boy-rig-skin-3d"
              pose={backHandPose}
              scale={1.14}
              flipY={shouldFlipHandY(rigBackHandDeg)}
            />
          </g>

          {/* 4. INDEPENDENT BREATHING & LEANING TORSO (White shirt + Red Pioneer scarf + Ca Dong brocade vest) */}
          <g
            transform={`translate(${rigHipX}, ${rigHipY}) rotate(${rigTorsoLean}) scale(${rigFacing * bodyScaleX}, ${bodyScaleY})`}
          >
            <image
              href="/assets/rig/boy_torso.png"
              x={-34.0}
              y={-77.0}
              width={69.6}
              height={78.4}
              onError={() => setSpriteError(true)}
            />
            {/* Soft fluttering red Pioneer scarf tail micro-motion */}
            <path
              d={`M 2 -52 Q ${-6 + scarfTrail * 0.25} -40 ${-8 + scarfTrail * 0.35} -29 Q -2 -36 3 -47 Z`}
              fill="#EF4444"
              opacity="0.72"
            />
            <path
              d={`M 5 -52 Q ${13 + scarfTrail * 0.28} -40 ${16 + scarfTrail * 0.38} -30 Q 10 -37 5 -47 Z`}
              fill="#DC2626"
              opacity="0.68"
            />
          </g>

          {/* 5. INDEPENDENT ARTICULATED 3D PIXAR HEAD + LIVING BLINK / GAZE / SQUINT / SURPRISE / TALK OVERLAY */}
          <g
            transform={`translate(${rigNeckPos.x}, ${rigNeckPos.y}) rotate(${rigHeadTiltDeg}) scale(${rigFacing * (1 + (useLaughHead ? Math.sin(timeSec * 12) * 0.015 : 0))}, ${1 - (useLaughHead ? Math.sin(timeSec * 12) * 0.015 : 0)})`}
          >
            <image
              href={boyHeadHref}
              x={useLaughHead ? -57.0 : -69.2}
              y={useLaughHead ? -86.6 : -88.2}
              width={useLaughHead ? 98.8 : 106.4}
              height={useLaughHead ? 89.7 : 91.2}
              onError={() => setSpriteError(true)}
            />

            {/* Subtle warm rosy cheek life-pulse */}
            <ellipse
              cx={useLaughHead ? -18 : -14}
              cy={useLaughHead ? -20 : -21}
              rx="8.5"
              ry="4.5"
              fill="#FB7185"
              opacity={cheekGlowOpacity}
            />
            <ellipse
              cx={useLaughHead ? 21 : 27}
              cy={useLaughHead ? -20 : -24}
              rx="7.5"
              ry="4.2"
              fill="#FB7185"
              opacity={cheekGlowOpacity}
            />

            {/* Dynamic Pixar-matched expression micro-animations on open-eyed head */}
            {!useLaughHead && (
              <g>
                {/* Live eye gaze catchlight glint tracking the mango / pole / partner */}
                {!isBlinking && (
                  <g opacity={expression === 'surprised' ? 0.96 : 0.72}>
                    <circle
                      cx={-8.2 + clamp(eyeLookX * 0.25, -1.6, 1.6)}
                      cy={-32.4 + clamp(eyeLookY * 0.25, -1.6, 1.4)}
                      r={expression === 'surprised' ? 2.5 : 1.7}
                      fill="#FFFFFF"
                    />
                    <circle
                      cx={19.4 + clamp(eyeLookX * 0.22, -1.4, 1.4)}
                      cy={-37.0 + clamp(eyeLookY * 0.25, -1.6, 1.4)}
                      r={expression === 'surprised' ? 2.2 : 1.5}
                      fill="#FFFFFF"
                    />
                  </g>
                )}

                {/* Surprised lifted eyebrows when spotting a ripe mango! */}
                {expression === 'surprised' && (
                  <g fill="none" stroke="#2D160B" strokeWidth="2.4" strokeLinecap="round" opacity="0.88">
                    <path d="M -18 -46 Q -9 -52 0 -46" />
                    <path d="M 12 -50 Q 20 -55 27 -48" />
                  </g>
                )}

                {/* Focused gentle squint & soft pursed concentration smile while aiming pole! */}
                {expression === 'focused' && !isBlinking && (
                  <g>
                    <path d="M -16 -36 Q -8 -33 1 -35 L 1 -40 L -16 -40 Z" fill="#F8C8A2" opacity="0.86" />
                    <path d="M -15.5 -35.5 Q -8 -33.2 0.5 -35.2" fill="none" stroke="#2D160B" strokeWidth="1.9" strokeLinecap="round" />
                    <path d="M 13 -40 Q 20 -37.5 26 -39.5 L 26 -44 L 13 -44 Z" fill="#F8C8A2" opacity="0.86" />
                    <path d="M 13.5 -39.5 Q 20 -37.5 25.5 -39.2" fill="none" stroke="#2D160B" strokeWidth="1.8" strokeLinecap="round" />
                    {/* Soft focused pursed mouth */}
                    <ellipse cx="11.5" cy="-14.5" rx="9.5" ry="5.5" fill="#F8C6A0" opacity="0.92" />
                    <path d="M 5.5 -15 Q 11.5 -12.6 17.5 -15.4" fill="none" stroke="#7C2D12" strokeWidth="1.8" strokeLinecap="round" />
                  </g>
                )}

                {/* Natural soft skin-toned blinking eyelids */}
                {isBlinking && (
                  <g>
                    <ellipse cx="-7.6" cy="-30.4" rx="9.4" ry="8.8" fill="#F8C9A4" />
                    <path d="M -16.2 -30.2 Q -7.6 -26.2 1.2 -30.4" fill="none" stroke="#2D160B" strokeWidth="2.5" strokeLinecap="round" />
                    <ellipse cx="19.8" cy="-35.0" rx="7.6" ry="8.4" fill="#F8C9A4" />
                    <path d="M 12.6 -34.8 Q 19.8 -31.2 26.8 -35.2" fill="none" stroke="#2D160B" strokeWidth="2.4" strokeLinecap="round" />
                  </g>
                )}

                {/* Subtle talking mouth cadence synced with speech */}
                {isTalking && expression !== 'focused' && (
                  <ellipse
                    cx="11.5"
                    cy="-14.2"
                    rx={4.8 + talkPulse * 2.2}
                    ry={2.2 + talkPulse * 3.0}
                    fill="#991B1B"
                    opacity={0.45 + talkPulse * 0.4}
                  />
                )}
              </g>
            )}
          </g>

          {/* 6. BAMBOO HARVESTING POLE + WOVEN RATTAN NET (Layered CLEANLY between back hand & front hand — ZERO clipping!) */}
          {holdingPole && (
            <g>
              <line x1={spButt.x} y1={spButt.y} x2={spTip.x} y2={spTip.y} stroke="#6C4E12" strokeWidth="10.5" strokeLinecap="round" />
              <line x1={spButt.x} y1={spButt.y} x2={spTip.x} y2={spTip.y} stroke="#DDB84E" strokeWidth="7" strokeLinecap="round" />
              <line x1={spButt.x} y1={spButt.y} x2={spTip.x} y2={spTip.y} stroke="#FAF0AE" strokeWidth="2.2" strokeLinecap="round" opacity="0.72" />

              {Array.from({ length: spSegments }).map((_, idx) => {
                const frac = (idx + 1) / (spSegments + 1);
                const nx = lerp(spButt.x, spTip.x, frac);
                const ny = lerp(spButt.y, spTip.y, frac);
                return (
                  <g key={idx} transform={`translate(${nx}, ${ny}) rotate(${spAngleDeg})`}>
                    <rect x="-1.8" y="-5.5" width="3.6" height="11" rx="1.4" fill="#7A5714" />
                  </g>
                );
              })}

              <g transform={`translate(${spTip.x}, ${spTip.y})`}>
                <g transform={`rotate(${spAngleDeg})`}>
                  <rect x="-12" y="-5.6" width="12" height="11.2" rx="2.4" fill="#EAD7B3" stroke="#9A7846" strokeWidth="1.2" />
                  <line x1="-9" y1="-5" x2="-9" y2="5" stroke="#B6945E" strokeWidth="1" />
                  <line x1="-5" y1="-5" x2="-5" y2="5" stroke="#B6945E" strokeWidth="1" />
                </g>
                <g transform={`rotate(${poleTwistDeg})`}>
                  <path
                    d={`M 0 0 C ${rigFacing * 6} -15, ${rigFacing * 17} -15, ${rigFacing * 15} -2 C ${rigFacing * 14} 5, ${rigFacing * 8} 8, ${rigFacing * 4} 5`}
                    stroke="#475569"
                    strokeWidth="4.4"
                    strokeLinecap="round"
                    fill="none"
                  />
                  <path
                    d={`M 0.5 -0.8 C ${rigFacing * 6} -14, ${rigFacing * 15} -14, ${rigFacing * 14} -3`}
                    stroke="#CBD5E1"
                    strokeWidth="1.2"
                    strokeLinecap="round"
                    fill="none"
                    opacity="0.7"
                  />
                </g>
                <g transform={`translate(${-spUx * 13}, 10) scale(${1 + pouchSquash * 0.16}, ${1 - pouchSquash * 0.12})`}>
                  <ellipse cx="0" cy="0" rx="22.5" ry="7.6" fill="#B46914" stroke="#78350F" strokeWidth="2.1" />
                  {mangoInPouch && targetMango && (
                    <g transform="translate(0, 12) scale(0.64) rotate(10)">
                      <MangoFruitSvg variant={targetMango.colorVariant} uid={`pouch-${targetMango.id}`} showStemAndLeaves={false} />
                    </g>
                  )}
                  <path
                    d="M -21.5 1 C -23 24, -14.5 41, 0 43 C 14.5 41, 23 24, 21.5 1 Q 0 10 -21.5 1 Z"
                    fill="url(#boy-sprite-pouch-net)"
                    stroke="#B46914"
                    strokeWidth="2.1"
                  />
                  <path
                    d="M -18 5 L -6 40 M -10 7 L 4 41 M 0 8 L 13 36 M 10 7 L 19 25 M 18 5 L 6 40 M 10 7 L -4 41 M 0 8 L -13 36 M -10 7 L -19 25"
                    stroke="#92400E"
                    strokeWidth="1.25"
                    opacity="0.72"
                  />
                  <path d="M -20 14 Q 0 21 20 14 M -17 25 Q 0 32 17 25 M -12 34 Q 0 40 12 34" fill="none" stroke="#B45309" strokeWidth="1.2" opacity="0.68" />
                  <ellipse cx="0" cy="0" rx="22.5" ry="7.6" fill="none" stroke="#FDE047" strokeWidth="1.4" opacity="0.75" />
                </g>
              </g>
            </g>
          )}

          {/* 7. INDEPENDENT FRONT ARM (2-Bone IK — grips lower pole shaft / holds Muối Tây Ninh jar / cheers!) */}
          <g>
            <CapsuleLimb3D
              a={rigFrontArm.joint}
              b={rigFrontArm.end}
              r1={6.6}
              r2={5.5}
              fill="#F9C9A2"
              stroke="#BD7F56"
              highlightOpacity={0.38}
            />
            <PuffySleeve3D
              shoulder={rigFrontShoulder}
              elbow={rigFrontArm.joint}
              radius={10.2}
              fill="url(#boy-rig-shirt-3d)"
              stroke="#94A3B8"
            />
            {holdingSaltJar && !holdingPole && !isClapping && !bothHandsUp && !pointingForward && (
              <g transform={`translate(${rigFrontArm.end.x + rigFacing * 6}, ${rigFrontArm.end.y - 6}) rotate(${rigFacing * 10})`}>
                <TayNinhSaltJarSvg scale={showingSaltJar ? 1.28 : 1.05} />
              </g>
            )}
            <ChibiHandSvg
              x={rigFrontArm.end.x}
              y={rigFrontArm.end.y}
              angleDeg={rigFrontHandDeg}
              skinGradId="boy-rig-skin-3d"
              pose={frontHandPose}
              scale={1.16}
              flipY={shouldFlipHandY(rigFrontHandDeg)}
            />
          </g>
        </g>

        {/* Dynamic anime-chibi emotion icon VFX beside Boy's head */}
        <g transform={`translate(${rigNeckPos.x}, ${rigNeckPos.y - 52})`}>
          <ChibiEmotionFx expression={expression} timeSec={timeSec} facing={rigFacing} />
        </g>

        {/* Playful floating sparkles when cheering, clapping, or waving */}
        {(isClapping || bothHandsUp || wavingHand) && (
          <g transform={`translate(${rigNeckPos.x}, ${rigNeckPos.y - 88})`}>
            <SparkleStar cx={-56} cy={Math.sin(timeSec * 7) * 5} r={7} fill="#FACC15" />
            <SparkleStar cx={56} cy={Math.cos(timeSec * 7.5) * 5 - 4} r={6} fill="#FB923C" />
            <SparkleStar cx={0} cy={-22 + Math.sin(timeSec * 8.5) * 4} r={5} fill="#FFFBEB" />
          </g>
        )}

        {speechText && (
          <ChibiSpeechBubble
            text={speechText}
            anchorX={x}
            anchorY={rigNeckPos.y - 118}
            borderColor="#DC2626"
            textColor="#7F1D1D"
          />
        )}
      </g>
    );
  }

  return (
    <g style={{ pointerEvents: 'none' }}>
      <defs>
        {/* Warm 3D subsurface-scattering Chibi skin shading & soft 3D facial drop shadow */}
        <filter id="boy-face-3d-shadow" x="-18%" y="-18%" width="136%" height="140%">
          <feDropShadow dx="0" dy="2.6" stdDeviation="2.6" floodColor="#5C2B14" floodOpacity="0.22" />
        </filter>
        <filter id="boy-soft-blur" x="-25%" y="-25%" width="150%" height="150%">
          <feGaussianBlur stdDeviation="1.9" />
        </filter>
        <radialGradient id="boy-skin-3d" cx="36%" cy="26%" r="74%">
          <stop offset="0%" stopColor="#FFF5EA" />
          <stop offset="42%" stopColor="#FFDDBB" />
          <stop offset="76%" stopColor="#F2B284" />
          <stop offset="100%" stopColor="#D4885B" />
        </radialGradient>
        <radialGradient id="boy-face-ao-3d" cx="42%" cy="38%" r="64%">
          <stop offset="62%" stopColor="#C26E42" stopOpacity="0" />
          <stop offset="88%" stopColor="#B86239" stopOpacity="0.18" />
          <stop offset="100%" stopColor="#9C4D2A" stopOpacity="0.32" />
        </radialGradient>
        <radialGradient id="boy-cheek-dome-3d" cx="50%" cy="45%" r="52%">
          <stop offset="0%" stopColor="#FFF7EE" stopOpacity="0.62" />
          <stop offset="100%" stopColor="#FFE0C4" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="boy-hair-3d" x1="18%" y1="0%" x2="82%" y2="100%">
          <stop offset="0%" stopColor="#4E2E1D" />
          <stop offset="46%" stopColor="#2A160D" />
          <stop offset="100%" stopColor="#140905" />
        </linearGradient>
        <linearGradient id="boy-shirt-3d" x1="15%" y1="0%" x2="90%" y2="100%">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="72%" stopColor="#F4F8FC" />
          <stop offset="100%" stopColor="#DDE8F4" />
        </linearGradient>
        <linearGradient id="boy-backpack-blue" x1="10%" y1="0%" x2="90%" y2="100%">
          <stop offset="0%" stopColor="#60A5FA" />
          <stop offset="48%" stopColor="#2563EB" />
          <stop offset="100%" stopColor="#1D4ED8" />
        </linearGradient>
        <linearGradient id="boy-vest-cadong" x1="10%" y1="0%" x2="90%" y2="100%">
          <stop offset="0%" stopColor="#2E2E34" />
          <stop offset="52%" stopColor="#17171B" />
          <stop offset="100%" stopColor="#09090C" />
        </linearGradient>
        <radialGradient id="boy-pouch-net" cx="35%" cy="30%" r="70%">
          <stop offset="0%" stopColor="#FEF3C7" stopOpacity="0.62" />
          <stop offset="65%" stopColor="#F59E0B" stopOpacity="0.48" />
          <stop offset="100%" stopColor="#B45309" stopOpacity="0.64" />
        </radialGradient>
      </defs>

      {/* Soft ambient grass contact shadow */}
      <ellipse
        cx={x}
        cy={GROUND_Y + 6}
        rx={clamp(39 - yOffset * 0.28, 22, 43)}
        ry={10.5}
        fill="rgba(18, 52, 16, 0.27)"
      />

      {/* Agile running/skipping dust puff trail behind sneakers */}
      <ChibiRunningDustFx x={x} facing={facing} walkCycle={walkCycle} active={isRunning || isSkipping} />

      {/* Elastic squash-and-stretch rig group anchored at ground contact */}
      <g
        transform={`translate(${x}, ${GROUND_Y}) scale(${bodyScaleX}, ${bodyScaleY}) translate(${-x}, ${-GROUND_Y})`}
      >
        {/* Bright royal-blue chibi school backpack (matching image_5b1551ec.png) */}
        {wearingBackpack && !facingViewer && (
          <g
            transform={`translate(${hipX - facing * 19}, ${hipY - 26 + backpackBounceY}) rotate(${torsoLean - facing * (isRunning ? 10 : 4)})`}
          >
            <rect x="-15.5" y="-22" width="31" height="39" rx="13" fill="url(#boy-backpack-blue)" stroke="#1E3A8A" strokeWidth="1.8" />
            <path d="M -10 -18 Q 0 -22 10 -18" fill="none" stroke="rgba(191,219,254,0.72)" strokeWidth="2.8" strokeLinecap="round" />
            <rect x="-11" y="-4" width="22" height="16" rx="6.5" fill="#3B82F6" stroke="#1E3A8A" strokeWidth="1.3" />
            <line x1="-8" y1="0" x2="8" y2="0" stroke="#1E3A8A" strokeWidth="1.15" strokeLinecap="round" />
            <path d="M -8 -22 Q 0 -30 8 -22" fill="none" stroke="#1E3A8A" strokeWidth="2.5" strokeLinecap="round" />
          </g>
        )}

        {/* Back leg: Dark charcoal-navy long school trousers + crisp white-and-navy sneakers (matching image_5b1551ec.png) */}
        <g>
          <CapsuleLimb3D a={backHip} b={backLeg.joint} r1={9.4} r2={8.2} fill="#2B3342" stroke="#111827" highlightOpacity={0.18} />
          <CapsuleLimb3D a={backLeg.joint} b={{ x: backLeg.end.x, y: backLeg.end.y - 6 }} r1={8.0} r2={7.0} fill="#262D3B" stroke="#111827" highlightOpacity={0.16} />
          <g transform={`translate(${backLeg.end.x}, ${backLeg.end.y - 5}) scale(${facingViewer ? -1 : facing}, 1) rotate(${backFootPitch})`}>
            <path d="M -9.5 -3.5 L 10 -3.5 C 19 -3.5, 22 2.5, 19.5 7.5 L -10 7.5 Z" fill="#FFFFFF" stroke="#475569" strokeWidth="1.45" />
            <path d="M -9.2 -2.6 L -0.8 -2.6 L -3.0 5.2 L -9.6 5.2 Z" fill="#1E3A5F" opacity="0.94" />
            <path d="M -0.8 0.8 L 8.8 0.8 L 10.6 4.6 L -2.0 4.6 Z" fill="#334155" opacity="0.86" />
            <path d="M 0 -2.2 L 6.0 -2.2 M 1.2 0 L 7.2 0" stroke="#1E293B" strokeWidth="1.4" strokeLinecap="round" />
            <rect x="-10.2" y="4.8" width="31" height="4.2" rx="2.1" fill="#FFFFFF" stroke="#94A3B8" strokeWidth="1" />
          </g>
        </g>

        {/* Back arm: 3D tapered forearm + puffy short sleeve + articulated Chibi hand */}
        <g>
          <CapsuleLimb3D a={backArm.joint} b={backArm.end} r1={5.8} r2={4.9} fill="#F2BE95" stroke="#BD7F56" highlightOpacity={0.32} />
          <PuffySleeve3D shoulder={backShoulder} elbow={backArm.joint} radius={8.8} fill="#F1F5F9" stroke="#94A3B8" />
          <ChibiHandSvg x={backArm.end.x} y={backArm.end.y} angleDeg={backForearmDeg} skinGradId="boy-skin-3d" pose={backHandPose} scale={1.06} flipY={shouldFlipHandY(backForearmDeg)} />
        </g>

        {/* Front leg: Dark charcoal-navy long school trousers + crisp white-and-navy sneakers */}
        <g>
          <CapsuleLimb3D a={frontHip} b={frontLeg.joint} r1={9.8} r2={8.5} fill="#343D4F" stroke="#111827" highlightOpacity={0.22} />
          <CapsuleLimb3D a={frontLeg.joint} b={{ x: frontLeg.end.x, y: frontLeg.end.y - 6 }} r1={8.3} r2={7.2} fill="#2F3748" stroke="#111827" highlightOpacity={0.2} />
          <g transform={`translate(${frontLeg.end.x}, ${frontLeg.end.y - 5}) scale(${facingViewer ? 1 : facing}, 1) rotate(${frontFootPitch})`}>
            <path d="M -9.5 -3.5 L 10.8 -3.5 C 19.8 -3.5, 22.8 2.5, 20.5 7.5 L -10 7.5 Z" fill="#FFFFFF" stroke="#475569" strokeWidth="1.5" />
            <path d="M -9.2 -2.6 L -0.6 -2.6 L -2.8 5.2 L -9.6 5.2 Z" fill="#1E3A5F" opacity="0.96" />
            <path d="M -0.5 0.8 L 9.4 0.8 L 11.2 4.6 L -1.8 4.6 Z" fill="#334155" opacity="0.9" />
            <path d="M 0 -2.2 L 6.2 -2.2 M 1.2 0 L 7.4 0" stroke="#1E293B" strokeWidth="1.5" strokeLinecap="round" />
            <ellipse cx="14.5" cy="1.2" rx="3.0" ry="1.25" fill="rgba(255,255,255,0.95)" />
            <rect x="-10.2" y="4.8" width="31.5" height="4.2" rx="2.1" fill="#FFFFFF" stroke="#94A3B8" strokeWidth="1" />
          </g>
        </g>

        {/* Torso: Crisp White Shirt + Black Ca Dong Traditional Brocade Vest + Red Trim & Diamond Embroidery + Red Scarf (matching image_5b1551ec.png) */}
        <g transform={`translate(${hipX}, ${hipY}) rotate(${torsoLean})`}>
          <rect x="-23" y="-52" width="46" height="54" rx="18" fill="url(#boy-shirt-3d)" stroke="#CBD5E1" strokeWidth="1.8" />

          {/* Black Ca Dong traditional open-front brocade vest */}
          <path
            d="M -22.5 -46 L -10.5 -48.5 L -4.5 -34 L -4.5 -5 L -23 -5 Z"
            fill="url(#boy-vest-cadong)"
            stroke="#09090B"
            strokeWidth="1.4"
            strokeLinejoin="round"
          />
          <path
            d="M 22.5 -46 L 10.5 -48.5 L 4.5 -34 L 4.5 -5 L 23 -5 Z"
            fill="url(#boy-vest-cadong)"
            stroke="#09090B"
            strokeWidth="1.4"
            strokeLinejoin="round"
          />
          {/* Vivid red vertical & hem brocade trim edging along both vest panels */}
          <path d="M -10 -48 L -4.8 -34 L -4.8 -6 L -22.5 -6" fill="none" stroke="#DC2626" strokeWidth="2.6" strokeLinejoin="round" />
          <path d="M 10 -48 L 4.8 -34 L 4.8 -6 L 22.5 -6" fill="none" stroke="#DC2626" strokeWidth="2.6" strokeLinejoin="round" />
          <line x1="-5.8" y1="-33" x2="-5.8" y2="-7.5" stroke="#FFFBEB" strokeWidth="0.9" strokeDasharray="2 1.8" />
          <line x1="5.8" y1="-33" x2="5.8" y2="-7.5" stroke="#FFFBEB" strokeWidth="0.9" strokeDasharray="2 1.8" />
          {/* Bold Ca Dong red-white-yellow geometric diamond embroidery along lower vest panels */}
          {[-14, 14].map((vx) => (
            <g key={vx} transform={`translate(${vx}, -15)`}>
              <rect x="-7.2" y="-5.5" width="14.4" height="10" rx="1.2" fill="#991B1B" opacity="0.4" />
              <line x1="-7.2" y1="-5.2" x2="7.2" y2="-5.2" stroke="#FDE047" strokeWidth="1.05" />
              <polygon points="0,-4.4 5.2,0 0,4.4 -5.2,0" fill="#DC2626" stroke="#FFFFFF" strokeWidth="1.15" />
              <polygon points="0,-1.9 2.2,0 0,1.9 -2.2,0" fill="#FDE047" />
            </g>
          ))}
          {/* Upper subtle white & gold Ca Dong weave dots on vest shoulders */}
          <circle cx="-13.5" cy="-31" r="1.4" fill="#FDE047" />
          <circle cx="-17" cy="-27" r="1.1" fill="#FFFFFF" />
          <circle cx="13.5" cy="-31" r="1.4" fill="#FDE047" />
          <circle cx="17" cy="-27" r="1.1" fill="#FFFFFF" />

          {/* Crisp white shirt collar flaps */}
          <path d="M -14 -52 L -3 -41 L -15 -43 Z" fill="#FFFFFF" stroke="#94A3B8" strokeWidth="1.2" />
          <path d="M 14 -52 L 3 -41 L 15 -43 Z" fill="#FFFFFF" stroke="#94A3B8" strokeWidth="1.2" />

          {/* Bright royal-blue backpack straps */}
          {wearingBackpack && (
            <>
              <rect x="-18" y="-49" width="5.2" height="35" rx="2.3" fill="#2563EB" stroke="#1E3A8A" strokeWidth="0.75" opacity="0.96" />
              <rect x="12.8" y="-49" width="5.2" height="35" rx="2.3" fill="#2563EB" stroke="#1E3A8A" strokeWidth="0.75" opacity="0.96" />
            </>
          )}

          {/* Charcoal trousers waistband + black belt with golden rectangular buckle (matching image_5b1551ec.png!) */}
          <path d="M -22.5 -5 L 22.5 -5 L 21.5 6 C 19.5 12, -19.5 12, -21.5 6 Z" fill="#2B3342" stroke="#111827" strokeWidth="1.4" />
          <rect x="-21.5" y="-5" width="43" height="4.8" rx="1.2" fill="#18181B" />
          <rect x="-4.8" y="-5.6" width="9.6" height="6" rx="1.4" fill="#FACC15" stroke="#92400E" strokeWidth="1.05" />
          <rect x="-2.1" y="-4.1" width="4.2" height="3" rx="0.6" fill="#18181B" />

          {/* Silky Red Pioneer Scarf fluttering dynamically */}
          <path d="M -17 -49 Q 0 -35 17 -49 L 13 -39 Q 0 -30 -13 -39 Z" fill="#E11D2E" stroke="#991B1B" strokeWidth="1.4" />
          <path
            d={`M -1 -35 Q ${scarfTrail * 0.5 - 5} -20 ${scarfTrail - 8} -7 L ${scarfTrail - 1} -10 Q ${scarfTrail * 0.4 - 1} -22 2 -35 Z`}
            fill="#DC2626"
            stroke="#991B1B"
            strokeWidth="1.15"
          />
          <path
            d={`M 1 -35 Q ${scarfTrail * 0.5 + 6} -18 ${scarfTrail + 8} -4 L ${scarfTrail + 1} -7 Q ${scarfTrail * 0.4 + 2} -20 -1 -35 Z`}
            fill="#EF4444"
            stroke="#991B1B"
            strokeWidth="1.15"
          />
          <rect x="-4.5" y="-39" width="9" height="7.5" rx="3.2" fill="#B91C1C" stroke="#7F1D1D" strokeWidth="1.15" />
          <line x1="-2.2" y1="-37.2" x2="2.2" y2="-37.2" stroke="rgba(255,220,220,0.6)" strokeWidth="1.3" strokeLinecap="round" />
        </g>

        {/* SUPER-CUTE CHIBI HEAD (oversized expressive kawaii scale 1.33 + diverse expressions + emotion VFX) */}
        {(() => {
          const boyFaceRig = computeFacialMuscleRig(expression, isTalking, timeSec, facing, false);
          return (
            <g transform={`translate(${neckPos.x}, ${neckPos.y}) rotate(${headTiltDeg}) scale(1.33)`}>
              <rect x="-6.2" y="-9" width="12.4" height="13" rx="5.5" fill="#EBB287" />
              <ellipse cx="0" cy={-1.2 + boyFaceRig.jawDrop * 0.35} rx="7.8" ry="2.8" fill="rgba(168, 92, 54, 0.36)" />

              {customAvatarUrl ? (
                <g transform="translate(0, -36)">
                  <defs>
                    <clipPath id="boy-custom-clip">
                      <circle cx="0" cy="0" r="34" />
                    </clipPath>
                  </defs>
                  <circle cx="0" cy="0" r="36" fill="#FFFFFF" stroke="#2563EB" strokeWidth="3" />
                  <image
                    href={customAvatarUrl}
                    x="-34"
                    y="-34"
                    width="68"
                    height="68"
                    preserveAspectRatio="xMidYMid slice"
                    clipPath="url(#boy-custom-clip)"
                  />
                </g>
              ) : (
                <g>
                  {(() => {
                    const boyFacePath = buildMochiFacePath(boyFaceRig.cheekPuff, boyFaceRig.jawDrop, false);
                    return (
                      <>
                        <defs>
                          <clipPath id="boy-mochi-face-clip">
                            <path d={boyFacePath} />
                          </clipPath>
                        </defs>
                        {/* Soft rounded ears tucked beside wider plump mochi cheeks */}
                        <circle cx={-39.2 - boyFaceRig.cheekPuff * 0.35} cy="-24.8" r="7.0" fill="url(#boy-skin-3d)" stroke="#BD7F56" strokeWidth="1.2" />
                        <circle cx={-38.8 - boyFaceRig.cheekPuff * 0.35} cy="-24.8" r="3.3" fill="#E89D7A" opacity="0.55" />
                        <circle cx={39.2 + boyFaceRig.cheekPuff * 0.35} cy="-24.8" r="7.0" fill="url(#boy-skin-3d)" stroke="#BD7F56" strokeWidth="1.2" />
                        <circle cx={38.8 + boyFaceRig.cheekPuff * 0.35} cy="-24.8" r="3.3" fill="#E89D7A" opacity="0.55" />

                        {/* Extra-round plump mochi-doll Chibi face with soft 3D elevation drop shadow */}
                        <path
                          d={boyFacePath}
                          fill="url(#boy-skin-3d)"
                          stroke="#BE7F54"
                          strokeWidth="1.35"
                          filter="url(#boy-face-3d-shadow)"
                        />

                        {/* Clipped 3D volumetric facial shading: spherical AO contour, plush cheek light domes & bangs shadow */}
                        <g clipPath="url(#boy-mochi-face-clip)">
                          {/* 3D spherical ambient-occlusion rim shadow */}
                          <path d={boyFacePath} fill="url(#boy-face-ao-3d)" />
                          {/* Plump 3D cheek-volume specular cushions emphasizing chubby round cheeks */}
                          <ellipse cx="-26.5" cy="-16.5" rx="14.5" ry="11.5" fill="url(#boy-cheek-dome-3d)" />
                          <ellipse cx="26.5" cy="-16.5" rx="14.5" ry="11.5" fill="url(#boy-cheek-dome-3d)" />
                          {/* Soft 3D spherical forehead specular sheen */}
                          <ellipse cx="-7.5" cy="-48.5" rx="15.5" ry="6.5" fill="rgba(255, 252, 245, 0.38)" filter="url(#boy-soft-blur)" />
                          {/* Warm 3D bounced rim light cradling the round chubby jawline */}
                          <path
                            d={`M -28.5 ${-5.5 + boyFaceRig.jawDrop * 0.7} Q 0 ${3.4 + boyFaceRig.jawDrop} 28.5 ${-5.5 + boyFaceRig.jawDrop * 0.7}`}
                            fill="none"
                            stroke="rgba(255, 246, 232, 0.72)"
                            strokeWidth="2.8"
                            strokeLinecap="round"
                          />
                          {/* Soft blurred shadow cast by bangs onto upper forehead for true 3D depth */}
                          <path
                            d="M -38 -34 C -26.5 -43.5, -15 -45, -8.5 -41 C -1 -47, 8.5 -47, 16 -41 C 23.5 -45, 32 -41.5, 38 -34 L 38 -48 L -38 -48 Z"
                            fill="rgba(160, 86, 52, 0.18)"
                            filter="url(#boy-soft-blur)"
                          />
                        </g>
                      </>
                    );
                  })()}

                  {/* Fluffy 3D voluminous fairy-tale short black hair with naturally curling locks */}
                  <path
                    d="M -41.2 -29.2
                       C -45.8 -62.4, -24.8 -78.2, 0.5 -77.2
                       C 27.4 -76.2, 45.8 -61.4, 41.2 -29.2
                       C 35.4 -43.2, 26.2 -49.2, 16.4 -44.2
                       C 8.2 -52.2, -3.2 -53.2, -13.6 -44.2
                       C -24.0 -49.2, -34.6 -43.2, -41.2 -29.2 Z"
                    fill="url(#boy-hair-3d)"
                    stroke="#120F0E"
                    strokeWidth="1.35"
                  />
                  {/* Soft naturally curving forehead hair strands (vài lọn tóc cong tự nhiên) */}
                  <path d="M -18.5 -49.0 Q -12.8 -39.5 -6.2 -44.0" fill="none" stroke="#1C1614" strokeWidth="2.8" strokeLinecap="round" />
                  <path d="M 3.0 -50.2 Q 9.5 -40.2 15.8 -44.4" fill="none" stroke="#1C1614" strokeWidth="2.6" strokeLinecap="round" />
                  {/* Soft wispy side locks hugging the round cheeks */}
                  <path d="M -40.2 -30.5 C -43.0 -22.0, -40.2 -16.5, -36.8 -15.4 C -36.0 -21.5, -36.4 -26.5, -37.4 -30.5 Z" fill="url(#boy-hair-3d)" />
                  <path d="M 40.2 -30.5 C 43.0 -22.0, 40.2 -16.5, 36.8 -15.4 C 36.0 -21.5, 36.4 -26.5, 37.4 -30.5 Z" fill="url(#boy-hair-3d)" />
                  {/* Playful animated top fluffy hair curl (ahoge) */}
                  <g transform={`translate(2, -74.8) rotate(${tuftSway})`}>
                    <path d="M -9 2 Q 0 -15.5 12 1 Q 19 -7.5 24.5 6" fill="#211B19" />
                    <path d="M -16 3 Q -11 -9 -4 0" fill="#211B19" />
                  </g>
                  {/* Glossy 3D fairy-tale Pixar-style hair halo highlight */}
                  <path
                    d="M -23.5 -60.0 Q -2 -69.5 21.5 -59.5"
                    stroke="rgba(255,253,242,0.44)"
                    strokeWidth="5.1"
                    strokeLinecap="round"
                    fill="none"
                  />
                  <path
                    d="M -13.5 -61.5 Q 2 -66.0 14.5 -61.5"
                    stroke="rgba(255,255,255,0.56)"
                    strokeWidth="2.3"
                    strokeLinecap="round"
                    fill="none"
                  />

                  <SuperCuteChibiFace
                    uid="boy-face"
                    facing={facing}
                    facingViewer={facingViewer}
                    expression={expression}
                    isTalking={isTalking}
                    isBlinking={isBlinking}
                    eyeLookX={eyeLookX}
                    eyeLookY={eyeLookY}
                    timeSec={timeSec}
                    rig={boyFaceRig}
                    skinGradId="boy-skin-3d"
                  />
                  {/* Dynamic anime-chibi emotion icon VFX beside Boy's head */}
                  <ChibiEmotionFx expression={expression} timeSec={timeSec} facing={facing} />
                </g>
              )}
            </g>
          );
        })()}

        {/* Bamboo harvesting pole */}
        {holdingPole && (
          <g>
            <line x1={activeButt.x} y1={activeButt.y} x2={activeTip.x} y2={activeTip.y} stroke="#6C4E12" strokeWidth="10.5" strokeLinecap="round" />
            <line x1={activeButt.x} y1={activeButt.y} x2={activeTip.x} y2={activeTip.y} stroke="#DDB84E" strokeWidth="7" strokeLinecap="round" />
            <line x1={activeButt.x} y1={activeButt.y} x2={activeTip.x} y2={activeTip.y} stroke="#FAF0AE" strokeWidth="2.2" strokeLinecap="round" opacity="0.72" />

            {Array.from({ length: bambooSegments }).map((_, idx) => {
              const frac = (idx + 1) / (bambooSegments + 1);
              const nx = lerp(activeButt.x, activeTip.x, frac);
              const ny = lerp(activeButt.y, activeTip.y, frac);
              return (
                <g key={idx} transform={`translate(${nx}, ${ny}) rotate(${poleAngleDeg})`}>
                  <rect x="-1.8" y="-5.5" width="3.6" height="11" rx="1.4" fill="#7A5714" />
                </g>
              );
            })}

            <g transform={`translate(${activeTip.x}, ${activeTip.y})`}>
              {/* Wrapped cord binding securing the metal hook to bamboo tip */}
              <g transform={`rotate(${poleAngleDeg})`}>
                <rect x="-12" y="-5.6" width="12" height="11.2" rx="2.4" fill="#EAD7B3" stroke="#9A7846" strokeWidth="1.2" />
                <line x1="-9" y1="-5" x2="-9" y2="5" stroke="#B6945E" strokeWidth="1" />
                <line x1="-5" y1="-5" x2="-5" y2="5" stroke="#B6945E" strokeWidth="1" />
              </g>
              <g transform={`rotate(${poleTwistDeg})`}>
                <path
                  d={`M 0 0 C ${facing * 6} -15, ${facing * 17} -15, ${facing * 15} -2 C ${facing * 14} 5, ${facing * 8} 8, ${facing * 4} 5`}
                  stroke="#475569"
                  strokeWidth="4.4"
                  strokeLinecap="round"
                  fill="none"
                />
                <path
                  d={`M 0.5 -0.8 C ${facing * 6} -14, ${facing * 15} -14, ${facing * 14} -3`}
                  stroke="#CBD5E1"
                  strokeWidth="1.2"
                  strokeLinecap="round"
                  fill="none"
                  opacity="0.7"
                />
              </g>
              <g transform={`translate(${-poleUx * 13}, 10) scale(${1 + pouchSquash * 0.16}, ${1 - pouchSquash * 0.12})`}>
                <ellipse cx="0" cy="0" rx="22.5" ry="7.6" fill="#B46914" stroke="#78350F" strokeWidth="2.1" />
                {mangoInPouch && targetMango && (
                  <g transform="translate(0, 12) scale(0.56) rotate(10)">
                    <MangoFruitSvg variant={targetMango.colorVariant} uid={`pouch-${targetMango.id}`} showStemAndLeaves={false} />
                  </g>
                )}
                {/* Golden woven rattan open-mesh mango catching basket (matching image_5b1551ec.png!) */}
                <path
                  d="M -21.5 1 C -23 24, -14.5 41, 0 43 C 14.5 41, 23 24, 21.5 1 Q 0 10 -21.5 1 Z"
                  fill="url(#boy-pouch-net)"
                  stroke="#B46914"
                  strokeWidth="2.1"
                />
                {/* Diagonal woven bamboo net lattice lines */}
                <path
                  d="M -18 5 L -6 40 M -10 7 L 4 41 M 0 8 L 13 36 M 10 7 L 19 25 M 18 5 L 6 40 M 10 7 L -4 41 M 0 8 L -13 36 M -10 7 L -19 25"
                  stroke="#92400E"
                  strokeWidth="1.25"
                  opacity="0.72"
                />
                <path d="M -20 14 Q 0 21 20 14 M -17 25 Q 0 32 17 25 M -12 34 Q 0 40 12 34" fill="none" stroke="#B45309" strokeWidth="1.2" opacity="0.68" />
                {/* Braided golden rattan top rim */}
                <ellipse cx="0" cy="0" rx="22.5" ry="7.6" fill="none" stroke="#FDE047" strokeWidth="1.4" opacity="0.75" />
              </g>
            </g>
          </g>
        )}

        {/* Front arm: 3D tapered forearm + puffy short sleeve + Muối Tây Ninh jar + articulated Chibi hand */}
        <g>
          <CapsuleLimb3D a={frontArm.joint} b={frontArm.end} r1={6.1} r2={5.1} fill="#F9C9A2" stroke="#BD7F56" highlightOpacity={0.38} />
          <PuffySleeve3D shoulder={frontShoulder} elbow={frontArm.joint} radius={9.1} fill="url(#boy-shirt-3d)" stroke="#94A3B8" />
          {holdingSaltJar && !holdingPole && !isClapping && !bothHandsUp && !pointingForward && (
            <g transform={`translate(${frontArm.end.x + facing * 6}, ${frontArm.end.y - 6}) rotate(${facing * 10})`}>
              <TayNinhSaltJarSvg scale={showingSaltJar ? 1.28 : 1.05} />
            </g>
          )}
          <ChibiHandSvg x={frontArm.end.x} y={frontArm.end.y} angleDeg={frontForearmDeg} skinGradId="boy-skin-3d" pose={frontHandPose} scale={1.08} flipY={shouldFlipHandY(frontForearmDeg)} />
        </g>

        {/* Playful floating sparkles when cheering, clapping, or laughing joyfully! */}
        {(isClapping || bothHandsUp || (facingViewer && wavingHand)) && (
          <g transform={`translate(${hipX}, ${neckPos.y - 66})`}>
            <SparkleStar cx={-40} cy={Math.sin(timeSec * 7) * 5} r={6.5} fill="#FACC15" />
            <SparkleStar cx={40} cy={Math.cos(timeSec * 7.5) * 5 - 4} r={5.5} fill="#FB923C" />
            <SparkleStar cx={0} cy={-28 + Math.sin(timeSec * 8.5) * 4} r={4.5} fill="#FFFBEB" />
          </g>
        )}
      </g>

      {speechText && (
        <ChibiSpeechBubble
          text={speechText}
          anchorX={x}
          anchorY={neckPos.y - 144}
          borderColor="#DC2626"
          textColor="#7F1D1D"
        />
      )}
    </g>
  );
};

interface GirlChibiSvgProps {
  state: GirlChibiState;
  timeSec: number;
  targetMango: MangoItem | null;
  pickedRecords: CalledRecord[];
  customAvatarUrl: string | null;
}

/**
 * NHÂN VẬT 2 – HỌC SINH NỮ CA DONG PREMIUM CUTE 3D CHIBI (12–14 tuổi)
 */
export const GirlChibiSvg: React.FC<GirlChibiSvgProps> = ({
  state,
  timeSec,
  targetMango,
  pickedRecords,
  customAvatarUrl,
}) => {
  const [spriteError, setSpriteError] = React.useState(false);
  const girlBackSmoothRef = React.useRef<SmoothedVecState | null>(null);
  const girlFrontSmoothRef = React.useRef<SmoothedVecState | null>(null);

  const {
    animState,
    x,
    yOffset,
    facing,
    facingViewer,
    walkCycle,
    locomotion,
    isTalking,
    isClapping,
    wavingHand,
    holdingStraps,
    handsNearCheeks,
    pointingForward,
    expression,
    headLookTarget,
    headTiltExtra,
    nodAmount,
    wearingBackpack,
    carryingBasket,
    basketBounce,
    bendingDown,
    pointingUp,
    hidingMangoBehindBack,
    holdingMangoBothHands,
    holdingMangoUp,
    holdingMangoGlow,
    holdingBasketUp,
    speechText,
  } = state;

  const isRunning = locomotion === 'run';
  const isSkipping = locomotion === 'skip';
  const isWalking = locomotion === 'walk';
  const isMoving = isRunning || isSkipping || isWalking;

  const blinkPhase = (timeSec + 2.05) % 3.65;
  const isBlinking = blinkPhase > 3.51;

  const idleBreath = !isMoving && yOffset === 0 ? Math.sin(timeSec * 3.3 + 1.1) : 0;
  const idleSway = !isMoving && yOffset === 0 ? Math.sin(timeSec * 1.95 + 0.7) : 0;
  const idleBob = idleBreath * 3.1;
  // Joyful skipping ("bước chân sáo") has an extra cheerful rhythmic spring!
  const strideBob = isSkipping
    ? Math.abs(Math.sin(walkCycle)) * 25.0
    : isRunning
      ? Math.abs(Math.sin(walkCycle)) * 18.0
      : isWalking
        ? Math.abs(Math.sin(walkCycle)) * 8.4
        : 0;

  // Elastic agile Chibi squash-and-stretch
  const jumpStretch = yOffset > 2 ? clamp(yOffset / 380, 0, 0.11) : 0;
  const moveElastic = isMoving ? Math.cos(walkCycle * 2) * (isSkipping || isRunning ? 0.058 : 0.028) : idleBreath * 0.018;
  const bodyScaleX = 1 - jumpStretch + moveElastic;
  const bodyScaleY = 1 + jumpStretch - moveElastic;

  const bendShiftY = bendingDown * 23;
  const hipX = x + idleSway * 2.8;
  const hipY = GROUND_Y - 60 - strideBob - yOffset + idleBob + bendShiftY * 0.45;

  let torsoLean = idleSway * 3.4;
  if (bendingDown > 0.05) torsoLean = facing * bendingDown * 30;
  else if (carryingBasket && !isMoving) torsoLean = facing * (6.5 + basketBounce * 3.8) + idleSway * 1.8;
  else if (isRunning) torsoLean = facing * (15 + Math.sin(walkCycle * 2) * 2.6);
  else if (isSkipping) torsoLean = facing * (11 + Math.sin(walkCycle) * 4.0);
  else if (isWalking) torsoLean = facing * (6.4 + Math.sin(walkCycle * 2) * 1.8);
  else if (holdingMangoBothHands || holdingMangoUp || holdingBasketUp || facingViewer) torsoLean = Math.sin(timeSec * 4.8) * 4.5;

  const torsoRad = (torsoLean * Math.PI) / 180;
  const torsoLen = 45;
  const neckPos: Vec2 = {
    x: hipX + Math.sin(torsoRad) * torsoLen,
    y: hipY - Math.cos(torsoRad) * torsoLen,
  };
  const shoulderRoll = isMoving ? Math.sin(walkCycle) * 3.4 : idleSway * 1.8;
  const backShoulder: Vec2 = { x: neckPos.x - (facingViewer ? 15 : facing * 13), y: neckPos.y + 10 - shoulderRoll * 0.4 };
  const frontShoulder: Vec2 = { x: neckPos.x + (facingViewer ? 15 : facing * 12), y: neckPos.y + 11 + shoulderRoll * 0.4 };

  // === ARTICULATED 2-BONE IK LEGS WITH NIMBLE ANKLE PITCH ===
  const strideLen = isRunning ? 29 : isSkipping ? 31 : 21;
  const footLift = isSkipping ? 28 : isRunning ? 24 : 12.5;
  let backFootTarget: Vec2;
  let frontFootTarget: Vec2;
  let backFootPitch = 0;
  let frontFootPitch = 0;

  if (isMoving) {
    const s1 = Math.sin(walkCycle);
    const c1 = Math.cos(walkCycle);
    const s2 = Math.sin(walkCycle + Math.PI);
    const c2 = Math.cos(walkCycle + Math.PI);
    const lift1 = Math.max(0, c1) * footLift;
    const lift2 = Math.max(0, c2) * footLift;
    backFootTarget = { x: x + s1 * strideLen, y: GROUND_Y - yOffset - lift1 };
    frontFootTarget = { x: x + s2 * strideLen, y: GROUND_Y - yOffset - lift2 };
    backFootPitch = c1 > 0 ? clamp(-s1 * 25 + 10, -24, 30) : clamp(s1 * 10, -8, 12);
    frontFootPitch = c2 > 0 ? clamp(-s2 * 25 + 10, -24, 30) : clamp(s2 * 10, -8, 12);
  } else if (yOffset > 2) {
    const kick = Math.sin(timeSec * 15) * 6;
    backFootTarget = { x: x - 18 - kick * 0.4, y: GROUND_Y - yOffset - 12 };
    frontFootTarget = { x: x + 18 + kick * 0.4, y: GROUND_Y - yOffset - 12 };
    backFootPitch = 24;
    frontFootPitch = 24;
  } else {
    const tap = Math.max(0, Math.sin(timeSec * 3.3 + 0.9) - 0.72) * 3.5;
    backFootTarget = { x: x - 11, y: GROUND_Y };
    frontFootTarget = { x: x + 12, y: GROUND_Y - tap * 2.2 };
    frontFootPitch = -tap * 14;
  }

  const backHip: Vec2 = { x: hipX - 8, y: hipY + 3 };
  const frontHip: Vec2 = { x: hipX + 8, y: hipY + 3 };
  const backLeg = solveTwoBoneIK(backHip, backFootTarget, 33, 32, facingViewer ? -1 : facing);
  const frontLeg = solveTwoBoneIK(frontHip, frontFootTarget, 33, 32, facingViewer ? 1 : facing);

  // === HEAD TILT, NODDING & SMOOTH EYE TRACKING ===
  let headTiltDeg =
    headTiltExtra +
    Math.sin(timeSec * 15) * nodAmount * 14 +
    (animState === 'SURPRISE' || expression === 'surprised' ? -facing * 7.8 : 0);
  let eyeLookX = facing * 2.4;
  let eyeLookY = 0;

  if (facingViewer) {
    headTiltDeg += Math.sin(timeSec * 3.6 + 0.5) * 4.5;
    eyeLookX = 0;
    eyeLookY = -0.5;
  } else if (headLookTarget) {
    const dx = headLookTarget.x - neckPos.x;
    const dy = headLookTarget.y - (neckPos.y - 28);
    const angleUp = Math.atan2(-dy, Math.abs(dx) + 45);
    headTiltDeg += -facing * clamp((angleUp * 180) / Math.PI, -8, 34) * 0.56;
    const len = Math.hypot(dx, dy) || 1;
    eyeLookX = clamp((dx / len) * 5.2, -5.2, 5.2);
    eyeLookY = clamp((dy / len) * 5.2, -5.2, 4);
  } else if (!isMoving) {
    headTiltDeg += Math.sin(timeSec * 1.65 + 0.9) * 4.5;
  }

  // Secondary delayed follow-through physics: braids, bows, red scarf, backpack, flowing Ca Dong skirt
  const hairSwing = isRunning || isSkipping
    ? -facing * (24 + Math.sin(walkCycle * 2 - 0.5) * 10)
    : isWalking
      ? -facing * (10 + Math.sin(walkCycle * 2 - 0.45) * 6)
      : Math.sin(timeSec * 3.1 - 0.5) * 4.8 + headTiltDeg * 0.35;
  const scarfTrail = isRunning || isSkipping
    ? -facing * (22 + Math.sin(walkCycle * 2 - 0.4) * 7)
    : isWalking
      ? -facing * (8 + Math.sin(walkCycle * 2 - 0.4) * 5)
      : Math.sin(timeSec * 2.9 + 0.2) * 4.2;
  const backpackBounceY = isRunning || isSkipping
    ? Math.cos(walkCycle * 2 - 0.35) * 6
    : isWalking
      ? Math.cos(walkCycle * 2 - 0.35) * 3
      : Math.sin(timeSec * 2.7 - 0.3) * 1.2;
  const skirtSway = isRunning || isSkipping
    ? Math.sin(walkCycle - 0.35) * 8.8 - facing * 6
    : yOffset > 2
      ? Math.sin(timeSec * 12) * 6.5
      : isWalking
        ? Math.sin(walkCycle - 0.3) * 4.8
        : Math.sin(timeSec * 2.2) * 1.4;

  // === 2-BONE IK ARMS ===
  let backHandTarget: Vec2;
  let frontHandTarget: Vec2;

  if (holdingBasketUp) {
    backHandTarget = { x: x - 34, y: neckPos.y - 44 };
    frontHandTarget = { x: x + 34, y: neckPos.y - 44 };
  } else if (carryingBasket) {
    // Hold woven bamboo basket firmly at waist/chest height with both hands cradling underneath; dips smoothly on catch!
    const basketHandY = hipY - 8 + bendingDown * 28 + basketBounce * 6.5;
    backHandTarget = { x: x + facing * 24, y: basketHandY };
    frontHandTarget = { x: x + facing * 42, y: basketHandY };
  } else if (holdingMangoBothHands) {
    // Scene 7 & 8 beat 1: Cradles the harvested mango gently in BOTH hands at chest height!
    const cradleX = facingViewer ? hipX : hipX + facing * 22;
    const cradleY = neckPos.y + 18 - Math.sin(timeSec * 4.2) * 2.5;
    backHandTarget = { x: cradleX - 15, y: cradleY + 2 };
    frontHandTarget = { x: cradleX + 15, y: cradleY + 2 };
  } else if (hidingMangoBehindBack) {
    backHandTarget = { x: x - facing * 26, y: hipY - 2 };
    frontHandTarget = { x: x - facing * 18, y: hipY + 4 };
  } else if (handsNearCheeks) {
    // Adorable surprised reaction: both hands lifted gently near her cheeks!
    backHandTarget = { x: neckPos.x - 20, y: neckPos.y - 16 };
    frontHandTarget = { x: neckPos.x + 20, y: neckPos.y - 16 };
  } else if (facingViewer && wavingHand && holdingMangoUp) {
    frontHandTarget = { x: x + 35, y: neckPos.y - 44 - Math.sin(timeSec * 5) * 4 };
    backHandTarget = { x: x - 36 + Math.sin(timeSec * 12) * 11, y: neckPos.y - 34 };
  } else if (facingViewer && wavingHand) {
    frontHandTarget = { x: x + 36 + Math.sin(timeSec * 12) * 12, y: neckPos.y - 35 };
    backHandTarget = { x: x - 24, y: hipY + 4 };
  } else if (isClapping) {
    const clapGap = 4 + Math.abs(Math.sin(timeSec * 13.5)) * 16;
    const midX = facingViewer ? hipX : hipX + facing * 18;
    backHandTarget = { x: midX - clapGap * 0.5, y: neckPos.y + 18 };
    frontHandTarget = { x: midX + clapGap * 0.5, y: neckPos.y + 18 };
  } else if (holdingMangoUp) {
    frontHandTarget = { x: x + facing * 35, y: neckPos.y - 44 - Math.sin(timeSec * 5) * 4 };
    backHandTarget = wavingHand
      ? { x: x - facing * 34 + Math.sin(timeSec * 11) * 10, y: neckPos.y - 30 }
      : { x: x - facing * 24, y: neckPos.y - 16 };
  } else if (pointingUp && headLookTarget) {
    const pdx = headLookTarget.x - frontShoulder.x;
    const pdy = headLookTarget.y - frontShoulder.y;
    const plen = Math.hypot(pdx, pdy) || 1;
    frontHandTarget = { x: frontShoulder.x + (pdx / plen) * 48, y: frontShoulder.y + (pdy / plen) * 48 };
    backHandTarget = { x: hipX - facing * 18, y: hipY + 2 };
  } else if (pointingForward) {
    // Scene 2: Girl points enthusiastically toward the mango orchard on the right!
    frontHandTarget = { x: x + 46, y: neckPos.y - 8 + Math.sin(timeSec * 6.5) * 3 };
    backHandTarget = { x: x - 16, y: neckPos.y + 16 };
  } else if (bendingDown > 0.05) {
    frontHandTarget = { x: x + facing * 30, y: GROUND_Y - 30 };
    backHandTarget = { x: x + facing * 14, y: GROUND_Y - 34 };
  } else if (holdingStraps) {
    // Scene 2 start: Standing patiently holding both pink backpack shoulder straps!
    backHandTarget = { x: neckPos.x - 13, y: neckPos.y + 20 };
    frontHandTarget = { x: neckPos.x + 13, y: neckPos.y + 20 };
  } else if (yOffset > 2) {
    backHandTarget = { x: x - 30, y: neckPos.y - 34 };
    frontHandTarget = { x: x + 32, y: neckPos.y - 36 };
  } else if (wavingHand) {
    frontHandTarget = { x: x + facing * 36 + Math.sin(timeSec * 11.5) * 11, y: neckPos.y - 32 };
    backHandTarget = { x: x - facing * 18, y: hipY + 8 };
  } else if (isRunning || isSkipping) {
    const swing = -Math.sin(walkCycle) * (isSkipping ? 34 : 30);
    const arcLiftB = Math.max(0, -Math.sin(walkCycle)) * (isSkipping ? 20 : 16);
    const arcLiftF = Math.max(0, Math.sin(walkCycle)) * (isSkipping ? 20 : 16);
    backHandTarget = { x: hipX - swing, y: hipY - 5 - arcLiftB };
    frontHandTarget = { x: hipX + swing, y: hipY - 5 - arcLiftF };
  } else if (isWalking) {
    const swing = -Math.sin(walkCycle) * 24;
    backHandTarget = { x: hipX - swing, y: hipY + 5 - Math.abs(Math.sin(walkCycle)) * 6 };
    frontHandTarget = { x: hipX + swing, y: hipY + 5 - Math.abs(Math.sin(walkCycle)) * 6 };
  } else {
    const swayF = Math.sin(timeSec * 2.6 + 0.5) * 4.5;
    const swayB = Math.cos(timeSec * 2.4 + 0.5) * 4.2;
    backHandTarget = { x: x - facing * 19 - swayB, y: hipY + 7 + Math.cos(timeSec * 2.8) * 2.8 };
    frontHandTarget = { x: x + facing * 20 + swayF, y: hipY + 5 + Math.sin(timeSec * 3.0) * 3.0 };
  }

  const backArm = solveTwoBoneIK(
    backShoulder,
    backHandTarget,
    28,
    27,
    getNaturalElbowSign(backShoulder, backHandTarget, facing)
  );
  const frontArm = solveTwoBoneIK(
    frontShoulder,
    frontHandTarget,
    28,
    27,
    getNaturalElbowSign(frontShoulder, frontHandTarget, facing)
  );
  const wristLagB = isMoving ? Math.cos(walkCycle - 0.5) * 15 : Math.sin(timeSec * 3.2 - 0.4) * 6;
  const wristLagF = wavingHand
    ? Math.cos(timeSec * 12 - 0.45) * 20
    : isMoving
      ? -Math.cos(walkCycle - 0.5) * 15
      : Math.cos(timeSec * 3.0 - 0.4) * 6;
  const backForearmDeg = backArm.lowerDeg + (carryingBasket || holdingBasketUp || holdingMangoBothHands || holdingStraps ? 0 : wristLagB);
  const frontForearmDeg = frontArm.lowerDeg + (carryingBasket || holdingBasketUp || holdingMangoBothHands || holdingStraps ? 0 : wristLagF);
  const girlBackHandPose: 'relaxed' | 'open' | 'point' | 'grip' =
    carryingBasket || holdingBasketUp || holdingMangoBothHands || holdingStraps
      ? 'grip'
      : handsNearCheeks || isClapping || (facingViewer && wavingHand)
        ? 'open'
        : 'relaxed';
  const girlFrontHandPose: 'relaxed' | 'open' | 'point' | 'grip' =
    carryingBasket || holdingBasketUp || holdingMangoBothHands || holdingMangoUp || holdingStraps
      ? 'grip'
      : pointingUp || pointingForward
        ? 'point'
        : handsNearCheeks || isClapping || wavingHand
          ? 'open'
          : 'relaxed';

  // === MULTI-PART ARTICULATED LIVE2D / SPINE2D 3D PIXAR CHIBI PUPPET RIG (100% faithful to reference artwork!) ===
  if (!spriteError && !customAvatarUrl) {
    const useLaughHead =
      expression === 'laughing' ||
      holdingBasketUp ||
      yOffset > 8 ||
      (facingViewer && wavingHand);

    // Girl's native rig sprites face LEFT (-1), so flipX = 1 when facing LEFT (-1) or viewer, -1 when facing RIGHT (+1)
    const rigFlipX: 1 | -1 = facingViewer ? 1 : (-facing as 1 | -1);
    const visualFacing: 1 | -1 = facingViewer ? -1 : facing;
    const girlHeadHref = useLaughHead ? '/assets/rig/girl_head_laugh.png' : '/assets/rig/girl_head_open.png';

    // Rhythmic lively gentle body bounce ("thân người nhún nhẹ theo nhịp") + planted zero-slide stance!
    const rhythmicPulse = !isMoving && yOffset === 0 ? Math.abs(Math.sin(timeSec * 2.9 + 0.6)) * 2.6 : 0;
    const rigWaistX = x + idleSway * 2.4;
    const waistDrop = bendingDown * 18 + basketBounce * 5;
    const rigWaistY = GROUND_Y - 96 - strideBob - yOffset + idleBob + rhythmicPulse + waistDrop;

    // Independent torso lean
    let rigTorsoLean = idleSway * 2.8;
    if (bendingDown > 0.05) rigTorsoLean = visualFacing * bendingDown * 27;
    else if (carryingBasket && !isMoving) rigTorsoLean = visualFacing * (5.2 + basketBounce * 3.2) + idleSway * 1.6;
    else if (isRunning) rigTorsoLean = visualFacing * (12.5 + Math.sin(walkCycle * 2) * 2.4);
    else if (isSkipping) rigTorsoLean = visualFacing * (8.5 + Math.sin(walkCycle) * 3.8);
    else if (isWalking) rigTorsoLean = visualFacing * (5.0 + Math.sin(walkCycle * 2) * 1.6);
    else if (holdingMangoBothHands || holdingMangoUp || holdingBasketUp || isClapping || facingViewer) {
      rigTorsoLean = Math.sin(timeSec * 4.8) * 3.8;
    }

    const rigTorsoRad = (rigTorsoLean * Math.PI) / 180;
    const cosT = Math.cos(rigTorsoRad);
    const sinT = Math.sin(rigTorsoRad);
    const torsoToWorld = (lx: number, ly: number): Vec2 => ({
      x: rigWaistX + lx * rigFlipX * cosT - ly * sinT,
      y: rigWaistY + lx * rigFlipX * sinT + ly * cosT,
    });

    const rigBackShoulder = torsoToWorld(-19, -44 + shoulderRoll * 0.45);
    const rigFrontShoulder = torsoToWorld(19, -43 - shoulderRoll * 0.45);
    const rigNeckPos = torsoToWorld(-2, -52);

    // Independent head tilt: occasionally glances toward Boy, looks UP at tree, nods happily, tilts left/right!
    const idleCuriosityTilt = !isMoving && !headLookTarget ? Math.sin(timeSec * 1.55 + 0.8) * 6.5 : 0;
    const idleHappyNod = !isMoving && !headLookTarget ? Math.max(0, Math.sin(timeSec * 0.72) - 0.78) * 24 * Math.sin(timeSec * 11) : 0;
    let rigHeadTiltDeg =
      headTiltExtra +
      Math.sin(timeSec * 15) * nodAmount * 12 +
      idleCuriosityTilt +
      idleHappyNod +
      (animState === 'SURPRISE' || expression === 'surprised' ? -visualFacing * 6.5 : 0);

    if (facingViewer) {
      rigHeadTiltDeg += Math.sin(timeSec * 3.6 + 0.5) * 4.4;
    } else if (headLookTarget) {
      const hdx = headLookTarget.x - rigNeckPos.x;
      const hdy = headLookTarget.y - (rigNeckPos.y - 28);
      const angleUp = Math.atan2(-hdy, Math.abs(hdx) + 45);
      rigHeadTiltDeg += -visualFacing * clamp((angleUp * 180) / Math.PI, -10, 32) * 0.56;
    }

    // Independent 2-bone IK arms (ZERO clipping with golden mango or woven bamboo basket!)
    const basketWorldPos: Vec2 = {
      x: rigWaistX + visualFacing * 44,
      y: rigWaistY - 4 + bendingDown * 22 + basketBounce * 7,
    };
    const mangoAdmireRot = holdingMangoGlow
      ? Math.sin(timeSec * 28) * 6
      : Math.sin(timeSec * 3.6) * 14; // Gently rotates the mango side-to-side to admire it!
    const mangoAdmireCenter: Vec2 = {
      x: (facingViewer ? rigWaistX : rigWaistX + visualFacing * 32) + (holdingMangoGlow ? Math.sin(timeSec * 36) * 2.0 : 0),
      y: rigNeckPos.y + 14 - Math.sin(timeSec * 4.2) * 2.5 + (holdingMangoGlow ? Math.cos(timeSec * 30) * 1.2 : 0),
    };

    let rigBackHand: Vec2;
    let rigFrontHand: Vec2;

    if (holdingBasketUp) {
      rigBackHand = { x: rigWaistX - 34, y: rigNeckPos.y - 46 };
      rigFrontHand = { x: rigWaistX + 34, y: rigNeckPos.y - 46 };
    } else if (carryingBasket) {
      rigBackHand = { x: basketWorldPos.x - visualFacing * 18, y: basketWorldPos.y + 4 };
      rigFrontHand = { x: basketWorldPos.x + visualFacing * 14, y: basketWorldPos.y + 6 };
    } else if (holdingMangoBothHands) {
      // Cradles the golden mango cleanly in BOTH hands at chest height with gentle admiring wrist tilt!
      const tiltShift = Math.sin(timeSec * 3.6) * 3.2;
      rigBackHand = { x: mangoAdmireCenter.x - 16, y: mangoAdmireCenter.y + 5 + tiltShift };
      rigFrontHand = { x: mangoAdmireCenter.x + 16, y: mangoAdmireCenter.y + 5 - tiltShift };
    } else if (hidingMangoBehindBack) {
      rigBackHand = { x: rigWaistX - visualFacing * 26, y: rigWaistY - 4 };
      rigFrontHand = { x: rigWaistX - visualFacing * 18, y: rigWaistY + 2 };
    } else if (handsNearCheeks) {
      rigBackHand = { x: rigNeckPos.x - 22, y: rigNeckPos.y - 16 };
      rigFrontHand = { x: rigNeckPos.x + 22, y: rigNeckPos.y - 16 };
    } else if (facingViewer && wavingHand && holdingMangoUp) {
      rigFrontHand = { x: rigWaistX + 38, y: rigNeckPos.y - 44 - Math.sin(timeSec * 5) * 4 };
      rigBackHand = { x: rigWaistX - 40 + Math.sin(timeSec * 12) * 12, y: rigNeckPos.y - 36 };
    } else if (facingViewer && wavingHand) {
      rigFrontHand = { x: rigWaistX + 38 + Math.sin(timeSec * 12) * 12, y: rigNeckPos.y - 38 };
      rigBackHand = torsoToWorld(-22, -2);
    } else if (isClapping) {
      // Crisp double-clap rhythm right in front of her chest!
      const clapWave = Math.abs(Math.sin(timeSec * 11.5));
      const clapGap = 3 + clapWave * 19;
      const midX = facingViewer ? rigWaistX : rigWaistX + visualFacing * 24;
      rigBackHand = { x: midX - clapGap * 0.52, y: rigNeckPos.y + 18 };
      rigFrontHand = { x: midX + clapGap * 0.52, y: rigNeckPos.y + 18 };
    } else if (holdingMangoUp) {
      rigFrontHand = { x: rigWaistX + visualFacing * 36, y: rigNeckPos.y - 42 - Math.sin(timeSec * 5) * 4 };
      rigBackHand = wavingHand
        ? { x: rigWaistX - visualFacing * 36 + Math.sin(timeSec * 11) * 11, y: rigNeckPos.y - 32 }
        : torsoToWorld(-22, -8);
    } else if (pointingUp && headLookTarget) {
      const pdx = headLookTarget.x - rigFrontShoulder.x;
      const pdy = headLookTarget.y - rigFrontShoulder.y;
      const plen = Math.hypot(pdx, pdy) || 1;
      rigFrontHand = { x: rigFrontShoulder.x + (pdx / plen) * 48, y: rigFrontShoulder.y + (pdy / plen) * 48 };
      rigBackHand = torsoToWorld(-20, 0);
    } else if (pointingForward) {
      rigFrontHand = { x: rigWaistX + visualFacing * 48, y: rigNeckPos.y - 8 + Math.sin(timeSec * 6.5) * 3 };
      rigBackHand = torsoToWorld(-20, 4);
    } else if (bendingDown > 0.05) {
      rigFrontHand = { x: rigWaistX + visualFacing * 32, y: GROUND_Y - 28 };
      rigBackHand = { x: rigWaistX + visualFacing * 16, y: GROUND_Y - 32 };
    } else if (holdingStraps) {
      rigBackHand = torsoToWorld(-14, -28);
      rigFrontHand = torsoToWorld(14, -28);
    } else if (yOffset > 4) {
      rigBackHand = { x: rigWaistX - 36, y: rigNeckPos.y - 36 };
      rigFrontHand = { x: rigWaistX + 38, y: rigNeckPos.y - 38 };
    } else if (wavingHand) {
      rigFrontHand = { x: rigWaistX + visualFacing * 38 + Math.sin(timeSec * 11.5) * 11, y: rigNeckPos.y - 34 };
      rigBackHand = torsoToWorld(-20, 0);
    } else if (isMoving) {
      const swing = -Math.sin(walkCycle) * (isSkipping ? 32 : isRunning ? 28 : 22);
      const liftB = Math.max(0, -Math.sin(walkCycle)) * (isSkipping ? 18 : 12);
      const liftF = Math.max(0, Math.sin(walkCycle)) * (isSkipping ? 18 : 12);
      rigBackHand = { x: rigWaistX - swing, y: rigWaistY - 4 - liftB };
      rigFrontHand = { x: rigWaistX + swing, y: rigWaistY - 4 - liftF };
    } else {
      const swayF = Math.sin(timeSec * 2.6 + 0.5) * 4.5;
      const swayB = Math.cos(timeSec * 2.4 + 0.5) * 4.2;
      rigBackHand = torsoToWorld(-24 - swayB * 0.5, -2 + Math.cos(timeSec * 2.8) * 3);
      rigFrontHand = torsoToWorld(24 + swayF * 0.5, -3 + Math.sin(timeSec * 3.0) * 3);
    }

    const smoothSpeed = isClapping || wavingHand ? 24 : carryingBasket || holdingMangoBothHands ? 20 : 15;
    const smoothBackHand = smoothVec2Step(girlBackSmoothRef, rigBackHand, timeSec, smoothSpeed);
    const smoothFrontHand = smoothVec2Step(girlFrontSmoothRef, rigFrontHand, timeSec, smoothSpeed);
    const rigBackArm = solveTwoBoneIK(
      rigBackShoulder,
      smoothBackHand,
      29,
      28,
      getNaturalElbowSign(rigBackShoulder, smoothBackHand, facingViewer ? -1 : visualFacing)
    );
    const rigFrontArm = solveTwoBoneIK(
      rigFrontShoulder,
      smoothFrontHand,
      29,
      28,
      getNaturalElbowSign(rigFrontShoulder, smoothFrontHand, facingViewer ? 1 : visualFacing)
    );
    const rigBackHandDeg = rigBackArm.lowerDeg + (carryingBasket || holdingBasketUp || holdingMangoBothHands ? 0 : wristLagB * 0.45);
    const rigFrontHandDeg = rigFrontArm.lowerDeg + (carryingBasket || holdingBasketUp || holdingMangoBothHands ? 0 : wristLagF * 0.45);

    // Zero-foot-slide planted legs when standing/catching/bending/clapping; lively stepping when moving!
    const legPlantedScaleY = clamp((GROUND_Y + 3 - (rigWaistY + 52)) / 42.6, 0.74, 1.12);
    const legStrideDeg = isSkipping ? 28 : isRunning ? 25 : isWalking ? 15 : 0;
    const legLRot = isMoving ? Math.sin(walkCycle) * legStrideDeg : yOffset > 4 ? -14 : 0;
    const legRRot = isMoving ? -Math.sin(walkCycle) * legStrideDeg : yOffset > 4 ? 14 : 0;
    const legLLift = isMoving ? Math.max(0, Math.cos(walkCycle)) * (isSkipping ? 18 : 10) : 0;
    const legRLift = isMoving ? Math.max(0, -Math.cos(walkCycle)) * (isSkipping ? 18 : 10) : 0;

    // Soft delayed secondary motion for braided pigtails & flared Ca Dong skirt!
    const braidSwing =
      (isRunning || isSkipping
        ? -visualFacing * (16 + Math.sin(walkCycle * 2 - 0.45) * 9)
        : Math.sin(timeSec * 3.1 - 0.5) * 5.2) +
      rigHeadTiltDeg * 0.35;
    const skirtRot = skirtSway * 0.72;
    const shadowScale = clamp(1 - (yOffset + strideBob * 0.55) / 260, 0.5, 1.04);
    const talkPulse = isTalking ? Math.abs(Math.sin(timeSec * 16)) : 0;
    const cheekGlowOpacity = useLaughHead || expression === 'excited' || holdingMangoBothHands ? 0.25 + Math.sin(timeSec * 4.8) * 0.06 : 0.14;

    return (
      <g style={{ pointerEvents: 'none' }}>
        <defs>
          <filter id="girl-rig-shadow" x="-16%" y="-10%" width="132%" height="124%">
            <feDropShadow dx="0" dy="4.5" stdDeviation="3.8" floodColor="#1E293B" floodOpacity="0.22" />
          </filter>
          <radialGradient id="girl-rig-skin-3d" cx="36%" cy="26%" r="74%">
            <stop offset="0%" stopColor="#FFF8F0" />
            <stop offset="44%" stopColor="#FFE2C8" />
            <stop offset="78%" stopColor="#F4BA92" />
            <stop offset="100%" stopColor="#D78E66" />
          </radialGradient>
          <linearGradient id="girl-rig-shirt-3d" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#FFFFFF" />
            <stop offset="68%" stopColor="#F1F5F9" />
            <stop offset="100%" stopColor="#CBD5E1" />
          </linearGradient>
        </defs>

        {/* Grounded ambient shadow */}
        <ellipse
          cx={x}
          cy={GROUND_Y + 4}
          rx={50 * shadowScale}
          ry={12 * shadowScale}
          fill="#1B3A14"
          opacity={0.31 * shadowScale}
        />

        {/* Agile dust puffs behind pink sneakers when running/skipping */}
        <ChibiRunningDustFx x={x} facing={facing} walkCycle={walkCycle} active={isRunning || isSkipping} />

        {/* Hiding golden mango behind back */}
        {hidingMangoBehindBack && targetMango && (
          <g transform={`translate(${rigWaistX - visualFacing * 44}, ${rigWaistY + 12}) scale(0.95) rotate(${visualFacing * -18})`}>
            <MangoFruitSvg variant={targetMango.colorVariant} uid={`ghide-sp-${targetMango.id}`} showStemAndLeaves={false} />
          </g>
        )}

        <g filter="url(#girl-rig-shadow)">
          {/* 1. INDEPENDENT PLANTED / STRIDING LEGS (Feet spaced naturally, ZERO sliding!) */}
          <g transform={`translate(${rigWaistX}, ${GROUND_Y + 3}) scale(${rigFlipX}, 1)`}>
            <g
              transform={
                isMoving || yOffset > 4
                  ? `translate(-16, ${-42 - yOffset - strideBob * 0.4}) rotate(${legLRot}) translate(16, ${42 - legLLift})`
                  : `scale(${1 + (1 - legPlantedScaleY) * 0.22}, ${legPlantedScaleY})`
              }
            >
              <image
                href="/assets/rig/girl_leg_l.png"
                x={-36.9}
                y={-40.5}
                width={36.9}
                height={40.5}
                onError={() => setSpriteError(true)}
              />
            </g>
            <g
              transform={
                isMoving || yOffset > 4
                  ? `translate(16, ${-44 - yOffset - strideBob * 0.4}) rotate(${legRRot}) translate(-16, ${44 - legRLift})`
                  : `scale(${1 + (1 - legPlantedScaleY) * 0.22}, ${legPlantedScaleY})`
              }
            >
              <image
                href="/assets/rig/girl_leg_r.png"
                x={0.7}
                y={-42.6}
                width={41.2}
                height={42.6}
                onError={() => setSpriteError(true)}
              />
            </g>
          </g>

          {/* 2. INDEPENDENT SWAYING PASTEL-PINK BACKPACK */}
          {wearingBackpack && (
            <g
              transform={`translate(${rigWaistX}, ${rigWaistY}) rotate(${rigTorsoLean + scarfTrail * 0.14}) scale(${rigFlipX}, 1) translate(0, ${backpackBounceY * 0.65})`}
            >
              <image
                href="/assets/rig/girl_backpack.png"
                x={20.6}
                y={-41.9}
                width={30.5}
                height={51.8}
                onError={() => setSpriteError(true)}
              />
            </g>
          )}

          {/* 3. INDEPENDENT BACK ARM (2-Bone IK — behind skirt/torso & behind held mango/basket!) */}
          <g>
            <CapsuleLimb3D
              a={rigBackArm.joint}
              b={rigBackArm.end}
              r1={5.9}
              r2={4.9}
              fill="#F3C09A"
              stroke="#B87A52"
              highlightOpacity={0.32}
            />
            <PuffySleeve3D
              shoulder={rigBackShoulder}
              elbow={rigBackArm.joint}
              radius={9.3}
              fill="url(#girl-rig-shirt-3d)"
              stroke="#94A3B8"
            />
            <ChibiHandSvg
              x={rigBackArm.end.x}
              y={rigBackArm.end.y}
              angleDeg={rigBackHandDeg}
              skinGradId="girl-rig-skin-3d"
              pose={girlBackHandPose}
              scale={1.08}
              flipY={shouldFlipHandY(rigBackHandDeg)}
            />
          </g>

          {/* 4. INDEPENDENT SWAYING FLARED CA DONG BROCADE SKIRT */}
          <g
            transform={`translate(${rigWaistX}, ${rigWaistY}) rotate(${rigTorsoLean * 0.35 + skirtRot}) scale(${rigFlipX * (1 + Math.abs(skirtRot) * 0.004)}, ${1 - Math.abs(skirtRot) * 0.003})`}
          >
            <image
              href="/assets/rig/girl_skirt.png"
              x={-48.3}
              y={-5}
              width={103.0}
              height={56.1}
              onError={() => setSpriteError(true)}
            />
          </g>

          {/* 5. INDEPENDENT BREATHING & LEANING TORSO (White shirt + Red Pioneer scarf + Ca Dong vest) */}
          <g
            transform={`translate(${rigWaistX}, ${rigWaistY}) rotate(${rigTorsoLean}) scale(${rigFlipX * bodyScaleX}, ${bodyScaleY})`}
          >
            <image
              href="/assets/rig/girl_torso.png"
              x={-29.1}
              y={-55.4}
              width={56.8}
              height={58.9}
              onError={() => setSpriteError(true)}
            />
            {/* Soft fluttering red Pioneer scarf tail micro-motion */}
            <path
              d={`M -4 -37 Q ${-12 + scarfTrail * 0.25} -26 ${-14 + scarfTrail * 0.34} -16 Q -8 -23 -3 -32 Z`}
              fill="#EF4444"
              opacity="0.72"
            />
            <path
              d={`M -1 -37 Q ${6 + scarfTrail * 0.28} -25 ${9 + scarfTrail * 0.36} -17 Q 4 -24 0 -32 Z`}
              fill="#DC2626"
              opacity="0.68"
            />
          </g>

          {/* 6. INDEPENDENT ARTICULATED 3D PIXAR HEAD + SWAYING BRAIDS + LIVING FACE OVERLAY */}
          <g
            transform={`translate(${rigNeckPos.x}, ${rigNeckPos.y}) rotate(${rigHeadTiltDeg}) scale(${rigFlipX * (1 + (useLaughHead ? Math.sin(timeSec * 12) * 0.015 : 0))}, ${1 - (useLaughHead ? Math.sin(timeSec * 12) * 0.015 : 0)})`}
          >
            {/* Left swaying braided pigtail with bright red ribbon bow */}
            <g transform={`translate(-34, -18) rotate(${braidSwing}) translate(34, 18)`}>
              <image
                href="/assets/rig/girl_braid_l.png"
                x={-61}
                y={-22}
                width={32.1}
                height={32.1}
                onError={() => setSpriteError(true)}
              />
            </g>
            {/* Right swaying braided pigtail with bright red ribbon bow */}
            <g transform={`translate(34, -22) rotate(${braidSwing * 0.88}) translate(-34, 22)`}>
              <image
                href="/assets/rig/girl_braid_r.png"
                x={30}
                y={-24}
                width={44.9}
                height={40.9}
                onError={() => setSpriteError(true)}
              />
            </g>

            {/* 3D Pixar Chibi Girl Head */}
            <image
              href={girlHeadHref}
              x={-36.5}
              y={useLaughHead ? -77.4 : -81.0}
              width={useLaughHead ? 89.1 : 92.7}
              height={useLaughHead ? 79.6 : 83.2}
              onError={() => setSpriteError(true)}
            />

            {/* Soft warm rosy cheek life-pulse */}
            <ellipse cx="-24" cy="-21" rx="7.2" ry="4.0" fill="#FB7185" opacity={cheekGlowOpacity} />
            <ellipse cx="14" cy="-19" rx="8.0" ry="4.4" fill="#FB7185" opacity={cheekGlowOpacity} />

            {/* Dynamic Pixar-matched expression micro-animations on open-eyed head */}
            {!useLaughHead && (
              <g>
                {/* Sparkling admiring eye glint tracking the mango / pole / Boy */}
                {!isBlinking && (
                  <g opacity={expression === 'surprised' || holdingMangoBothHands ? 0.96 : 0.74}>
                    <circle
                      cx={-20.0 + clamp(-eyeLookX * 0.22, -1.4, 1.4)}
                      cy={-34.0 + clamp(eyeLookY * 0.24, -1.5, 1.4)}
                      r={expression === 'surprised' || holdingMangoBothHands ? 2.4 : 1.6}
                      fill="#FFFFFF"
                    />
                    <circle
                      cx={8.4 + clamp(-eyeLookX * 0.24, -1.5, 1.5)}
                      cy={-30.5 + clamp(eyeLookY * 0.24, -1.5, 1.4)}
                      r={expression === 'surprised' || holdingMangoBothHands ? 2.6 : 1.8}
                      fill="#FFFFFF"
                    />
                  </g>
                )}

                {/* Surprised lifted eyebrows when basket fills up or magic mango glows! */}
                {expression === 'surprised' && (
                  <g fill="none" stroke="#2D160B" strokeWidth="2.3" strokeLinecap="round" opacity="0.88">
                    <path d="M -27 -46 Q -20 -51 -13 -45" />
                    <path d="M 1 -43 Q 9 -49 18 -43" />
                  </g>
                )}

                {/* Natural soft skin-toned blinking eyelids */}
                {isBlinking && (
                  <g>
                    <ellipse cx="-19.7" cy="-32.1" rx="7.5" ry="8.5" fill="#FCD3B4" />
                    <path d="M -26.5 -32.0 Q -19.7 -28.0 -12.6 -32.2" fill="none" stroke="#2D160B" strokeWidth="2.4" strokeLinecap="round" />
                    <ellipse cx="8.8" cy="-28.5" rx="9.0" ry="8.6" fill="#FCD3B4" />
                    <path d="M 0.2 -28.4 Q 8.8 -24.4 17.2 -28.6" fill="none" stroke="#2D160B" strokeWidth="2.5" strokeLinecap="round" />
                  </g>
                )}

                {/* Subtle talking mouth cadence synced with speech */}
                {isTalking && (
                  <ellipse
                    cx="-8.8"
                    cy="-12.8"
                    rx={5.0 + talkPulse * 2.3}
                    ry={2.2 + talkPulse * 3.1}
                    fill="#991B1B"
                    opacity={0.44 + talkPulse * 0.4}
                  />
                )}
              </g>
            )}
          </g>

          {/* 7. PROPS (Woven Bamboo Basket OR Golden Mango — layered cleanly BETWEEN Back Arm and Front Arm!) */}
          {carryingBasket && (
            <g
              transform={`translate(${basketWorldPos.x}, ${basketWorldPos.y}) scale(${1 + basketBounce * 0.14}, ${1 - basketBounce * 0.14})`}
            >
              <BambooBasketSvg pickedRecords={pickedRecords} scale={0.86} uidPrefix="gcarry-sp" />
            </g>
          )}

          {holdingBasketUp && (
            <g transform={`translate(${rigWaistX}, ${rigNeckPos.y - 46})`}>
              <BambooBasketSvg pickedRecords={pickedRecords} scale={0.96} uidPrefix="gvic-sp" />
            </g>
          )}

          {holdingMangoBothHands && targetMango && (
            <g
              transform={`translate(${mangoAdmireCenter.x}, ${mangoAdmireCenter.y - 6}) scale(${holdingMangoGlow ? 1.28 + Math.sin(timeSec * 14) * 0.04 : 1.22}) rotate(${mangoAdmireRot})`}
            >
              <MangoFruitSvg
                variant={targetMango.colorVariant}
                uid={`gboth-sp-${targetMango.id}`}
                studentName={targetMango.studentName}
                isPicked={true}
                highlight={!holdingMangoGlow}
                magicGlow={holdingMangoGlow}
              />
              {holdingMangoGlow && (
                <g>
                  <SparkleStar cx={Math.cos(timeSec * 4.5) * 34} cy={Math.sin(timeSec * 4.5) * 28 - 4} r={6.2} fill="#FDE047" />
                  <SparkleStar cx={Math.cos(timeSec * 4.5 + 2.1) * 36} cy={Math.sin(timeSec * 4.5 + 2.1) * 26 - 4} r={5.4} fill="#FEF08A" />
                  <SparkleStar cx={Math.cos(timeSec * 4.5 + 4.2) * 32} cy={Math.sin(timeSec * 4.5 + 4.2) * 30 - 4} r={4.8} fill="#FFFFFF" />
                </g>
              )}
            </g>
          )}

          {holdingMangoUp && !holdingMangoBothHands && targetMango && (
            <g
              transform={`translate(${rigFrontArm.end.x + (facingViewer ? 5 : visualFacing * 5)}, ${rigFrontArm.end.y - 22}) scale(1.22) rotate(${visualFacing * -10})`}
            >
              <MangoFruitSvg
                variant={targetMango.colorVariant}
                uid={`gheld-sp-${targetMango.id}`}
                studentName={targetMango.studentName}
                isPicked={true}
                highlight={!holdingMangoGlow}
                magicGlow={holdingMangoGlow}
              />
            </g>
          )}

          {/* 8. INDEPENDENT FRONT ARM (2-Bone IK — cleanly wraps front of mango/basket, claps, or waves!) */}
          <g>
            <CapsuleLimb3D
              a={rigFrontArm.joint}
              b={rigFrontArm.end}
              r1={6.1}
              r2={5.1}
              fill="#F9CAA4"
              stroke="#BD7F56"
              highlightOpacity={0.38}
            />
            <PuffySleeve3D
              shoulder={rigFrontShoulder}
              elbow={rigFrontArm.joint}
              radius={9.6}
              fill="url(#girl-rig-shirt-3d)"
              stroke="#94A3B8"
            />
            <ChibiHandSvg
              x={rigFrontArm.end.x}
              y={rigFrontArm.end.y}
              angleDeg={rigFrontHandDeg}
              skinGradId="girl-rig-skin-3d"
              pose={girlFrontHandPose}
              scale={1.12}
              flipY={shouldFlipHandY(rigFrontHandDeg)}
            />
          </g>
        </g>

        {/* Dynamic anime-chibi emotion icon VFX beside Girl's head */}
        <g transform={`translate(${rigNeckPos.x}, ${rigNeckPos.y - 48})`}>
          <ChibiEmotionFx expression={expression} timeSec={timeSec} facing={visualFacing} />
        </g>

        {/* Playful sparkles when clapping, skipping joyfully, or waving congratulations */}
        {(isClapping || isSkipping || (facingViewer && wavingHand)) && (
          <g transform={`translate(${rigNeckPos.x}, ${rigNeckPos.y - 84})`}>
            <SparkleStar cx={-54} cy={Math.cos(timeSec * 7.5) * 5} r={6.5} fill="#F472B6" />
            <SparkleStar cx={54} cy={Math.sin(timeSec * 8) * 5 - 3} r={6} fill="#FACC15" />
            <SparkleStar cx={0} cy={-22 + Math.cos(timeSec * 8.5) * 4} r={5} fill="#FFFBEB" />
          </g>
        )}

        {speechText && (
          <ChibiSpeechBubble
            text={speechText}
            anchorX={x}
            anchorY={rigNeckPos.y - 114}
            borderColor="#BE185D"
            textColor="#831843"
          />
        )}
      </g>
    );
  }

  return (
    <g style={{ pointerEvents: 'none' }}>
      <defs>
        {/* Warm peachy 3D subsurface-scattering Chibi skin shading & soft 3D facial drop shadow */}
        <filter id="girl-face-3d-shadow" x="-18%" y="-18%" width="136%" height="140%">
          <feDropShadow dx="0" dy="2.6" stdDeviation="2.6" floodColor="#612B16" floodOpacity="0.21" />
        </filter>
        <filter id="girl-soft-blur" x="-25%" y="-25%" width="150%" height="150%">
          <feGaussianBlur stdDeviation="1.9" />
        </filter>
        <radialGradient id="girl-skin-3d" cx="36%" cy="26%" r="74%">
          <stop offset="0%" stopColor="#FFF8F0" />
          <stop offset="42%" stopColor="#FFE2C8" />
          <stop offset="76%" stopColor="#F4BA92" />
          <stop offset="100%" stopColor="#D78E66" />
        </radialGradient>
        <radialGradient id="girl-face-ao-3d" cx="42%" cy="38%" r="64%">
          <stop offset="62%" stopColor="#C46E44" stopOpacity="0" />
          <stop offset="88%" stopColor="#B8623A" stopOpacity="0.17" />
          <stop offset="100%" stopColor="#9C4E2C" stopOpacity="0.3" />
        </radialGradient>
        <radialGradient id="girl-cheek-dome-3d" cx="50%" cy="45%" r="52%">
          <stop offset="0%" stopColor="#FFF9F3" stopOpacity="0.65" />
          <stop offset="100%" stopColor="#FFE5CE" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="girl-hair-3d" x1="18%" y1="0%" x2="82%" y2="100%">
          <stop offset="0%" stopColor="#522F1E" />
          <stop offset="48%" stopColor="#2A160D" />
          <stop offset="100%" stopColor="#140A05" />
        </linearGradient>
        <linearGradient id="girl-shirt-3d" x1="15%" y1="0%" x2="90%" y2="100%">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="72%" stopColor="#F8FAFC" />
          <stop offset="100%" stopColor="#E2E8F0" />
        </linearGradient>
        <linearGradient id="girl-backpack-pink" x1="10%" y1="0%" x2="90%" y2="100%">
          <stop offset="0%" stopColor="#FBCFE8" />
          <stop offset="50%" stopColor="#F472B6" />
          <stop offset="100%" stopColor="#DB2777" />
        </linearGradient>
        <linearGradient id="girl-cadong-black" x1="10%" y1="0%" x2="90%" y2="100%">
          <stop offset="0%" stopColor="#2B2B30" />
          <stop offset="52%" stopColor="#16161A" />
          <stop offset="100%" stopColor="#09090C" />
        </linearGradient>
      </defs>

      {/* Soft ambient grass contact shadow */}
      <ellipse
        cx={x}
        cy={GROUND_Y + 6}
        rx={clamp(37 - yOffset * 0.28, 22, 41)}
        ry={10.5}
        fill="rgba(18, 52, 16, 0.27)"
      />

      {/* Agile running/skipping dust puff trail behind sneakers */}
      <ChibiRunningDustFx x={x} facing={facing} walkCycle={walkCycle} active={isRunning || isSkipping} />

      {/* Elastic squash-and-stretch rig group anchored at ground contact */}
      <g
        transform={`translate(${x}, ${GROUND_Y}) scale(${bodyScaleX}, ${bodyScaleY}) translate(${-x}, ${-GROUND_Y})`}
      >
        {/* Cute pastel-pink chibi school backpack (matching image_5b1551ec.png) */}
        {wearingBackpack && !facingViewer && (
          <g
            transform={`translate(${hipX - facing * 18}, ${hipY - 25 + backpackBounceY}) rotate(${torsoLean - facing * (isRunning ? 9 : 4)})`}
          >
            <rect x="-14.5" y="-21" width="29" height="37" rx="13" fill="url(#girl-backpack-pink)" stroke="#BE185D" strokeWidth="1.75" />
            <path d="M -9 -17 Q 0 -21 9 -17" fill="none" stroke="rgba(255,241,247,0.82)" strokeWidth="2.6" strokeLinecap="round" />
            <rect x="-10" y="-4" width="20" height="14" rx="6" fill="#FBCFE8" stroke="#DB2777" strokeWidth="1.25" />
            <line x1="-7" y1="0" x2="7" y2="0" stroke="#BE185D" strokeWidth="1.05" strokeLinecap="round" />
          </g>
        )}

        {/* Hidden mango behind back during Hide-Mango Gag */}
        {hidingMangoBehindBack && targetMango && (
          <g transform={`translate(${x - facing * 30}, ${hipY - 4}) scale(0.75) rotate(${facing * -18})`}>
            <MangoFruitSvg variant={targetMango.colorVariant} uid={`hide-${targetMango.id}`} />
          </g>
        )}

        {/* Back leg: 3D tapered leg & cuffed white sock + white-and-pastel-pink sneaker */}
        <g>
          <CapsuleLimb3D a={backHip} b={backLeg.joint} r1={6.8} r2={5.8} fill="#F4BE96" stroke="#BD7F56" highlightOpacity={0.3} />
          <CapsuleLimb3D a={backLeg.joint} b={{ x: backLeg.end.x, y: backLeg.end.y - 6 }} r1={6.1} r2={5.4} fill="#F8FAFC" stroke="#94A3B8" highlightOpacity={0.5} />
          <g transform={`translate(${backLeg.end.x}, ${backLeg.end.y - 5}) scale(${facingViewer ? -1 : facing}, 1) rotate(${backFootPitch})`}>
            <path d="M -8.5 -3.5 L 9.5 -3.5 C 16.5 -3.5, 19.5 2.5, 17.5 7.5 L -9 7.5 Z" fill="#FFFFFF" stroke="#94A3B8" strokeWidth="1.35" />
            <path d="M -5.5 0.5 L 6.5 0.5 L 9 5 L -6.5 5 Z" fill="#F48FB1" />
            <path d="M 1 -2.2 L 6.5 -2.2 M 2 0 L 7.8 0" stroke="#F472B6" strokeWidth="1.4" strokeLinecap="round" />
            <rect x="-9.2" y="4.8" width="27.2" height="3.8" rx="1.9" fill="#FFFFFF" stroke="#CBD5E1" strokeWidth="0.9" />
          </g>
        </g>

        {/* Back arm: 3D tapered forearm + puffy blouse sleeve + articulated Chibi hand */}
        <g>
          <CapsuleLimb3D a={backArm.joint} b={backArm.end} r1={5.3} r2={4.5} fill="#F6C49E" stroke="#BD7F56" highlightOpacity={0.32} />
          <PuffySleeve3D shoulder={backShoulder} elbow={backArm.joint} radius={8.2} fill="#F1F5F9" stroke="#94A3B8" />
          <ChibiHandSvg x={backArm.end.x} y={backArm.end.y} angleDeg={backForearmDeg} skinGradId="girl-skin-3d" pose={girlBackHandPose} scale={0.98} flipY={shouldFlipHandY(backForearmDeg)} />
        </g>

        {/* Front leg: 3D tapered leg & cuffed white sock + white-and-pastel-pink sneaker */}
        <g>
          <CapsuleLimb3D a={frontHip} b={frontLeg.joint} r1={7.0} r2={6.0} fill="#F9CAA4" stroke="#BD7F56" highlightOpacity={0.35} />
          <CapsuleLimb3D a={frontLeg.joint} b={{ x: frontLeg.end.x, y: frontLeg.end.y - 6 }} r1={6.3} r2={5.6} fill="#FFFFFF" stroke="#94A3B8" highlightOpacity={0.6} />
          <g transform={`translate(${frontLeg.end.x}, ${frontLeg.end.y - 5}) scale(${facingViewer ? 1 : facing}, 1) rotate(${frontFootPitch})`}>
            <path d="M -8.5 -3.5 L 10 -3.5 C 18 -3.5, 21 2.5, 18.5 7.5 L -9 7.5 Z" fill="#FFFFFF" stroke="#64748B" strokeWidth="1.4" />
            <path d="M -5.5 0.5 L 7 0.5 L 9.8 5 L -6.5 5 Z" fill="#F48FB1" />
            <path d="M 1 -2.2 L 7 -2.2 M 2 0 L 8.2 0" stroke="#EC4899" strokeWidth="1.5" strokeLinecap="round" />
            <ellipse cx="13" cy="1.2" rx="2.6" ry="1.1" fill="rgba(255,255,255,0.9)" />
            <rect x="-9.2" y="4.8" width="28.2" height="3.8" rx="1.9" fill="#FFFFFF" stroke="#CBD5E1" strokeWidth="0.9" />
          </g>
        </g>

        {/* Torso: Crisp White Blouse + Black Ca Dong Brocade Vest + Red Scarf + Black Ca Dong Diamond Brocade Skirt (matching image_5b1551ec.png!) */}
        <g transform={`translate(${hipX}, ${hipY}) rotate(${torsoLean})`}>
          <rect x="-21" y="-49" width="42" height="45" rx="17" fill="url(#girl-shirt-3d)" stroke="#CBD5E1" strokeWidth="1.8" />

          {/* Matching Black Ca Dong brocade vest over blouse */}
          <path d="M -20.5 -43 L -9.5 -46 L -4 -31 L -4 -7 L -21 -7 Z" fill="url(#girl-cadong-black)" stroke="#09090B" strokeWidth="1.25" />
          <path d="M 20.5 -43 L 9.5 -46 L 4 -31 L 4 -7 L 21 -7 Z" fill="url(#girl-cadong-black)" stroke="#09090B" strokeWidth="1.25" />
          <path d="M -9 -45 L -4.2 -31 L -4.2 -8" fill="none" stroke="#DC2626" strokeWidth="2.2" />
          <path d="M 9 -45 L 4.2 -31 L 4.2 -8" fill="none" stroke="#DC2626" strokeWidth="2.2" />
          <line x1="-5.2" y1="-30" x2="-5.2" y2="-9" stroke="#FFFBEB" strokeWidth="0.85" strokeDasharray="1.8 1.6" />
          <line x1="5.2" y1="-30" x2="5.2" y2="-9" stroke="#FFFBEB" strokeWidth="0.85" strokeDasharray="1.8 1.6" />
          <polygon points="-12.5,-19 -9,-15.5 -12.5,-12 -16,-15.5" fill="#DC2626" stroke="#FFFFFF" strokeWidth="0.95" />
          <polygon points="12.5,-19 16,-15.5 12.5,-12 9,-15.5" fill="#DC2626" stroke="#FFFFFF" strokeWidth="0.95" />

          {/* Crisp white shirt collar */}
          <path d="M -13 -48 L -3 -39 L -14 -41 Z" fill="#FFFFFF" stroke="#94A3B8" strokeWidth="1.2" />
          <path d="M 13 -48 L 3 -39 L 14 -41 Z" fill="#FFFFFF" stroke="#94A3B8" strokeWidth="1.2" />

          {/* Pastel-pink backpack straps */}
          {wearingBackpack && (
            <>
              <rect x="-15.5" y="-47" width="4.8" height="32" rx="2.2" fill="#F472B6" stroke="#BE185D" strokeWidth="0.65" opacity="0.95" />
              <rect x="10.7" y="-47" width="4.8" height="32" rx="2.2" fill="#F472B6" stroke="#BE185D" strokeWidth="0.65" opacity="0.95" />
            </>
          )}

          {/* Flared Black Ca Dong Traditional Brocade Skirt with Red Bands & White-Red-Yellow Diamond Motifs (matching image_5b1551ec.png) */}
          <g>
            <path
              d={`M -21 -8 L 21 -8 L ${32.5 + skirtSway} 37 Q ${skirtSway * 0.6} 44 ${-32.5 + skirtSway} 37 Z`}
              fill="url(#girl-cadong-black)"
              stroke="#09090B"
              strokeWidth="1.6"
              strokeLinejoin="round"
            />
            {/* Upper curved crimson-red brocade waistband stripe with crisp white-dotted trim */}
            <path
              d={`M ${-22.5 + skirtSway * 0.14} -1.5 Q ${skirtSway * 0.16} 3.2 ${22.5 + skirtSway * 0.14} -1.5 L ${24.2 + skirtSway * 0.25} 5.2 Q ${skirtSway * 0.24} 10.2 ${-24.2 + skirtSway * 0.25} 5.2 Z`}
              fill="#DC2626"
            />
            <path d={`M ${-22.4 + skirtSway * 0.15} -0.5 Q ${skirtSway * 0.16} 4.2 ${22.4 + skirtSway * 0.15} -0.5`} fill="none" stroke="#FFFFFF" strokeWidth="1.05" strokeDasharray="2.2 1.8" />
            <path d={`M ${-23.8 + skirtSway * 0.24} 4.4 Q ${skirtSway * 0.23} 9.2 ${23.8 + skirtSway * 0.24} 4.4`} fill="none" stroke="#FDE047" strokeWidth="1.15" />

            {/* Bold Ca Dong geometric diamond embroidery motifs encircling the black skirt */}
            {[-17, 0, 17].map((dx, idx) => {
              const mx = dx + skirtSway * 0.62;
              const my = idx === 1 ? 20.5 : 18.8;
              return (
                <g key={dx} transform={`translate(${mx}, ${my})`}>
                  <polygon points="0,-7.2 7.8,0 0,7.2 -7.8,0" fill="#DC2626" stroke="#FFFFFF" strokeWidth="1.5" />
                  <polygon points="0,-4.0 4.4,0 0,4.0 -4.4,0" fill="#18181B" stroke="#FDE047" strokeWidth="1.05" />
                  <polygon points="0,-1.8 2.0,0 0,1.8 -2.0,0" fill={idx === 1 ? '#22C55E' : '#FDE047'} />
                </g>
              );
            })}
            {/* Lower curved red & white Ca Dong brocade hem border */}
            <path d={`M ${-29.8 + skirtSway * 0.88} 30.8 Q ${skirtSway * 0.56} 36.8 ${29.8 + skirtSway * 0.88} 30.8`} fill="none" stroke="#DC2626" strokeWidth="3.2" />
            <path d={`M ${-30.8 + skirtSway * 0.94} 34.4 Q ${skirtSway * 0.6} 40.4 ${30.8 + skirtSway * 0.94} 34.4`} fill="none" stroke="#FFFFFF" strokeWidth="1.35" strokeDasharray="2.6 2.0" />
          </g>

          {/* Silky Red Pioneer Scarf */}
          <path d="M -16 -46 Q 0 -34 16 -46 L 12 -36 Q 0 -29 -12 -36 Z" fill="#E11D2E" stroke="#991B1B" strokeWidth="1.35" />
          <path
            d={`M -1 -33 Q ${scarfTrail * 0.5 - 5} -19 ${scarfTrail - 8} -7 L ${scarfTrail - 1} -9 Q ${scarfTrail * 0.4 - 1} -20 2 -33 Z`}
            fill="#DC2626"
            stroke="#991B1B"
            strokeWidth="1.15"
          />
          <path
            d={`M 1 -33 Q ${scarfTrail * 0.5 + 6} -18 ${scarfTrail + 8} -5 L ${scarfTrail + 1} -8 Q ${scarfTrail * 0.4 + 1} -20 -1 -33 Z`}
            fill="#EF4444"
            stroke="#991B1B"
            strokeWidth="1.15"
          />
          <rect x="-4.2" y="-37" width="8.4" height="7" rx="3" fill="#B91C1C" stroke="#7F1D1D" strokeWidth="1.15" />
          <line x1="-2" y1="-35.2" x2="2" y2="-35.2" stroke="rgba(255,220,220,0.6)" strokeWidth="1.3" strokeLinecap="round" />
        </g>

        {/* SUPER-CUTE CHIBI HEAD (oversized kawaii scale 1.33 + bouncy high twin-tails + daisy clip + emotion VFX) */}
        {(() => {
          const girlFaceRig = computeFacialMuscleRig(expression, isTalking, timeSec, facing, true);
          return (
            <g transform={`translate(${neckPos.x}, ${neckPos.y}) rotate(${headTiltDeg}) scale(1.33)`}>
              <rect x="-6.0" y="-9" width="12.0" height="13" rx="5.5" fill="#F0BC94" />
              <ellipse cx="0" cy={-1.2 + girlFaceRig.jawDrop * 0.35} rx="7.2" ry="2.6" fill="rgba(168, 92, 54, 0.32)" />

              {customAvatarUrl ? (
                <g transform="translate(0, -36)">
                  <defs>
                    <clipPath id="girl-custom-clip">
                      <circle cx="0" cy="0" r="34" />
                    </clipPath>
                  </defs>
                  <circle cx="0" cy="0" r="36" fill="#FFFFFF" stroke="#E11D48" strokeWidth="3" />
                  <image
                    href={customAvatarUrl}
                    x="-34"
                    y="-34"
                    width="68"
                    height="68"
                    preserveAspectRatio="xMidYMid slice"
                    clipPath="url(#girl-custom-clip)"
                  />
                </g>
              ) : (
                <g>
                  {/* Two adorable chunky braided pigtails tied with bright RED ribbon bows (matching image_5b1551ec.png!) */}
                  {[-1, 1].map((side) => (
                    <g key={side} transform={`translate(${side * 34}, -18) rotate(${hairSwing * 1.15 + side * 12})`}>
                      {/* Chunky overlapping 3D braid segments */}
                      <ellipse cx={side * 2} cy="4" rx="7.8" ry="6.8" fill="url(#girl-hair-3d)" stroke="#140A05" strokeWidth="1.25" />
                      <ellipse cx={side * 5.2} cy="13.5" rx="7.5" ry="6.5" fill="url(#girl-hair-3d)" stroke="#140A05" strokeWidth="1.25" />
                      <ellipse cx={side * 7.8} cy="22.8" rx="6.8" ry="6.0" fill="url(#girl-hair-3d)" stroke="#140A05" strokeWidth="1.2" />
                      <path
                        d={`M ${side * 8} 27 C ${side * 16} 34, ${side * 14} 44, ${side * 5} 45 C ${side * 3} 39, ${side * 4} 32, ${side * 5} 27 Z`}
                        fill="url(#girl-hair-3d)"
                        stroke="#140A05"
                        strokeWidth="1.2"
                      />
                      {/* Soft braided gloss shine */}
                      <path d={`M ${side * 1.5} 3 Q ${side * 5} 12 ${side * 7} 21`} fill="none" stroke="rgba(255, 240, 224, 0.34)" strokeWidth="2.4" strokeLinecap="round" />
                      {/* Bright vivid RED ribbon bow tying each braided pigtail (nơ đỏ tươi) */}
                      <g transform={`translate(${side * 9.5}, 25.5) rotate(${side * -14})`}>
                        <path d="M -1 2 L -8.5 14 L -3.2 14.8 Z" fill="#DC2626" stroke="#7F1D1D" strokeWidth="0.95" />
                        <path d="M 1 2 L 8.5 14 L 3.2 14.8 Z" fill="#EF4444" stroke="#7F1D1D" strokeWidth="0.95" />
                        <ellipse cx="-7.6" cy="-0.4" rx="7.6" ry="4.9" transform="rotate(-18 -7.6 -0.4)" fill="#EF4444" stroke="#7F1D1D" strokeWidth="1.15" />
                        <ellipse cx="7.6" cy="-0.4" rx="7.6" ry="4.9" transform="rotate(18 7.6 -0.4)" fill="#EF4444" stroke="#7F1D1D" strokeWidth="1.15" />
                        <ellipse cx="-7.6" cy="-1.4" rx="4.2" ry="1.8" transform="rotate(-18 -7.6 -1.4)" fill="#FCA5A5" opacity="0.52" />
                        <ellipse cx="7.6" cy="-1.4" rx="4.2" ry="1.8" transform="rotate(18 7.6 -1.4)" fill="#FCA5A5" opacity="0.52" />
                        <circle cx="0" cy="-0.2" r="3.2" fill="#B91C1C" stroke="#7F1D1D" strokeWidth="1" />
                      </g>
                    </g>
                  ))}

                  {(() => {
                    const girlFacePath = buildMochiFacePath(girlFaceRig.cheekPuff, girlFaceRig.jawDrop, true);
                    return (
                      <>
                        <defs>
                          <clipPath id="girl-mochi-face-clip">
                            <path d={girlFacePath} />
                          </clipPath>
                        </defs>
                        {/* Soft rounded ears tucked beside wider plump mochi cheeks */}
                        <circle cx={-38.6 - girlFaceRig.cheekPuff * 0.35} cy="-24.5" r="6.6" fill="url(#girl-skin-3d)" stroke="#C08258" strokeWidth="1.2" />
                        <circle cx={-38.2 - girlFaceRig.cheekPuff * 0.35} cy="-24.5" r="3.0" fill="#E89D7A" opacity="0.52" />
                        <circle cx={38.6 + girlFaceRig.cheekPuff * 0.35} cy="-24.5" r="6.6" fill="url(#girl-skin-3d)" stroke="#C08258" strokeWidth="1.2" />
                        <circle cx={38.2 + girlFaceRig.cheekPuff * 0.35} cy="-24.5" r="3.0" fill="#E89D7A" opacity="0.52" />

                        {/* Extra-round plump mochi-doll Chibi face with soft 3D drop shadow */}
                        <path
                          d={girlFacePath}
                          fill="url(#girl-skin-3d)"
                          stroke="#C2845C"
                          strokeWidth="1.35"
                          filter="url(#girl-face-3d-shadow)"
                        />

                        {/* Clipped 3D volumetric facial shading: spherical AO contour, plush cheek light domes & bangs shadow */}
                        <g clipPath="url(#girl-mochi-face-clip)">
                          <path d={girlFacePath} fill="url(#girl-face-ao-3d)" />
                          {/* Plump 3D cheek-volume light cushions highlighting round soft cheeks */}
                          <ellipse cx="-26.2" cy="-16.2" rx="14.5" ry="11.5" fill="url(#girl-cheek-dome-3d)" />
                          <ellipse cx="26.2" cy="-16.2" rx="14.5" ry="11.5" fill="url(#girl-cheek-dome-3d)" />
                          {/* Soft 3D spherical forehead specular glow */}
                          <ellipse cx="-6.5" cy="-48.2" rx="15" ry="6.2" fill="rgba(255, 252, 245, 0.4)" filter="url(#girl-soft-blur)" />
                          {/* Warm 3D bounced rim light cradling the round chubby jawline */}
                          <path
                            d={`M -28.0 ${-5.4 + girlFaceRig.jawDrop * 0.7} Q 0 ${3.4 + girlFaceRig.jawDrop} 28.0 ${-5.4 + girlFaceRig.jawDrop * 0.7}`}
                            fill="none"
                            stroke="rgba(255, 247, 234, 0.74)"
                            strokeWidth="2.8"
                            strokeLinecap="round"
                          />
                          {/* Soft blurred bangs cast shadow onto forehead */}
                          <path
                            d="M -37.5 -34 C -25.5 -43, -14.5 -45, -7.5 -41 C 0 -46, 0 -46, 7.5 -41 C 14.5 -45, 25.5 -43, 37.5 -34 L 37.5 -48 L -37.5 -48 Z"
                            fill="rgba(162, 88, 54, 0.17)"
                            filter="url(#girl-soft-blur)"
                          />
                        </g>
                      </>
                    );
                  })()}

                  {/* Glossy 3D soft bangs + cheek-hugging side locks framing the wider plump cheeks */}
                  <path
                    d="M -40.0 -29.2
                       C -42.6 -60.2, -22.8 -74.2, 0 -74.2
                       C 22.8 -74.2, 42.6 -60.2, 40.0 -29.2
                       C 33.2 -42.8, 23.2 -47.8, 13.8 -45.5
                       C 6.2 -50.8, -6.2 -50.8, -13.8 -45.5
                       C -23.2 -47.8, -33.2 -42.8, -40.0 -29.2 Z"
                    fill="url(#girl-hair-3d)"
                    stroke="#120F0E"
                    strokeWidth="1.35"
                  />
                  {/* Soft curved side bangs framing plump cheeks */}
                  <path d="M -39.4 -29.8 C -42.2 -19.5, -39.2 -12.5, -34.8 -11.0 C -35.2 -17.8, -35.8 -24.8, -37.2 -29.8 Z" fill="url(#girl-hair-3d)" />
                  <path d="M 39.4 -29.8 C 42.2 -19.5, 39.2 -12.5, 34.8 -11.0 C 35.2 -17.8, 35.8 -24.8, 37.2 -29.8 Z" fill="url(#girl-hair-3d)" />
                  {/* Soft wispy forehead hair strands ("vài sợi tóc mái trước trán") */}
                  <path d="M -8.8 -48.6 Q -5.2 -42.0 -2 -45.0" fill="none" stroke="#1E1817" strokeWidth="2.1" strokeLinecap="round" />
                  <path d="M 4.4 -48.6 Q 7.4 -42.0 10.8 -45.0" fill="none" stroke="#1E1817" strokeWidth="1.9" strokeLinecap="round" />
                  {/* 3D glossy fairy-tale hair halo reflection + cute twin small upper ribbon bows */}
                  <path
                    d="M -25.0 -57.5 Q 0 -67.5 25.0 -57.5"
                    stroke="rgba(255,253,242,0.44)"
                    strokeWidth="4.8"
                    strokeLinecap="round"
                    fill="none"
                  />
                  {/* Soft center hair part highlight */}
                  <line x1="0" y1="-73.2" x2="0" y2="-54.5" stroke="rgba(255,255,255,0.26)" strokeWidth="1.6" strokeLinecap="round" />
                  {/* Subtle red traditional hair thread accent tucked beside temple (matching image_5b1551ec.png) */}
                  <g transform="translate(32, -37) rotate(18)">
                    <path d="M -3 -5 Q 1 0 -2 6" fill="none" stroke="#DC2626" strokeWidth="2.1" strokeLinecap="round" />
                    <path d="M 1 -4 Q 4 1 1 6" fill="none" stroke="#EF4444" strokeWidth="1.4" strokeLinecap="round" />
                  </g>

                  <SuperCuteChibiFace
                    uid="girl-face"
                    facing={facing}
                    facingViewer={facingViewer}
                    expression={expression}
                    isTalking={isTalking}
                    isBlinking={isBlinking}
                    eyeLookX={eyeLookX}
                    eyeLookY={eyeLookY}
                    timeSec={timeSec}
                    rig={girlFaceRig}
                    skinGradId="girl-skin-3d"
                    isGirl={true}
                  />
                  {/* Dynamic anime-chibi emotion icon VFX beside Girl's head */}
                  <ChibiEmotionFx expression={expression} timeSec={timeSec} facing={facing} />
                </g>
              )}
            </g>
          );
        })()}

        {/* Carried woven bamboo basket lifted firmly at waist/chest height with weight-bounce squash! */}
        {carryingBasket && (
          <g
            transform={`translate(${x + facing * 39}, ${hipY - 3 + bendingDown * 26 + basketBounce * 7}) scale(${1 + basketBounce * 0.14}, ${1 - basketBounce * 0.14})`}
          >
            <BambooBasketSvg pickedRecords={pickedRecords} scale={0.82} uidPrefix="gcarry" />
          </g>
        )}

        {/* Grand victory basket lift */}
        {holdingBasketUp && (
          <g transform={`translate(${x}, ${neckPos.y - 44})`}>
            <BambooBasketSvg pickedRecords={pickedRecords} scale={0.96} uidPrefix="gvic" />
          </g>
        )}

        {/* Scene 7 & 8: Girl gently lifts the harvested mango with BOTH hands to chest height (with magical glow & tremble!) */}
        {holdingMangoBothHands && targetMango && (
          <g
            transform={`translate(${(backArm.end.x + frontArm.end.x) * 0.5 + (holdingMangoGlow ? Math.sin(timeSec * 36) * 2.2 : 0)}, ${(backArm.end.y + frontArm.end.y) * 0.5 - 12 + (holdingMangoGlow ? Math.cos(timeSec * 30) * 1.4 : 0)}) scale(${holdingMangoGlow ? 1.18 + Math.sin(timeSec * 14) * 0.04 : 1.1}) rotate(${holdingMangoGlow ? Math.sin(timeSec * 28) * 6 : facing * -6})`}
          >
            <MangoFruitSvg
              variant={targetMango.colorVariant}
              uid={`gboth-${targetMango.id}`}
              studentName={targetMango.studentName}
              isPicked={true}
              highlight={!holdingMangoGlow}
              magicGlow={holdingMangoGlow}
            />
            {holdingMangoGlow && (
              <g>
                <SparkleStar cx={Math.cos(timeSec * 4.5) * 34} cy={Math.sin(timeSec * 4.5) * 28 - 4} r={6.2} fill="#FDE047" />
                <SparkleStar cx={Math.cos(timeSec * 4.5 + 2.1) * 36} cy={Math.sin(timeSec * 4.5 + 2.1) * 26 - 4} r={5.4} fill="#FEF08A" />
                <SparkleStar cx={Math.cos(timeSec * 4.5 + 4.2) * 32} cy={Math.sin(timeSec * 4.5 + 4.2) * 30 - 4} r={4.8} fill="#FFFFFF" />
              </g>
            )}
          </g>
        )}

        {/* Girl lifts harvested mango high! */}
        {holdingMangoUp && !holdingMangoBothHands && targetMango && (
          <g transform={`translate(${frontArm.end.x + (facingViewer ? 5 : facing * 5)}, ${frontArm.end.y - 20}) scale(1.12) rotate(${facing * -10})`}>
            <MangoFruitSvg
              variant={targetMango.colorVariant}
              uid={`gheld-${targetMango.id}`}
              studentName={targetMango.studentName}
              isPicked={true}
              highlight={!holdingMangoGlow}
              magicGlow={holdingMangoGlow}
            />
          </g>
        )}

        {/* Front arm: 3D tapered forearm + puffy blouse sleeve + articulated Chibi hand */}
        <g>
          <CapsuleLimb3D a={frontArm.joint} b={frontArm.end} r1={5.6} r2={4.7} fill="#F9CAA4" stroke="#BD7F56" highlightOpacity={0.38} />
          <PuffySleeve3D shoulder={frontShoulder} elbow={frontArm.joint} radius={8.6} fill="url(#girl-shirt-3d)" stroke="#94A3B8" />
          <ChibiHandSvg x={frontArm.end.x} y={frontArm.end.y} angleDeg={frontForearmDeg} skinGradId="girl-skin-3d" pose={girlFrontHandPose} scale={1.03} flipY={shouldFlipHandY(frontForearmDeg)} />
        </g>

        {/* Playful sparkles when clapping, skipping joyfully, or waving congratulations! */}
        {(isClapping || isSkipping || (facingViewer && wavingHand)) && (
          <g transform={`translate(${hipX}, ${neckPos.y - 66})`}>
            <SparkleStar cx={-38} cy={Math.cos(timeSec * 7.5) * 5} r={6} fill="#F472B6" />
            <SparkleStar cx={38} cy={Math.sin(timeSec * 8) * 5 - 3} r={5.5} fill="#FACC15" />
            <SparkleStar cx={0} cy={-28 + Math.cos(timeSec * 8.5) * 4} r={4.5} fill="#FFFBEB" />
          </g>
        )}
      </g>

      {speechText && (
        <ChibiSpeechBubble
          text={speechText}
          anchorX={x}
          anchorY={neckPos.y - 144}
          borderColor="#BE185D"
          textColor="#831843"
        />
      )}
    </g>
  );
};

export const BoyCharacter = BoyChibiSvg;
export const GirlCharacter = GirlChibiSvg;
