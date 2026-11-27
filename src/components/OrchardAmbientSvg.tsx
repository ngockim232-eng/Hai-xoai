import React from 'react';
import { CalledRecord, FallingLeaf, LawnImpactParticle } from '../types/game';
import {
  BambooBasketSvg,
  BoyGroundedBackpackSvg,
  GirlGroundedBackpackSvg,
  GroundedPoleSvg,
} from './StudentChibiRigs';

interface OrchardAmbientSvgProps {
  pickedRecords: CalledRecord[];
  fallingLeaves: FallingLeaf[];
  lawnParticles: LawnImpactParticle[];
  basketPos: { x: number; y: number; visible: boolean };
  boyBackpackGroundPos: { x: number; y: number; visible: boolean };
  girlBackpackGroundPos: { x: number; y: number; visible: boolean };
  poleOnGroundPos: { x: number; y: number; visible: boolean };
  sneezeButterflyPos: { x: number; y: number } | null;
  timeSec: number;
  showOrchardWildlife?: boolean;
}

// Magical golden fairy fireflies & warm sunlit bokeh sparkles drifting around the garden
const FAIRY_FIREFLIES: ReadonlyArray<{
  baseX: number;
  baseY: number;
  ampX: number;
  ampY: number;
  speed: number;
  phase: number;
  r: number;
  delay: number;
}> = [
  { baseX: 280, baseY: 420, ampX: 28, ampY: 18, speed: 0.75, phase: 0.2, r: 4.0, delay: 0.1 },
  { baseX: 430, baseY: 270, ampX: 22, ampY: 16, speed: 0.9, phase: 1.4, r: 3.4, delay: 0.7 },
  { baseX: 590, baseY: 510, ampX: 30, ampY: 14, speed: 0.68, phase: 2.3, r: 4.2, delay: 1.2 },
  { baseX: 740, baseY: 195, ampX: 24, ampY: 15, speed: 0.85, phase: 3.1, r: 3.2, delay: 0.4 },
  { baseX: 930, baseY: 480, ampX: 26, ampY: 18, speed: 0.72, phase: 4.0, r: 3.8, delay: 1.6 },
  { baseX: 1120, baseY: 285, ampX: 22, ampY: 16, speed: 0.88, phase: 5.1, r: 3.6, delay: 0.9 },
  { baseX: 1295, baseY: 455, ampX: 28, ampY: 20, speed: 0.78, phase: 2.7, r: 4.1, delay: 2.0 },
  { baseX: 1425, baseY: 615, ampX: 24, ampY: 15, speed: 0.94, phase: 0.9, r: 3.5, delay: 1.4 },
  { baseX: 195, baseY: 635, ampX: 22, ampY: 14, speed: 0.82, phase: 3.8, r: 3.6, delay: 0.5 },
  { baseX: 825, baseY: 620, ampX: 26, ampY: 12, speed: 0.7, phase: 1.9, r: 3.3, delay: 2.3 },
];

