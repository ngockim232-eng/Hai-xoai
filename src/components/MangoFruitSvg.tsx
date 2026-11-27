import React from 'react';
import { MangoColorVariant } from '../types/game';

interface MangoFruitSvgProps {
  variant: MangoColorVariant;
  uid: string;
  studentName?: string;
  isPicked?: boolean;
  isFalling?: boolean;
  fallProgress?: number;
  showStemAndLeaves?: boolean;
  highlight?: boolean;
  magicGlow?: boolean;
}

interface MangoPalette {
  spec: string;
  highlight: string;
  mid: string;
  deep: string;
  underbelly: string;
  subsurface: string;
  cheekBlush: string;
  cheekBlushOpacity: number;
  lowerTint: string;
  lowerTintOpacity: number;
  rimLight: string;
  stroke: string;
  lenticel: string;
}

// 4 rich ripe golden-yellow ("vàng ươm") 3D mango palettes popping luminously against the emerald canopy:
// 1. young-green -> Vàng ươm mật ong (radiant honey-gold ripe mango)
// 2. deep-green -> Vàng ươm chín đậm (rich deep saffron-mango gold)
// 3. pale-yellow -> Vàng ươm ánh nắng (bright sunny golden-yellow)
// 4. blush-ripe -> Vàng ươm má đào (ripe golden mango with warm apricot-coral cheek blush)
const GRADIENT_STOPS: Record<MangoColorVariant, MangoPalette> = {
  'young-green': {
    spec: '#FFFFF2',
    highlight: '#FFF65C',
    mid: '#FFCC14',
    deep: '#E89205',
    underbelly: '#B55E04',
    subsurface: '#FFF066',
    cheekBlush: '#FFA31A',
    cheekBlushOpacity: 0.48,
    lowerTint: '#F2AE0A',
    lowerTintOpacity: 0.24,
    rimLight: 'rgba(255, 253, 212, 0.88)',
    stroke: 'rgba(148, 76, 6, 0.42)',
    lenticel: '#FFFBD8',
  },
  'deep-green': {
    spec: '#FFFDF0',
    highlight: '#FFEA46',
    mid: '#FBB408',
    deep: '#DA7404',
    underbelly: '#9E4704',
    subsurface: '#FFE359',
    cheekBlush: '#FF841F',
    cheekBlushOpacity: 0.5,
    lowerTint: '#E68A04',
    lowerTintOpacity: 0.26,
    rimLight: 'rgba(255, 249, 200, 0.86)',
    stroke: 'rgba(136, 64, 5, 0.44)',
    lenticel: '#FFF6CC',
  },
  'pale-yellow': {
    spec: '#FFFFF6',
    highlight: '#FFF96E',
    mid: '#FFD41A',
    deep: '#EB9B06',
    underbelly: '#B86504',
    subsurface: '#FFF37A',
    cheekBlush: '#FFAB24',
    cheekBlushOpacity: 0.46,
    lowerTint: '#F6BE10',
    lowerTintOpacity: 0.2,
    rimLight: 'rgba(255, 254, 222, 0.9)',
    stroke: 'rgba(154, 86, 6, 0.4)',
    lenticel: '#FFFCE0',
  },
  'blush-ripe': {
    spec: '#FFFFF2',
    highlight: '#FFF154',
    mid: '#FFBE0E',
    deep: '#E37E05',
    underbelly: '#A84B04',
    subsurface: '#FFE962',
    cheekBlush: '#FF6B2B',
    cheekBlushOpacity: 0.56,
    lowerTint: '#F29F0A',
    lowerTintOpacity: 0.28,
    rimLight: 'rgba(255, 250, 206, 0.88)',
    stroke: 'rgba(142, 62, 6, 0.44)',
    lenticel: '#FFF7D4',
  },
};

/**
 * Splits a Vietnamese student name into 1 or 2 well-balanced lines for the mango label.
 */