export const OrchardAmbientSvg: React.FC<OrchardAmbientSvgProps> = ({
  pickedRecords,
  fallingLeaves,
  lawnParticles,
  basketPos,
  boyBackpackGroundPos,
  girlBackpackGroundPos,
  poleOnGroundPos,
  sneezeButterflyPos,
  timeSec,
  showOrchardWildlife = true,
}) => {
  // 4 whimsical colorful fairy-tale butterflies gliding near the canopy and flowers
  const b1x = 240 + Math.sin(timeSec * 0.55) * 140 + Math.cos(timeSec * 0.25) * 60;
  const b1y = 265 + Math.cos(timeSec * 1.1) * 42;
  const b1Dir = Math.cos(timeSec * 0.55) >= 0 ? 1 : -1;

  const b2x = 1320 + Math.cos(timeSec * 0.48) * 130;
  const b2y = 335 + Math.sin(timeSec * 1.35) * 48;
  const b2Dir = -Math.sin(timeSec * 0.48) >= 0 ? 1 : -1;

  const b3x = 460 + Math.cos(timeSec * 0.42 + 1.2) * 110;
  const b3y = 585 + Math.sin(timeSec * 1.45) * 28;
  const b3Dir = -Math.sin(timeSec * 0.42 + 1.2) >= 0 ? 1 : -1;

  const b4x = 1140 + Math.sin(timeSec * 0.5 + 2.4) * 115;
  const b4y = 565 + Math.cos(timeSec * 1.25) * 32;
  const b4Dir = Math.cos(timeSec * 0.5 + 2.4) >= 0 ? 1 : -1;

  const bird1X = ((timeSec * 48) % 1860) - 130;
  const bird1Y = 92 + Math.sin(timeSec * 2.2) * 14;
  const bird2X = ((timeSec * 42 + 950) % 1860) - 130;
  const bird2Y = 128 + Math.cos(timeSec * 2.6) * 12;
  const wingFlap = Math.sin(timeSec * 9.5) * 8;
  const sunRayPulse = 0.34 + Math.sin(timeSec * 1.1) * 0.07;
  const sunRayAltPulse = 0.24 + Math.cos(timeSec * 0.85 + 0.8) * 0.06;
  const sunHaloScale = 1 + Math.sin(timeSec * 1.2) * 0.045;

  return (
    <g style={{ pointerEvents: 'none' }}>
      <defs>
        <linearGradient id="orchard-sunbeam" x1="15%" y1="0%" x2="72%" y2="100%">
          <stop offset="0%" stopColor="#FFFDE4" stopOpacity="0.82" />
          <stop offset="36%" stopColor="#FFF3A8" stopOpacity="0.42" />
          <stop offset="72%" stopColor="#FFE98A" stopOpacity="0.16" />
          <stop offset="100%" stopColor="#FFFDE0" stopOpacity="0" />
        </linearGradient>
        <linearGradient id="orchard-sunbeam-soft" x1="10%" y1="0%" x2="80%" y2="100%">
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.68" />
          <stop offset="45%" stopColor="#FEF08A" stopOpacity="0.28" />
          <stop offset="100%" stopColor="#FEF08A" stopOpacity="0" />
        </linearGradient>
        <radialGradient id="morning-sun-halo" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.96" />
          <stop offset="18%" stopColor="#FFF9C4" stopOpacity="0.72" />
          <stop offset="46%" stopColor="#FDE047" stopOpacity="0.28" />
          <stop offset="78%" stopColor="#FBBF24" stopOpacity="0.09" />
          <stop offset="100%" stopColor="#FDE047" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="sun-bokeh-ring" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#FFFDE4" stopOpacity="0.06" />
          <stop offset="72%" stopColor="#FEF08A" stopOpacity="0.28" />
          <stop offset="92%" stopColor="#FFFFFF" stopOpacity="0.42" />
          <stop offset="100%" stopColor="#FEF08A" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="fairy-firefly-glow" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity="1" />
          <stop offset="32%" stopColor="#FEF08A" stopOpacity="0.88" />
          <stop offset="68%" stopColor="#FDE047" stopOpacity="0.32" />
          <stop offset="100%" stopColor="#FACC15" stopOpacity="0" />
        </radialGradient>
      </defs>

      {/* Luminous golden morning sun glow & volumetric diagonal sunbeams streaming through the orchard */}
      <g>
        {/* Warm morning sun orb + atmospheric halo at upper-left */}
        <g transform={`translate(148, 42) scale(${sunHaloScale})`}>
          <circle cx="0" cy="0" r="245" fill="url(#morning-sun-halo)" opacity="0.82" />
          <circle cx="0" cy="0" r="88" fill="#FFFDE8" opacity="0.58" />
          <circle cx="0" cy="0" r="42" fill="#FFFFFF" opacity="0.84" />
        </g>

        {/* Primary diagonal golden crepuscular sunbeams (god-rays) */}
        <g opacity={sunRayPulse}>
          <polygon points="85,0 235,0 645,830 375,830" fill="url(#orchard-sunbeam)" />
          <polygon points="210,0 385,0 1010,845 735,845" fill="url(#orchard-sunbeam)" />
          <polygon points="415,0 565,0 1335,840 1085,840" fill="url(#orchard-sunbeam-soft)" />
        </g>

        {/* Secondary shimmering narrow sun shafts for rich layered sunlight depth */}
        <g opacity={sunRayAltPulse}>
          <polygon points="0,45 145,0 360,820 140,820" fill="url(#orchard-sunbeam-soft)" />
          <polygon points="315,0 410,0 855,835 715,835" fill="url(#orchard-sunbeam)" />
          <polygon points="620,0 740,0 1560,795 1380,795" fill="url(#orchard-sunbeam-soft)" />
        </g>

        {/* Subtle warm lens-flare bokeh rings along the sunlight axis */}
        <g opacity={0.48 + Math.sin(timeSec * 1.3) * 0.12}>
          <circle cx="330" cy="185" r="44" fill="url(#sun-bokeh-ring)" />
          <circle cx="458" cy="285" r="24" fill="url(#sun-bokeh-ring)" opacity="0.85" />
          <circle cx="595" cy="390" r="56" fill="url(#sun-bokeh-ring)" opacity="0.65" />
          <circle cx="775" cy="525" r="30" fill="url(#sun-bokeh-ring)" opacity="0.58" />
        </g>
      </g>

      {/* Soft fluffy fairy-tale clouds drifting gently across the bright sky */}
      <g opacity="0.62" transform={`translate(${((timeSec * 14) % 1920) - 220}, 52)`}>
        <ellipse cx="60" cy="30" rx="54" ry="23" fill="#FFFFFF" />
        <ellipse cx="96" cy="22" rx="42" ry="25" fill="#FFFFFF" />
        <ellipse cx="134" cy="32" rx="36" ry="19" fill="#FFFFFF" />
      </g>
      <g opacity="0.46" transform={`translate(${((timeSec * 10 + 960) % 1920) - 220}, 92) scale(0.84)`}>
        <ellipse cx="60" cy="30" rx="50" ry="20" fill="#FFFDF8" />
        <ellipse cx="98" cy="22" rx="38" ry="22" fill="#FFFDF8" />
        <ellipse cx="132" cy="32" rx="32" ry="16" fill="#FFFDF8" />
      </g>

      {/* Morning sky birds */}
      {showOrchardWildlife && (
        <g stroke="#2C4A5E" strokeWidth="2.6" strokeLinecap="round" fill="none" opacity="0.7">
          <path d={`M ${bird1X - 12} ${bird1Y + wingFlap} Q ${bird1X - 5} ${bird1Y - 6} ${bird1X} ${bird1Y} Q ${bird1X + 5} ${bird1Y - 6} ${bird1X + 12} ${bird1Y + wingFlap}`} />
          <path d={`M ${bird2X - 10} ${bird2Y - wingFlap * 0.8} Q ${bird2X - 4} ${bird2Y - 5} ${bird2X} ${bird2Y} Q ${bird2X + 4} ${bird2Y - 5} ${bird2X + 10} ${bird2Y - wingFlap * 0.8}`} />
        </g>
      )}

      {/* Boy's blue backpack placed safely beside the mango tree roots (Scene 5) */}
      {boyBackpackGroundPos.visible && (
        <BoyGroundedBackpackSvg x={boyBackpackGroundPos.x} y={boyBackpackGroundPos.y} />
      )}

      {/* Girl's light-pink backpack placed safely on the grass while harvesting */}
      {girlBackpackGroundPos.visible && (
        <GirlGroundedBackpackSvg x={girlBackpackGroundPos.x} y={girlBackpackGroundPos.y} />
      )}

      {/* Bamboo pole resting on the grass right before Boy bends down to lift it (Scene 5) */}
      {poleOnGroundPos.visible && (
        <GroundedPoleSvg x={poleOnGroundPos.x} y={poleOnGroundPos.y} />
      )}

      {/* Ground Bamboo Basket (Giỏ tre có quai cầm chắc chắn) */}
      {basketPos.visible && (
        <g transform={`translate(${basketPos.x}, ${basketPos.y})`}>
          <ellipse cx="0" cy="14" rx="50" ry="13" fill="rgba(22, 62, 18, 0.28)" />
          <BambooBasketSvg pickedRecords={pickedRecords} scale={1.06} uidPrefix="gnd" />
        </g>
      )}

      {/* Subtle grass-blade & dust-puff impact burst when a mango lands on the lawn */}
      {lawnParticles.map((p) => {
        const progress = Math.max(0, Math.min(1, p.life / p.maxLife));
        if (p.kind === 'dust') {
          const dustOpacity = (1 - progress) * (1 - progress) * 0.62;
          const expand = p.size * (0.72 + progress * 1.15);
          return (
            <g key={p.id} transform={`translate(${p.x}, ${p.y})`} opacity={dustOpacity}>
              <circle cx="0" cy="0" r={expand} fill={p.color} />
              <circle cx={expand * 0.45} cy={-expand * 0.2} r={expand * 0.65} fill="#FFFDF5" opacity="0.45" />
            </g>
          );
        }
        const grassOpacity = progress < 0.72 ? 0.92 : (1 - (progress - 0.72) / 0.28) * 0.92;
        return (
          <g
            key={p.id}
            transform={`translate(${p.x}, ${p.y}) rotate(${p.rotation}) scale(${p.size})`}
            opacity={Math.max(0, grassOpacity)}
          >
            <path
              d="M -1.8 6 Q -0.4 -2 2.2 -8 Q 2.4 -1 1.4 6 Z"
              fill={p.color}
              stroke="#1E601A"
              strokeWidth="0.6"
              strokeLinejoin="round"
            />
          </g>
        );
      })}

      {/* Authentic lance-shaped tumbling mango leaves fluttering down when the tree shakes */}
      {fallingLeaves.map((leaf) => {
        const progress = leaf.life / leaf.maxLife;
        const opacity = progress < 0.78 ? 0.96 : Math.max(0, (1 - (progress - 0.78) / 0.22) * 0.96);
        const tumbleScaleX = 0.45 + 0.55 * Math.abs(Math.cos(leaf.life * 4.6 + leaf.size * 5));
        return (
          <g
            key={leaf.id}
            transform={`translate(${leaf.x}, ${leaf.y}) rotate(${leaf.rotation}) scale(${leaf.size * tumbleScaleX}, ${leaf.size})`}
            opacity={opacity}
          >
            {/* Elongated botanical mango leaf silhouette */}
            <path
              d="M 0 -17 C 6.2 -10, 7.2 4, 0 17 C -7.2 4, -6.2 -10, 0 -17 Z"
              fill={leaf.color}
              stroke="#1A5919"
              strokeWidth="1.15"
              strokeLinejoin="round"
            />
            {/* Sunlit glossy edge highlight */}
            <path
              d="M -1.4 -13 C -4.2 -7, -4.6 3, -0.8 12"
              stroke="#ECFFB8"
              strokeWidth="1.2"
              strokeLinecap="round"
              fill="none"
              opacity="0.62"
            />
            {/* Central leaf midrib vein + delicate lateral veins */}
            <path d="M 0 -14 L 0 15" stroke="#D9F99D" strokeWidth="1.2" strokeLinecap="round" />
            <path
              d="M 0 -5 L 3.4 -2 M 0 1 L 3.8 4 M 0 -3 L -3.4 0 M 0 4 L -3.4 7"
              stroke="#D9F99D"
              strokeWidth="0.8"
              strokeLinecap="round"
              opacity="0.7"
            />
          </g>
        );
      })}

      {/* Glowing magical fireflies & twinkling fairy stardust floating softly in the garden */}
      {showOrchardWildlife &&
        FAIRY_FIREFLIES.map((ff, idx) => {
          const fx = ff.baseX + Math.sin(timeSec * ff.speed + ff.phase) * ff.ampX;
          const fy = ff.baseY + Math.cos(timeSec * ff.speed * 1.2 + ff.phase) * ff.ampY;
          return (
            <g key={`ff-${idx}`} transform={`translate(${fx}, ${fy})`}>
              <g className="animate-firefly-twinkle" style={{ animationDelay: `${ff.delay}s` }}>
                <circle cx="0" cy="0" r={ff.r * 3.4} fill="url(#fairy-firefly-glow)" />
                <path
                  d={`M 0 ${-ff.r * 1.65} Q 0 0 ${ff.r * 1.65} 0 Q 0 0 0 ${ff.r * 1.65} Q 0 0 ${-ff.r * 1.65} 0 Q 0 0 0 ${-ff.r * 1.65} Z`}
                  fill="#FFFDE4"
                />
              </g>
            </g>
          );
        })}

      {/* Whimsical fairy-tale butterflies fluttering among canopy & blossoms */}
      {showOrchardWildlife &&
        [
          { x: b1x, y: b1y, dir: b1Dir, wing: '#FFB347', accent: '#FF6B4A', scale: 0.94 },
          { x: b2x, y: b2y, dir: b2Dir, wing: '#7DD3FC', accent: '#38BDF8', scale: 0.86 },
          { x: b3x, y: b3y, dir: b3Dir, wing: '#F9A8D4', accent: '#EC4899', scale: 0.8 },
          { x: b4x, y: b4y, dir: b4Dir, wing: '#FEF08A', accent: '#F59E0B', scale: 0.82 },
        ].map((b, idx) => (
          <g key={idx} transform={`translate(${b.x}, ${b.y}) scale(${b.dir * b.scale}, ${b.scale})`}>
            <g className="animate-wing-flap" style={{ animationDelay: `${idx * 0.14}s` }}>
              <ellipse cx="-6" cy="-5" rx="9.5" ry="6.2" transform="rotate(-24 -6 -5)" fill={b.wing} stroke="#FFFFFF" strokeWidth="1.1" />
              <ellipse cx="-4" cy="4" rx="6.8" ry="4.6" transform="rotate(20 -4 4)" fill={b.accent} />
              <ellipse cx="6" cy="-5" rx="9.5" ry="6.2" transform="rotate(24 6 -5)" fill={b.wing} stroke="#FFFFFF" strokeWidth="1.1" />
              <ellipse cx="4" cy="4" rx="6.8" ry="4.6" transform="rotate(-20 4 4)" fill={b.accent} />
              <circle cx="-7" cy="-5.5" r="1.6" fill="#FFFFFF" opacity="0.85" />
              <circle cx="7" cy="-5.5" r="1.6" fill="#FFFFFF" opacity="0.85" />
            </g>
            <ellipse cx="0" cy="0" rx="2.2" ry="7" fill="#3B2F2F" />
          </g>
        ))}

      {/* Sneeze-gag mischievous butterfly */}
      {sneezeButterflyPos && (
        <g transform={`translate(${sneezeButterflyPos.x}, ${sneezeButterflyPos.y}) scale(1.2)`}>
          <g className="animate-wing-flap">
            <ellipse cx="-7" cy="-5" rx="10" ry="6.5" transform="rotate(-25 -7 -5)" fill="#FDE047" stroke="#FFFFFF" strokeWidth="1.2" />
            <ellipse cx="-5" cy="4" rx="7" ry="5" transform="rotate(20 -5 4)" fill="#F97316" />
            <ellipse cx="7" cy="-5" rx="10" ry="6.5" transform="rotate(25 7 -5)" fill="#FDE047" stroke="#FFFFFF" strokeWidth="1.2" />
            <ellipse cx="5" cy="4" rx="7" ry="5" transform="rotate(-20 5 4)" fill="#F97316" />
          </g>
          <ellipse cx="0" cy="0" rx="2.4" ry="7.5" fill="#3B2F2F" />
        </g>
      )}
    </g>
  );
};