function splitStudentNameForMango(rawName: string): string[] {
  const clean = rawName.trim().replace(/\s+/g, ' ');
  if (!clean) return [];
  const words = clean.split(' ');
  if (words.length === 1 || clean.length <= 9) {
    return [clean];
  }
  if (words.length === 2) {
    if (clean.length <= 11) return [clean];
    return [words[0], words[1]];
  }

  let bestSplit = words.length - 1;
  let bestScore = Infinity;
  for (let i = 1; i < words.length; i++) {
    const line1 = words.slice(0, i).join(' ');
    const line2 = words.slice(i).join(' ');
    const maxLen = Math.max(line1.length, line2.length);
    const diff = Math.abs(line1.length - line2.length);
    const score = maxLen * 2 + diff * 0.45 - (words.length - i === 2 ? 0.5 : 0);
    if (score < bestScore) {
      bestScore = score;
      bestSplit = i;
    }
  }
  return [words.slice(0, bestSplit).join(' '), words.slice(bestSplit).join(' ')];
}

// Authentic ripe mango skin lenticels (natural delicate tropical fruit pores — subtle & realistic)
const MANGO_LENTICELS: ReadonlyArray<{ x: number; y: number; r: number; o: number; warm?: boolean }> = [
  { x: -13.5, y: -12.0, r: 0.62, o: 0.46 },
  { x: -7.0, y: -18.2, r: 0.54, o: 0.42 },
  { x: 9.8, y: -14.0, r: 0.6, o: 0.4 },
  { x: 17.5, y: -4.2, r: 0.66, o: 0.36, warm: true },
  { x: 18.2, y: 8.4, r: 0.58, o: 0.34, warm: true },
  { x: 13.0, y: 17.5, r: 0.56, o: 0.38, warm: true },
  { x: 4.2, y: 26.0, r: 0.54, o: 0.42 },
  { x: -6.8, y: 28.4, r: 0.56, o: 0.42 },
  { x: -13.2, y: 19.6, r: 0.62, o: 0.44 },
  { x: -18.4, y: 6.2, r: 0.58, o: 0.44 },
  { x: -16.8, y: -3.5, r: 0.55, o: 0.4 },
  { x: 2.8, y: -19.8, r: 0.52, o: 0.36, warm: true },
  { x: 14.4, y: -11.4, r: 0.55, o: 0.34, warm: true },
  { x: -3.4, y: 21.8, r: 0.48, o: 0.34, warm: true },
];

/**
 * Realistic Lush 3D Ripe Golden Mango (.mango-fruit-svg):
 * - Authentic fuller botanical ripe mango silhouette (rounded upper shoulder, plump curved cheek, subtle beak tip)
 * - Secondary offset 3D depth shadow layer inside SVG defs & body that shifts dynamically
 *   as the fruit transitions to the 'falling' phase to convey 3D elevation and physical weight
 * - High-definition upper specular radialGradient gloss + natural calyx shoulder tint + fine satin skin + veined tropical leaf.
 * Centered at (0, 0), stem tip at (0, -39).
 */
export const MangoFruitSvg: React.FC<MangoFruitSvgProps> = ({
  variant,
  uid,
  studentName,
  isPicked = false,
  isFalling = false,
  fallProgress = 0,
  showStemAndLeaves = true,
  highlight = false,
  magicGlow = false,
}) => {
  const palette = GRADIENT_STOPS[variant];
  const bodyGradId = `mango-body-${uid}`;
  const upperSpecGradId = `mango-uspec-${uid}`;
  const subsurfaceGradId = `mango-sss-${uid}`;
  const shadeGradId = `mango-shade-${uid}`;
  const blushGradId = `mango-blush-${uid}`;
  const lowerTintGradId = `mango-low-${uid}`;
  const shoulderGreenGradId = `mango-shgreen-${uid}`;
  const sheenGradId = `mango-sheen-${uid}`;
  const glossSpecGradId = `mango-gloss-${uid}`;
  const leafTopGradId = `mango-leaft-${uid}`;
  const stemGradId = `mango-stem-${uid}`;
  const clipId = `mango-clip-${uid}`;
  const labelShadowId = `mango-lsh-${uid}`;
  const fruitDropShadowId = `mango-3d-drop-${uid}`;
  const secondaryShadowBlurId = `mango-sec-shadow-${uid}`;
  const secondaryShadowGradId = `mango-sec-grad-${uid}`;
  const skinGrainFilterId = `mango-skin-grain-${uid}`;

  // Authentic, larger, plump botanical ripe mango silhouette with natural rounded shoulder & gentle beak curve
  const mangoPath = `M 3.2 -28.8
    C 17.6 -28.2, 28.2 -14.8, 28.2 1.8
    C 28.2 18.0, 17.8 32.6, 1.2 38.4
    C -7.8 41.5, -18.2 38.4, -22.8 31.4
    C -25.4 27.4, -24.0 22.4, -22.0 16.0
    C -20.2 9.4, -23.4 0.8, -21.2 -10.6
    C -19.0 -22.2, -9.0 -29.4, 3.2 -28.8 Z`;

  // Secondary offset shadow motion: shifts gently outward & downward during 'falling' phase
  // to emphasize 3D parallax elevation, motion, and physical weight!
  const clampedFall = Math.max(0, Math.min(1, fallProgress));
  const secShadowDx = isFalling ? 8.8 + clampedFall * 5.6 : 3.4;
  const secShadowDy = isFalling ? 12.0 + clampedFall * 6.8 : 5.8;
  const secShadowScaleX = isFalling ? 1.04 + clampedFall * 0.05 : 0.98;
  const secShadowScaleY = isFalling ? 1.02 + clampedFall * 0.04 : 0.97;
  const secShadowOpacity = isFalling ? 0.38 - clampedFall * 0.07 : 0.24;

  const nameLines = studentName ? splitStudentNameForMango(studentName) : [];
  const longestLine = nameLines.reduce((max, l) => Math.max(max, l.length), 0);

  const baseFontSize = isPicked
    ? nameLines.length === 1
      ? longestLine <= 6
        ? 13.0
        : longestLine <= 9
          ? 11.6
          : 10.1
      : longestLine <= 7
        ? 11.6
        : longestLine <= 9
          ? 10.4
          : longestLine <= 11
            ? 9.4
            : 8.4
    : nameLines.length === 1
      ? longestLine <= 6
        ? 11.8
        : longestLine <= 8
          ? 10.4
          : 9.2
      : longestLine <= 7
        ? 10.2
        : longestLine <= 9
          ? 9.1
          : longestLine <= 11
            ? 8.1
            : 7.3;

  const estTextWidth = longestLine * baseFontSize * 0.65;
  const labelWidth = isPicked
    ? Math.max(56, Math.min(80, estTextWidth + 16))
    : Math.max(47, Math.min(64, estTextWidth + 13));
  const labelHeight = isPicked
    ? nameLines.length > 1
      ? baseFontSize * 2.55 + 8
      : baseFontSize * 1.58 + 8
    : nameLines.length > 1
      ? baseFontSize * 2.42 + 7
      : baseFontSize * 1.52 + 7;

  return (
    <g className="mango-fruit-svg" data-falling={isFalling ? 'true' : 'false'}>
      <defs>
        <clipPath id={clipId}>
          <path d={mangoPath} />
        </clipPath>
        {/* Primary close-contact 3D elevation drop shadow */}
        <filter id={fruitDropShadowId} x="-35%" y="-30%" width="180%" height="180%">
          <feDropShadow
            dx={isFalling ? '2.8' : '1.8'}
            dy={isFalling ? '5.8' : '4.2'}
            stdDeviation={isFalling ? '4.0' : '3.0'}
            floodColor="#0B2E0A"
            floodOpacity={isFalling ? '0.32' : '0.3'}
          />
          <feDropShadow dx="0.5" dy="1.2" stdDeviation="1.0" floodColor="#071E06" floodOpacity="0.18" />
        </filter>
        {/* Secondary offset depth-and-weight shadow filter + gradient (shifts on falling transition) */}
        <filter id={secondaryShadowBlurId} x="-45%" y="-45%" width="190%" height="190%">
          <feGaussianBlur stdDeviation={isFalling ? '4.6' : '2.8'} />
        </filter>
        <radialGradient id={secondaryShadowGradId} cx="46%" cy="44%" r="62%">
          <stop offset="0%" stopColor="#0A280A" stopOpacity="0.88" />
          <stop offset="68%" stopColor="#123812" stopOpacity="0.52" />
          <stop offset="100%" stopColor="#123812" stopOpacity="0" />
        </radialGradient>
        {/* Ultra-delicate fine-grained feTurbulence natural waxy mango skin micro-texture */}
        <filter id={skinGrainFilterId} x="0%" y="0%" width="100%" height="100%" colorInterpolationFilters="sRGB">
          <feTurbulence
            type="fractalNoise"
            baseFrequency="0.72 0.86"
            numOctaves="2"
            seed="11"
            result="rawNoise"
          />
          <feColorMatrix type="saturate" values="0.22" in="rawNoise" result="tintedNoise" />
          <feComponentTransfer in="tintedNoise" result="fineGrain">
            <feFuncR type="linear" slope="0.22" intercept="0.41" />
            <feFuncG type="linear" slope="0.24" intercept="0.43" />
            <feFuncB type="linear" slope="0.18" intercept="0.37" />
            <feFuncA type="linear" slope="0.2" intercept="0" />
          </feComponentTransfer>
          <feComposite in="fineGrain" in2="SourceAlpha" operator="in" />
        </filter>
        <filter id={labelShadowId} x="-24%" y="-28%" width="148%" height="168%">
          <feDropShadow dx="0" dy="1.8" stdDeviation="1.6" floodColor="#071804" floodOpacity={isPicked ? '0.58' : '0.46'} />
        </filter>
        {/* High-definition glossy 3D volumetric radialGradient with crisp upper specular core */}
        <radialGradient id={bodyGradId} cx="35%" cy="19%" fx="30%" fy="11%" r="80%">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="7%" stopColor={palette.spec} />
          <stop offset="21%" stopColor={palette.highlight} />
          <stop offset="47%" stopColor={palette.mid} />
          <stop offset="75%" stopColor={palette.deep} />
          <stop offset="93%" stopColor={palette.underbelly} />
          <stop offset="100%" stopColor={palette.deep} />
        </radialGradient>
        {/* Focused upper-portion 3D glossy studio specular dome radialGradient */}
        <radialGradient id={upperSpecGradId} cx="42%" cy="32%" fx="38%" fy="24%" r="54%">
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.98" />
          <stop offset="22%" stopColor="#FFFFFF" stopOpacity="0.82" />
          <stop offset="46%" stopColor="#FFFDF4" stopOpacity="0.36" />
          <stop offset="74%" stopColor="#FFF9E0" stopOpacity="0.09" />
          <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
        </radialGradient>
        {/* Warm sunlit rosy-apricot cheek blush gradient */}
        <radialGradient id={blushGradId} cx="77%" cy="27%" r="56%">
          <stop offset="0%" stopColor={palette.cheekBlush} stopOpacity={palette.cheekBlushOpacity} />
          <stop offset="56%" stopColor={palette.cheekBlush} stopOpacity={palette.cheekBlushOpacity * 0.52} />
          <stop offset="100%" stopColor={palette.cheekBlush} stopOpacity="0" />
        </radialGradient>
        {/* Subtle organic lime-gold ripening collar near stem shoulder for botanical realism */}
        <radialGradient id={shoulderGreenGradId} cx="52%" cy="6%" r="36%">
          <stop offset="0%" stopColor="#9CD126" stopOpacity="0.52" />
          <stop offset="55%" stopColor="#C4D91E" stopOpacity="0.2" />
          <stop offset="100%" stopColor="#E5D51E" stopOpacity="0" />
        </radialGradient>
        {/* Soft lower-beak ripening depth gradient */}
        <radialGradient id={lowerTintGradId} cx="30%" cy="88%" r="56%">
          <stop offset="0%" stopColor={palette.lowerTint} stopOpacity={palette.lowerTintOpacity} />
          <stop offset="58%" stopColor={palette.lowerTint} stopOpacity={palette.lowerTintOpacity * 0.4} />
          <stop offset="100%" stopColor={palette.lowerTint} stopOpacity="0" />
        </radialGradient>
        {/* Warm translucent subsurface glow */}
        <radialGradient id={subsurfaceGradId} cx="42%" cy="52%" r="54%">
          <stop offset="0%" stopColor={palette.subsurface} stopOpacity="0.38" />
          <stop offset="68%" stopColor={palette.subsurface} stopOpacity="0.14" />
          <stop offset="100%" stopColor={palette.subsurface} stopOpacity="0" />
        </radialGradient>
        {/* Clean 3D volumetric rim-occlusion contour */}
        <radialGradient id={shadeGradId} cx="30%" cy="22%" r="76%">
          <stop offset="52%" stopColor="#142908" stopOpacity="0" />
          <stop offset="78%" stopColor="#122608" stopOpacity="0.16" />
          <stop offset="94%" stopColor="#0C1C06" stopOpacity="0.34" />
          <stop offset="100%" stopColor="#091605" stopOpacity="0.42" />
        </radialGradient>
        {/* Curved glossy left-side studio light ribbon */}
        <linearGradient id={sheenGradId} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.92" />
          <stop offset="44%" stopColor="#FFFDF2" stopOpacity="0.4" />
          <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
        </linearGradient>
        {/* High-contrast crisp upper-shoulder glossy specular radialGradient */}
        <radialGradient id={glossSpecGradId} cx="42%" cy="34%" fx="36%" fy="26%" r="56%">
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.98" />
          <stop offset="28%" stopColor="#FFFFFF" stopOpacity="0.72" />
          <stop offset="58%" stopColor="#FFFBE8" stopOpacity="0.24" />
          <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
        </radialGradient>
        {/* Realistic woody green-brown stem gradient */}
        <linearGradient id={stemGradId} x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#859E3F" />
          <stop offset="45%" stopColor="#536F24" />
          <stop offset="100%" stopColor="#354318" />
        </linearGradient>
        {/* Realistic glossy lanceolate mango leaf gradient */}
        <linearGradient id={leafTopGradId} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#86DB3E" />
          <stop offset="46%" stopColor="#328F22" />
          <stop offset="100%" stopColor="#144F14" />
        </linearGradient>
      </defs>

      {/* Secondary offset 3D depth-and-weight shadow layer (shifts smoothly when transitioning to 'falling') */}
      <g
        className="mango-secondary-shadow"
        style={{
          transform: `translate(${secShadowDx.toFixed(2)}px, ${secShadowDy.toFixed(2)}px) scale(${secShadowScaleX.toFixed(3)}, ${secShadowScaleY.toFixed(3)})`,
          opacity: secShadowOpacity,
          transition: 'transform 260ms cubic-bezier(0.22, 1, 0.36, 1), opacity 260ms ease',
          pointerEvents: 'none',
        }}
      >
        <path
          d={mangoPath}
          fill={`url(#${secondaryShadowGradId})`}
          filter={`url(#${secondaryShadowBlurId})`}
        />
      </g>

      {/* Magical glowing starburst aura when mango lights up */}
      {magicGlow && (
        <g>
          <circle cx="0" cy="4" r="56" fill="rgba(255, 245, 130, 0.45)" />
          <circle cx="0" cy="4" r="42" fill="rgba(255, 252, 196, 0.65)" stroke="#FFF8B0" strokeWidth="3.5" />
          {[0, 45, 90, 135, 180, 225, 270, 315].map((deg) => (
            <line
              key={deg}
              x1="0"
              y1="-44"
              x2="0"
              y2="-60"
              stroke="#FFF275"
              strokeWidth="4"
              strokeLinecap="round"
              transform={`rotate(${deg} 0 4)`}
            />
          ))}
        </g>
      )}

      {/* Subtle sunlit halo so every ripe mango pops luminously against the lush foliage */}
      {!magicGlow && (
        <ellipse
          cx="1.5"
          cy="5"
          rx={highlight ? 39 : 33}
          ry={highlight ? 45 : 39}
          fill={highlight ? 'rgba(255, 248, 168, 0.48)' : 'rgba(255, 251, 200, 0.16)'}
          stroke={highlight ? '#FFF9B8' : 'none'}
          strokeWidth={highlight ? 3.5 : 0}
        />
      )}

      {/* Botanical woody curved stem, abscission collar, sepals, and veined lanceolate mango leaf */}
      {showStemAndLeaves && (
        <g>
          <path
            d="M 1.4 -26.8 C 2.4 -32.6, 1.8 -36.8, -1.6 -40.4 L 3.8 -41.2 C 6.4 -36.8, 7.0 -31.8, 5.4 -26.2 Z"
            fill={`url(#${stemGradId})`}
            stroke="#243B12"
            strokeWidth="1.05"
            strokeLinejoin="round"
          />
          <path
            d="M 2.8 -27.4 C 3.4 -32.8, 2.8 -36.4, 0.6 -39.2"
            stroke="rgba(232, 255, 184, 0.72)"
            strokeWidth="1.2"
            strokeLinecap="round"
            fill="none"
          />
          {/* Woody abscission collar ring */}
          <ellipse cx="1.2" cy="-40.6" rx="3.0" ry="1.25" fill="#637E2A" stroke="#243B12" strokeWidth="0.75" />
          <ellipse cx="3.3" cy="-27.2" rx="4.2" ry="1.6" fill="#6D5728" stroke="#2D3612" strokeWidth="0.7" />

          {/* Botanical elongated lanceolate mango leaf with midrib & lateral veins */}
          <path
            d="M 4.0 -27.8 C 15.2 -37.8, 30.8 -32.8, 39.2 -16.8 C 28.0 -18.2, 15.4 -22.4, 4.0 -27.8 Z"
            fill={`url(#${leafTopGradId})`}
            stroke="#144413"
            strokeWidth="1.05"
            strokeLinejoin="round"
          />
          <path
            d="M 8.0 -28.4 C 17.2 -33.6, 27.6 -30.6, 33.4 -22.0 C 25.8 -26.6, 17.0 -28.4, 8.0 -28.4 Z"
            fill="rgba(224, 255, 182, 0.56)"
          />
          <path
            d="M 5.4 -27.6 Q 21.4 -28.4 36.4 -18.4"
            stroke="#B6F272"
            strokeWidth="1.15"
            fill="none"
            strokeLinecap="round"
            opacity="0.86"
          />
          {/* Delicate botanical side veins on mango leaf */}
          <path
            d="M 14.5 -27.4 L 18.8 -31.2 M 21.2 -26.4 L 26.2 -29.2 M 27.5 -24.0 L 32.2 -25.4 M 15.8 -26.8 L 19.6 -22.8 M 22.8 -25.2 L 26.8 -21.2"
            stroke="#9BE85A"
            strokeWidth="0.72"
            strokeLinecap="round"
            opacity="0.62"
          />

          {/* Tiny botanical sepals hugging the top shoulder */}
          <g fill="#458822" stroke="#1E4C14" strokeWidth="0.8" strokeLinejoin="round">
            <path d="M 2.8 -26.8 C -1.6 -28.6, -5.0 -27.4, -6.8 -25.0 C -3.4 -25.4, -0.2 -25.2, 2.8 -26.8 Z" />
            <path d="M 3.6 -26.8 C 7.4 -29.0, 10.8 -27.8, 12.6 -25.2 C 9.0 -25.6, 6.2 -25.2, 3.6 -26.8 Z" />
            <path d="M 3.1 -26.6 C 1.5 -24.0, 1.8 -22.4, 3.2 -21.8 C 4.8 -22.4, 5.0 -24.0, 3.1 -26.6 Z" />
          </g>
        </g>
      )}

      {/* Main plump, realistic, glossy 3D ripe golden mango body */}
      <g filter={`url(#${fruitDropShadowId})`}>
        <path
          d={mangoPath}
          fill={`url(#${bodyGradId})`}
          stroke={palette.stroke}
          strokeWidth="1.25"
        />

        <g clipPath={`url(#${clipId})`}>
          {/* Warm translucent subsurface glow */}
          <path d={mangoPath} fill={`url(#${subsurfaceGradId})`} />
          {/* Soft lower curve depth tint */}
          <path d={mangoPath} fill={`url(#${lowerTintGradId})`} />
          {/* Sunlit upper-right rosy-apricot cheek blush */}
          <path d={mangoPath} fill={`url(#${blushGradId})`} />
          {/* Natural subtle fresh-green calyx shoulder tint */}
          <path d={mangoPath} fill={`url(#${shoulderGreenGradId})`} />

          {/* Ultra-subtle waxy natural fruit satin micro-grain */}
          <path
            d={mangoPath}
            fill={palette.mid}
            filter={`url(#${skinGrainFilterId})`}
            opacity="0.18"
            style={{ mixBlendMode: 'soft-light' }}
          />

          {/* Volumetric spherical 3D contour shading */}
          <path d={mangoPath} fill={`url(#${shadeGradId})`} />

          {/* Recessed botanical dimple where stem & calyx sit */}
          <ellipse cx="3.1" cy="-27.2" rx="6.4" ry="2.2" fill="rgba(34, 62, 12, 0.28)" />

          {/* Stronger, sharply defined upper-portion 3D glossy dome specular highlight */}
          <ellipse
            cx="-4.6"
            cy="-15.0"
            rx="13.0"
            ry="8.8"
            transform="rotate(-18 -4.6 -15.0)"
            fill={`url(#${upperSpecGradId})`}
          />
          {/* Crisp curved upper-left waxy light ribbon */}
          <path
            d="M -15.2 -14.8 C -19.4 -2.8, -17.6 11.8, -13.6 21.8 C -10.5 17.4, -11.4 3.4, -8.2 -11.2 C -6.6 -17.2, -12.0 -19.6, -15.2 -14.8 Z"
            fill={`url(#${sheenGradId})`}
          />
          {/* Defined glossy specular oval on upper-right shoulder */}
          <ellipse
            cx="12.4"
            cy="-11.6"
            rx="6.4"
            ry="10.4"
            transform="rotate(-24 12.4 -11.6)"
            fill={`url(#${glossSpecGradId})`}
          />
          {/* Crisp upper specular keyline & waxy skin pinpoint gleams */}
          <path
            d="M -12.8 -17.2 Q -6.4 -22.6 2.8 -21.4"
            stroke="rgba(255, 255, 255, 0.9)"
            strokeWidth="2.4"
            strokeLinecap="round"
            fill="none"
          />
          <circle cx="-11.0" cy="-16.0" r="2.6" fill="#FFFFFF" opacity="0.96" />
          <circle cx="-6.2" cy="-18.8" r="1.5" fill="#FFFFFF" opacity="0.92" />
          <circle cx="11.8" cy="-15.2" r="2.2" fill="#FFFFFF" opacity="0.94" />
          <circle cx="16.2" cy="-7.8" r="1.3" fill="#FFFDF4" opacity="0.84" />

          {/* Realistic subtle ripe mango lenticel pores */}
          {MANGO_LENTICELS.map((dot, idx) => (
            <circle
              key={idx}
              cx={dot.x}
              cy={dot.y}
              r={dot.r}
              fill={dot.warm ? '#B45309' : palette.lenticel}
              opacity={dot.o}
            />
          ))}

          {/* Bounced warm sunlit + soft canopy rim light cradling the lower-right plump curve & beak */}
          <path
            d="M 23.6 7.4 C 21.0 22.8, 8.8 34.2, -9.8 36.4"
            stroke={palette.rimLight}
            strokeWidth="2.9"
            strokeLinecap="round"
            fill="none"
          />
          <path
            d="M -17.4 26.8 C -12.6 34.8, -3.2 37.8, 6.2 34.6"
            stroke="rgba(163, 230, 53, 0.34)"
            strokeWidth="2.2"
            strokeLinecap="round"
            fill="none"
          />
        </g>
      </g>

      {/* Tiny 4-point twinkle gleam on upper-left gloss */}
      <path
        d="M -11.2 -19.8 Q -11.2 -16.2 -7.6 -16.2 Q -11.2 -16.2 -11.2 -12.6 Q -11.2 -16.2 -14.8 -16.2 Q -11.2 -16.2 -11.2 -19.8 Z"
        fill="#FFFFFF"
        opacity={highlight || isPicked ? 0.96 : 0.7}
        style={{ pointerEvents: 'none' }}
      />

      {/* High-contrast Student Name Label Area — razor-legible at every harvest size */}
      {nameLines.length > 0 && (
        <g
          className="mango-student-label"
          transform={isPicked ? 'translate(0.5, 5.5)' : 'translate(0.5, 4.5)'}
          style={{ pointerEvents: 'none' }}
          filter={`url(#${labelShadowId})`}
        >
          <rect
            x={-labelWidth / 2}
            y={-labelHeight / 2}
            width={labelWidth}
            height={labelHeight}
            rx={isPicked ? 6.8 : 5.6}
            fill={isPicked ? '#FFFFFF' : highlight ? '#FFFFFF' : 'rgba(255, 255, 255, 0.98)'}
            stroke={isPicked ? '#78350F' : highlight ? '#9A3412' : '#7C2D12'}
            strokeWidth={isPicked ? 2.2 : highlight ? 1.9 : 1.65}
          />
          {isPicked && (
            <rect
              x={-labelWidth / 2 + 2.2}
              y={-labelHeight / 2 + 2.2}
              width={labelWidth - 4.4}
              height={labelHeight - 4.4}
              rx={4.8}
              fill="none"
              stroke="rgba(217, 119, 6, 0.55)"
              strokeWidth="0.95"
            />
          )}

          {nameLines.map((line, i) => {
            const lineHeight = baseFontSize * 1.15;
            const yOffset =
              nameLines.length === 1
                ? 0.45
                : (i - (nameLines.length - 1) / 2) * lineHeight + 0.25;
            return (
              <text
                key={`${line}-${i}`}
                x="0"
                y={yOffset}
                textAnchor="middle"
                dominantBaseline="central"
                fontSize={baseFontSize}
                fontWeight="900"
                fill="#091905"
                stroke="#FFFFFF"
                strokeWidth="0.55"
                paintOrder="stroke"
                style={{
                  fontFamily: 'var(--font-sans)',
                  letterSpacing: '0.005em',
                }}
              >
                {line}
              </text>
            );
          })}
        </g>
      )}
    </g>
  );
};
