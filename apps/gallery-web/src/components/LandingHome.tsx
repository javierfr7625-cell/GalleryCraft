import React, { useEffect, useRef, useState } from 'react';
import { ArrowRight, Camera, ChevronDown, Download, FolderOpen, LayoutGrid, Link2, Package, Search, Sparkles } from 'lucide-react';
import { useLang } from '../lib/i18n';
import { extractGallerySlug } from '../lib/providers';
import { TopBar } from './TopBar';

interface LandingHomeProps {
  loadError: string | null;
  onOpenByQuery: (value: string) => void;
}

interface AtriumBackdropProps {
  pointerSvg: { x: number; y: number; active: boolean };
}

/**
 * Double-height brutalist concrete atrium with twin skylights casting crossing
 * cool-blue and warm-tungsten volumetric light beams over suspended plates,
 * animated colored spotlights, and a mouse-tracking central amber spotlight.
 */
function AtriumCrossedLightBackdrop({ pointerSvg }: AtriumBackdropProps) {
  const leftPlates = [
    { id: 'l-0', x1: 22, y1: 396, x2: 76, y2: 407, h1: 154, h2: 130, o: 0.92, side: 'left' as const },
    { id: 'l-1', x1: 102, y1: 414, x2: 146, y2: 422, h1: 122, h2: 104, o: 0.78, side: 'left' as const },
    { id: 'l-2', x1: 170, y1: 426, x2: 206, y2: 433, h1: 98, h2: 84, o: 0.62, side: 'left' as const },
    { id: 'l-3', x1: 226, y1: 437, x2: 256, y2: 442, h1: 78, h2: 68, o: 0.46, side: 'left' as const },
    { id: 'l-4', x1: 272, y1: 446, x2: 296, y2: 450, h1: 64, h2: 56, o: 0.34, side: 'left' as const },
  ];

  const rightPlates = leftPlates.map((p, idx) => ({
    id: `r-${idx}`,
    x1: 1440 - p.x2,
    y1: p.y2,
    x2: 1440 - p.x1,
    y2: p.y1,
    h1: p.h2,
    h2: p.h1,
    o: p.o,
    side: 'right' as const,
  }));

  const allPlates = [...leftPlates, ...rightPlates];

  const spotOriginX = 720;
  const spotOriginY = 44;
  const showMouseSpot = pointerSvg.active;
  const targetX = pointerSvg.x;
  const targetY = pointerSvg.y;

  const dx = targetX - spotOriginX;
  const dy = targetY - spotOriginY;
  const dist = Math.hypot(dx, dy) || 1;
  const perpX = -dy / dist;
  const perpY = dx / dist;
  const spotAngleDeg = (Math.atan2(dy, dx) * 180) / Math.PI - 90;
  const mouthX = spotOriginX + (dx / dist) * 15;
  const mouthY = spotOriginY + (dy / dist) * 15;
  const beamHalfWidth = 54;

  // Exact wall-floor seam Y at targetX so folded light shares the exact same seam pixels
  const seamY =
    targetX < 460
      ? 605 + ((460 - targetX) / 460) * 100
      : targetX > 980
        ? 605 + ((targetX - 980) / 460) * 100
        : 605;
  const isSideZone = targetX < 460 || targetX > 980;
  const isOnFloor = targetY >= seamY;
  const wallRx = isSideZone ? 38 : 56;
  const wallRy = isSideZone ? 66 : 56;
  const seamSkewY = targetX < 460 ? -12 : targetX > 980 ? 12 : 0;

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 overflow-hidden select-none"
    >
      {/* Ambient skylight bounce */}
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_42%_30%_at_18%_4%,rgba(147,197,253,0.22),transparent_70%),radial-gradient(ellipse_42%_30%_at_82%_4%,rgba(253,230,138,0.16),transparent_70%)]" />

      {/* Desktop 16:9 RTX Double-Height Atrium (lg+); preserveAspectRatio="none" keeps ceiling, plates & floor always inside viewport */}
      <svg
        viewBox="0 0 1440 800"
        preserveAspectRatio="none"
        className="hidden h-full w-full lg:block"
      >
        <defs>
          {/* Crossing volumetric shafts */}
          <linearGradient id="gc-atrium-blue" x1="20%" y1="10%" x2="74%" y2="90%">
            <stop offset="0%" stopColor="#e0f2fe" stopOpacity="0.48" />
            <stop offset="32%" stopColor="#74aaff" stopOpacity="0.24" />
            <stop offset="75%" stopColor="#2d81ff" stopOpacity="0.09" />
            <stop offset="100%" stopColor="#2d81ff" stopOpacity="0" />
          </linearGradient>
          <linearGradient id="gc-atrium-warm" x1="80%" y1="10%" x2="26%" y2="90%">
            <stop offset="0%" stopColor="#fef3c7" stopOpacity="0.40" />
            <stop offset="32%" stopColor="#f59e0b" stopOpacity="0.18" />
            <stop offset="75%" stopColor="#d97706" stopOpacity="0.06" />
            <stop offset="100%" stopColor="#d97706" stopOpacity="0" />
          </linearGradient>

          {/* Skylights */}
          <linearGradient id="gc-sky-left" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#f0f9ff" stopOpacity="0.82" />
            <stop offset="55%" stopColor="#93c5fd" stopOpacity="0.42" />
            <stop offset="100%" stopColor="#2d81ff" stopOpacity="0.12" />
          </linearGradient>
          <linearGradient id="gc-sky-right" x1="100%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#fffbeb" stopOpacity="0.76" />
            <stop offset="55%" stopColor="#fde68a" stopOpacity="0.36" />
            <stop offset="100%" stopColor="#d97706" stopOpacity="0.10" />
          </linearGradient>

          {/* 3D Concrete column shading: dark front face + lit side return */}
          <linearGradient id="gc-col-front-l" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#242933" />
            <stop offset="35%" stopColor="#14171d" />
            <stop offset="100%" stopColor="#0b0c10" />
          </linearGradient>
          <linearGradient id="gc-col-side-l" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#bae6fd" stopOpacity="0.42" />
            <stop offset="28%" stopColor="#4b6382" stopOpacity="0.55" />
            <stop offset="72%" stopColor="#1d232d" stopOpacity="0.90" />
            <stop offset="100%" stopColor="#141820" />
          </linearGradient>

          <linearGradient id="gc-col-front-r" x1="100%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#2c2620" />
            <stop offset="35%" stopColor="#171513" />
            <stop offset="100%" stopColor="#0b0b0d" />
          </linearGradient>
          <linearGradient id="gc-col-side-r" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#fef3c7" stopOpacity="0.38" />
            <stop offset="28%" stopColor="#6b5842" stopOpacity="0.50" />
            <stop offset="72%" stopColor="#241f1a" stopOpacity="0.90" />
            <stop offset="100%" stopColor="#161412" />
          </linearGradient>

          {/* Mezzanine & wall concrete gradients */}
          <linearGradient id="gc-wall-l" x1="0%" y1="0%" x2="100%" y2="40%">
            <stop offset="0%" stopColor="#1c212b" stopOpacity="0.88" />
            <stop offset="100%" stopColor="#0d0e12" stopOpacity="0.95" />
          </linearGradient>
          <linearGradient id="gc-wall-r" x1="100%" y1="0%" x2="0%" y2="40%">
            <stop offset="0%" stopColor="#241f1a" stopOpacity="0.88" />
            <stop offset="100%" stopColor="#0e0d0c" stopOpacity="0.95" />
          </linearGradient>

          {/* Suspended frosted glass plates */}
          <linearGradient id="gc-plate-grad" x1="0%" y1="0%" x2="25%" y2="100%">
            <stop offset="0%" stopColor="#ffffff" stopOpacity="0.24" />
            <stop offset="45%" stopColor="#cbd5e1" stopOpacity="0.11" />
            <stop offset="100%" stopColor="#ffffff" stopOpacity="0.03" />
          </linearGradient>

          {/* Floor specular pools */}
          <radialGradient id="gc-pool-blue" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#bae6fd" stopOpacity="0.34" />
            <stop offset="42%" stopColor="#59a7ff" stopOpacity="0.16" />
            <stop offset="100%" stopColor="#2d81ff" stopOpacity="0" />
          </radialGradient>
          <radialGradient id="gc-pool-warm" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#fef3c7" stopOpacity="0.28" />
            <stop offset="42%" stopColor="#f59e0b" stopOpacity="0.12" />
            <stop offset="100%" stopColor="#f59e0b" stopOpacity="0" />
          </radialGradient>

          {/* Floor glossy bounce gradient — starts at exact back-wall #07080b so horizon blends seamlessly */}
          <linearGradient id="gc-floor-sheen" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#07080b" stopOpacity="1" />
            <stop offset="16%" stopColor="#090b0f" stopOpacity="0.96" />
            <stop offset="42%" stopColor="#12151c" stopOpacity="0.86" />
            <stop offset="76%" stopColor="#161a22" stopOpacity="0.78" />
            <stop offset="100%" stopColor="#0a0b0e" stopOpacity="0.98" />
          </linearGradient>

          {/* Soft vertical fade for floor slab joints so they dissolve into the dark back wall */}
          <linearGradient id="gc-floor-lines-fade" x1="0%" y1="605" x2="0%" y2="800" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#ffffff" stopOpacity="0" />
            <stop offset="24%" stopColor="#ffffff" stopOpacity="0.08" />
            <stop offset="70%" stopColor="#ffffff" stopOpacity="0.15" />
            <stop offset="100%" stopColor="#ffffff" stopOpacity="0.18" />
          </linearGradient>

          {/* Soft back-wall ambient glow behind hero typography */}
          <radialGradient id="gc-backwall-aura" cx="50%" cy="46%" r="52%">
            <stop offset="0%" stopColor="#2d81ff" stopOpacity="0.14" />
            <stop offset="52%" stopColor="#74aaff" stopOpacity="0.05" />
            <stop offset="100%" stopColor="#07080b" stopOpacity="0" />
          </radialGradient>

          {/* Subtle architectural concrete micro-grain */}
          <filter id="gc-concrete-noise" x="0%" y="0%" width="100%" height="100%">
            <feTurbulence type="fractalNoise" baseFrequency="0.75" numOctaves="2" seed="7" result="noise" />
            <feColorMatrix type="saturate" values="0" in="noise" result="mono" />
            <feComponentTransfer in="mono" result="faint">
              <feFuncA type="linear" slope="0.045" />
            </feComponentTransfer>
          </filter>

          <filter id="gc-atrium-blur" x="-25%" y="-25%" width="150%" height="150%">
            <feGaussianBlur stdDeviation="30" />
          </filter>
          <filter id="gc-floor-blur" x="-20%" y="-20%" width="140%" height="140%">
            <feGaussianBlur stdDeviation="10" />
          </filter>

          {/* Colored museum spotlight gradients */}
          <linearGradient id="gc-spot-blue" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#74aaff" stopOpacity="0.62" />
            <stop offset="48%" stopColor="#2d81ff" stopOpacity="0.22" />
            <stop offset="100%" stopColor="#2d81ff" stopOpacity="0" />
          </linearGradient>
          <linearGradient id="gc-spot-violet" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#a78bfa" stopOpacity="0.56" />
            <stop offset="48%" stopColor="#8b5cf6" stopOpacity="0.20" />
            <stop offset="100%" stopColor="#8b5cf6" stopOpacity="0" />
          </linearGradient>
          <linearGradient id="gc-spot-cyan" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#38bdf8" stopOpacity="0.56" />
            <stop offset="48%" stopColor="#0284c7" stopOpacity="0.18" />
            <stop offset="100%" stopColor="#0284c7" stopOpacity="0" />
          </linearGradient>
          <linearGradient id="gc-spot-amber" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#fde68a" stopOpacity="0.56" />
            <stop offset="48%" stopColor="#f59e0b" stopOpacity="0.18" />
            <stop offset="100%" stopColor="#f59e0b" stopOpacity="0" />
          </linearGradient>

          {/* Interactive 3D plate highlight & central tracking amber spotlight */}
          <linearGradient id="gc-plate-lit-grad" x1="15%" y1="0%" x2="85%" y2="100%">
            <stop offset="0%" stopColor="#fef3c7" stopOpacity="0.52" />
            <stop offset="45%" stopColor="#fde68a" stopOpacity="0.22" />
            <stop offset="100%" stopColor="#2d81ff" stopOpacity="0.08" />
          </linearGradient>
          <radialGradient id="gc-3d-amber-halo" cx="50%" cy="46%" r="50%">
            <stop offset="0%" stopColor="#fef3c7" stopOpacity="0.55" />
            <stop offset="38%" stopColor="#fbbf24" stopOpacity="0.24" />
            <stop offset="72%" stopColor="#f59e0b" stopOpacity="0.08" />
            <stop offset="100%" stopColor="#f59e0b" stopOpacity="0" />
          </radialGradient>
          <radialGradient id="gc-spot-circle-impact" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#fef9c3" stopOpacity="0.34" />
            <stop offset="68%" stopColor="#fde68a" stopOpacity="0.22" />
            <stop offset="92%" stopColor="#fbbf24" stopOpacity="0.28" />
            <stop offset="100%" stopColor="#f59e0b" stopOpacity="0" />
          </radialGradient>
          <linearGradient
            id="gc-mouse-amber-beam"
            x1={spotOriginX}
            y1={spotOriginY}
            x2={targetX}
            y2={targetY}
            gradientUnits="userSpaceOnUse"
          >
            <stop offset="0%" stopColor="#fef3c7" stopOpacity="0.48" />
            <stop offset="45%" stopColor="#fbbf24" stopOpacity="0.22" />
            <stop offset="88%" stopColor="#f59e0b" stopOpacity="0.08" />
            <stop offset="100%" stopColor="#f59e0b" stopOpacity="0" />
          </linearGradient>

          <clipPath id="gc-floor-clip">
            <polygon points="0,705 460,605 980,605 1440,705 1440,800 0,800" />
          </clipPath>
          <clipPath id="gc-backwall-clip">
            <rect x="460" y="160" width="520" height="445" />
          </clipPath>
          <clipPath id="gc-leftwall-clip">
            <polygon points="0,0 460,210 460,605 0,705" />
          </clipPath>
          <clipPath id="gc-rightwall-clip">
            <polygon points="1440,0 980,210 980,605 1440,705" />
          </clipPath>
          <clipPath id="gc-front-cols-clip">
            <polygon points="334,26 378,26 398,48 398,640 378,648 334,648" />
            <polygon points="1062,26 1106,26 1106,648 1062,648 1042,640 1042,48" />
          </clipPath>
        </defs>

        {/* Full-width side aisles & back wall meeting cleanly at rear columns (460..980, y=605) */}
        <polygon points="0,0 460,210 460,605 0,705" fill="url(#gc-wall-l)" />
        <polygon points="1440,0 980,210 980,605 1440,705" fill="url(#gc-wall-r)" />
        {/* Back alcove wall between rear columns + subtle luminous gallery aura */}
        <rect x="460" y="210" width="520" height="395" fill="#07080b" />
        <rect x="460" y="210" width="520" height="395" fill="url(#gc-backwall-aura)" className="gc-beam-breathe-a" />

        {/* 3D Mezzanine balcony beams with lit soffits & architectural LED strips */}
        <g>
          <polygon points="0,165 352,272 352,338 0,286" fill="#171b23" stroke="rgba(147,197,253,0.16)" strokeWidth="0.8" />
          <polygon points="0,286 352,338 332,350 0,305" fill="#0a0c10" />
          <line x1="0" y1="286" x2="352" y2="338" stroke="#74aaff" strokeWidth="1.2" opacity="0.55" className="gc-led-accent" />

          <polygon points="1440,165 1088,272 1088,338 1440,286" fill="#1b1815" stroke="rgba(253,230,138,0.14)" strokeWidth="0.8" />
          <polygon points="1440,286 1088,338 1108,350 1440,305" fill="#0b0a09" />
          <line x1="1440" y1="286" x2="1088" y2="338" stroke="#fde68a" strokeWidth="1.2" opacity="0.48" className="gc-led-accent" />
        </g>

        {/* Twin recessed skylights with deep concrete reveals */}
        <g>
          <polygon points="120,0 278,0 398,136 268,136" fill="url(#gc-sky-left)" />
          <polygon points="120,0 268,136 250,148 92,0" fill="#1c2430" opacity="0.85" />
          <polygon points="278,0 398,136 398,150 268,136" fill="#2c3a4f" opacity="0.7" />

          <polygon points="1320,0 1162,0 1042,136 1172,136" fill="url(#gc-sky-right)" />
          <polygon points="1320,0 1172,136 1190,148 1348,0" fill="#2a2219" opacity="0.85" />
          <polygon points="1162,0 1042,136 1042,150 1172,136" fill="#423526" opacity="0.7" />
        </g>

        {/* Crossing volumetric light beams with soft atmospheric diffusion & breathing */}
        <g style={{ mixBlendMode: 'screen' }} filter="url(#gc-atrium-blur)">
          <polygon points="338,136 436,136 1068,672 868,672" fill="url(#gc-atrium-blue)" className="gc-beam-breathe-a" />
          <polygon points="1102,136 1004,136 572,672 372,672" fill="url(#gc-atrium-warm)" className="gc-beam-breathe-b" />
        </g>

        {/* Suspended dust motes catching the crossing light beams */}
        <g style={{ mixBlendMode: 'screen' }}>
          {[
            { cx: 430, cy: 235, r: 1.4, fill: '#bae6fd', delay: '0s', dur: '11s' },
            { cx: 495, cy: 310, r: 1.1, fill: '#e0f2fe', delay: '1.8s', dur: '13s' },
            { cx: 560, cy: 265, r: 1.6, fill: '#bae6fd', delay: '3.2s', dur: '10s' },
            { cx: 615, cy: 385, r: 1.2, fill: '#e0f2fe', delay: '0.7s', dur: '14s' },
            { cx: 690, cy: 340, r: 1.5, fill: '#fef3c7', delay: '2.4s', dur: '12s' },
            { cx: 745, cy: 420, r: 1.3, fill: '#e0f2fe', delay: '4.1s', dur: '11s' },
            { cx: 810, cy: 295, r: 1.6, fill: '#fde68a', delay: '1.1s', dur: '13s' },
            { cx: 875, cy: 365, r: 1.2, fill: '#fef3c7', delay: '2.9s', dur: '10s' },
            { cx: 930, cy: 255, r: 1.4, fill: '#fde68a', delay: '0.4s', dur: '12s' },
            { cx: 995, cy: 330, r: 1.1, fill: '#fef3c7', delay: '3.6s', dur: '14s' },
            { cx: 515, cy: 485, r: 1.4, fill: '#fde68a', delay: '1.5s', dur: '11s' },
            { cx: 645, cy: 525, r: 1.2, fill: '#bae6fd', delay: '2.7s', dur: '13s' },
            { cx: 785, cy: 510, r: 1.5, fill: '#bae6fd', delay: '0.9s', dur: '12s' },
            { cx: 895, cy: 470, r: 1.3, fill: '#fde68a', delay: '3.1s', dur: '10s' },
          ].map((m, idx) => (
            <circle
              key={`mote-${idx}`}
              cx={m.cx}
              cy={m.cy}
              r={m.r}
              fill={m.fill}
              className="gc-dust-mote"
              style={{ animationDelay: m.delay, animationDuration: m.dur }}
            />
          ))}
        </g>

        {/* Full-width glossy concrete floor extending to the back wall & side walls */}
        <polygon points="0,705 460,605 980,605 1440,705 1440,800 0,800" fill="url(#gc-floor-sheen)" />

        <g clipPath="url(#gc-floor-clip)">
          {/* Subtle inverted column reflections in the polished floor */}
          <g opacity="0.28" filter="url(#gc-floor-blur)">
            <polygon points="334,648 398,640 392,800 318,800" fill="#1e293b" />
            <polygon points="1042,640 1106,648 1122,800 1048,800" fill="#29221a" />
          </g>

          {/* Crossing light pools on floor breathing in sync with skylight beams */}
          <ellipse cx="940" cy="672" rx="185" ry="36" fill="url(#gc-pool-blue)" className="gc-beam-breathe-a" />
          <ellipse cx="500" cy="672" rx="185" ry="36" fill="url(#gc-pool-warm)" className="gc-beam-breathe-b" />

          {/* Perspective 1px concrete slab joints fading smoothly into back shadow */}
          <g stroke="url(#gc-floor-lines-fade)" strokeWidth="0.75">
            <line x1="0" y1="636" x2="1440" y2="636" opacity="0.55" />
            <line x1="0" y1="674" x2="1440" y2="674" opacity="0.75" />
            <line x1="0" y1="728" x2="1440" y2="728" opacity="0.90" />
            <line x1="525" y1="605" x2="0" y2="758" />
            <line x1="590" y1="605" x2="145" y2="800" />
            <line x1="655" y1="605" x2="433" y2="800" />
            <line x1="720" y1="605" x2="720" y2="800" />
            <line x1="785" y1="605" x2="1007" y2="800" />
            <line x1="850" y1="605" x2="1295" y2="800" />
            <line x1="915" y1="605" x2="1440" y2="758" />
          </g>
        </g>

        {/* Rear 3D concrete columns sitting ON TOP of the floor */}
        <g opacity="0.88">
          <ellipse cx="476" cy="609" rx="22" ry="5" fill="#040507" opacity="0.8" filter="url(#gc-floor-blur)" />
          {/* Left rear column: front + lit right return */}
          <polygon points="460,192 484,192 484,608 460,608" fill="url(#gc-col-front-l)" />
          <polygon points="484,192 496,204 496,605 484,608" fill="url(#gc-col-side-l)" opacity="0.65" />
          <line x1="484" y1="192" x2="484" y2="608" stroke="rgba(186,230,253,0.28)" strokeWidth="0.8" />

          <ellipse cx="964" cy="609" rx="22" ry="5" fill="#040507" opacity="0.8" filter="url(#gc-floor-blur)" />
          {/* Right rear column: front + lit left return */}
          <polygon points="956,192 980,192 980,608 956,608" fill="url(#gc-col-front-r)" />
          <polygon points="944,204 956,192 956,608 944,605" fill="url(#gc-col-side-r)" opacity="0.65" />
          <line x1="956" y1="192" x2="956" y2="608" stroke="rgba(253,230,138,0.24)" strokeWidth="0.8" />
        </g>

        {/* Background spotlight impact clipped per surface; seamY pivot guarantees zero gap between wall and floor */}
        {showMouseSpot ? (
          <g style={{ mixBlendMode: 'screen' }}>
            {/* Back wall (frontal circle, anchored at seamY when cursor is on floor) */}
            <g clipPath="url(#gc-backwall-clip)">
              <g
                style={
                  isOnFloor
                    ? { transformOrigin: `${targetX}px ${seamY}px`, transform: 'scaleY(1.9)' }
                    : undefined
                }
              >
                <ellipse cx={targetX} cy={targetY} rx={82} ry={isOnFloor ? 40 : 82} fill="url(#gc-3d-amber-halo)" filter="url(#gc-floor-blur)" opacity="0.65" />
                <ellipse cx={targetX} cy={targetY} rx={56} ry={isOnFloor ? 28 : 56} fill="url(#gc-spot-circle-impact)" stroke="rgba(254, 240, 138, 0.42)" strokeWidth="1.2" />
              </g>
            </g>

            {/* Left wall (perspective vertical ellipse) */}
            <g clipPath="url(#gc-leftwall-clip)">
              <g style={{ transformOrigin: `${targetX}px ${isOnFloor ? seamY : targetY}px`, transform: isOnFloor ? 'skewY(-12deg) scaleY(2.2)' : 'skewY(-12deg)' }}>
                <ellipse cx={targetX} cy={targetY} rx={54} ry={isOnFloor ? 36 : 96} fill="url(#gc-3d-amber-halo)" filter="url(#gc-floor-blur)" opacity="0.65" />
                <ellipse cx={targetX} cy={targetY} rx={38} ry={isOnFloor ? 24 : 66} fill="url(#gc-spot-circle-impact)" stroke="rgba(254, 240, 138, 0.42)" strokeWidth="1.2" />
              </g>
            </g>

            {/* Right wall (perspective vertical ellipse) */}
            <g clipPath="url(#gc-rightwall-clip)">
              <g style={{ transformOrigin: `${targetX}px ${isOnFloor ? seamY : targetY}px`, transform: isOnFloor ? 'skewY(12deg) scaleY(2.2)' : 'skewY(12deg)' }}>
                <ellipse cx={targetX} cy={targetY} rx={54} ry={isOnFloor ? 36 : 96} fill="url(#gc-3d-amber-halo)" filter="url(#gc-floor-blur)" opacity="0.65" />
                <ellipse cx={targetX} cy={targetY} rx={38} ry={isOnFloor ? 24 : 66} fill="url(#gc-spot-circle-impact)" stroke="rgba(254, 240, 138, 0.42)" strokeWidth="1.2" />
              </g>
            </g>

            {/* Floor (anchored at exact seamY when cursor is on wall so both halves meet pixel-for-pixel at the baseboard) */}
            <g clipPath="url(#gc-floor-clip)">
              <g
                style={{
                  transformOrigin: `${targetX}px ${isOnFloor ? targetY : seamY}px`,
                  transform: isOnFloor
                    ? `skewY(${seamSkewY}deg)`
                    : `skewY(${seamSkewY}deg) scaleY(0.42)`,
                }}
              >
                <ellipse
                  cx={targetX}
                  cy={targetY}
                  rx={wallRx * 1.45}
                  ry={isOnFloor ? (isSideZone ? 36 : 42) : wallRy * 1.45}
                  fill="url(#gc-3d-amber-halo)"
                  filter="url(#gc-floor-blur)"
                  opacity="0.65"
                />
                <ellipse
                  cx={targetX}
                  cy={targetY}
                  rx={wallRx}
                  ry={isOnFloor ? (isSideZone ? 24 : 28) : wallRy}
                  fill="url(#gc-spot-circle-impact)"
                  stroke="rgba(254, 240, 138, 0.42)"
                  strokeWidth="1.2"
                />
              </g>
            </g>
          </g>
        ) : null}

        {/* Front 3D brutalist concrete columns sitting ON TOP of the floor */}
        <g>
          {/* Left column ground contact shadow & ambient occlusion */}
          <polygon points="326,646 398,640 328,678 270,672" fill="#040507" opacity="0.78" filter="url(#gc-floor-blur)" />
          <line x1="334" y1="648" x2="378" y2="648" stroke="#030406" strokeWidth="2.4" />
          <line x1="378" y1="648" x2="398" y2="640" stroke="#030406" strokeWidth="2.0" />
          {/* Left front face (shadowed concrete) */}
          <polygon points="334,26 378,26 378,648 334,648" fill="url(#gc-col-front-l)" />
          {/* Left column 3D inner side face catching skylight */}
          <polygon points="378,26 398,48 398,640 378,648" fill="url(#gc-col-side-l)" />
          {/* Specular rim highlight along the lit edge */}
          <line x1="378" y1="26" x2="378" y2="648" stroke="rgba(186,230,253,0.52)" strokeWidth="1.2" />
          <line x1="334" y1="26" x2="334" y2="648" stroke="rgba(255,255,255,0.08)" strokeWidth="0.8" />

          {/* Right column ground contact shadow & ambient occlusion */}
          <polygon points="1042,640 1114,646 1170,672 1112,678" fill="#040507" opacity="0.78" filter="url(#gc-floor-blur)" />
          <line x1="1062" y1="648" x2="1106" y2="648" stroke="#030406" strokeWidth="2.4" />
          <line x1="1042" y1="640" x2="1062" y2="648" stroke="#030406" strokeWidth="2.0" />
          {/* Right front face */}
          <polygon points="1062,26 1106,26 1106,648 1062,648" fill="url(#gc-col-front-r)" />
          {/* Right column 3D inner side face catching warm skylight */}
          <polygon points="1042,48 1062,26 1062,648 1042,640" fill="url(#gc-col-side-r)" />
          {/* Warm specular rim highlight */}
          <line x1="1062" y1="26" x2="1062" y2="648" stroke="rgba(253,230,138,0.46)" strokeWidth="1.2" />
          <line x1="1106" y1="26" x2="1106" y2="648" stroke="rgba(255,255,255,0.08)" strokeWidth="0.8" />
        </g>

        {/* Suspended gallery plates with wall cast shadows */}
        <g>
          {allPlates.map((p) => {
            const isLeft = p.side === 'left';
            const shadowDx = isLeft ? -5 : 5;

            return (
              <g key={p.id} opacity={p.o}>
                <circle
                  cx={(p.x1 + p.x2) / 2}
                  cy={322}
                  r={2.2}
                  fill={isLeft ? '#93c5fd' : '#fde68a'}
                  opacity={0.55}
                />
                <line x1={p.x1 + 5} y1={322} x2={p.x1 + 5} y2={p.y1} stroke="rgba(255,255,255,0.24)" strokeWidth="0.6" />
                <line x1={p.x2 - 5} y1={322} x2={p.x2 - 5} y2={p.y2} stroke="rgba(255,255,255,0.24)" strokeWidth="0.6" />
                <polygon
                  points={`${p.x1 + shadowDx},${p.y1 + 6} ${p.x2 + shadowDx},${p.y2 + 6} ${p.x2 + shadowDx},${p.y2 + p.h2 + 8} ${p.x1 + shadowDx},${p.y1 + p.h1 + 8}`}
                  fill="#040507"
                  opacity={0.55}
                />
                <polygon
                  points={`${p.x1},${p.y1} ${p.x2},${p.y2} ${p.x2},${p.y2 + p.h2} ${p.x1},${p.y1 + p.h1}`}
                  fill="url(#gc-plate-grad)"
                  stroke="rgba(226,232,240,0.34)"
                  strokeWidth={0.85}
                />
              </g>
            );
          })}
        </g>

        {/* Central ceiling yellow spotlight: column hit + volumetric beam + physical rotating fixture */}
        <g style={{ mixBlendMode: 'screen' }}>
          {showMouseSpot ? (
            <>
              {/* Portion of light hitting the front 3D columns directly */}
              <g clipPath="url(#gc-front-cols-clip)">
                <ellipse
                  cx={targetX}
                  cy={targetY}
                  rx={54}
                  ry={62}
                  fill="url(#gc-spot-circle-impact)"
                  stroke="rgba(254, 240, 138, 0.52)"
                  strokeWidth="1.2"
                  opacity="0.95"
                />
              </g>
              <polygon
                points={`${mouthX - perpX * 8},${mouthY - perpY * 8} ${mouthX + perpX * 8},${mouthY + perpY * 8} ${targetX + perpX * beamHalfWidth},${targetY + perpY * beamHalfWidth} ${targetX - perpX * beamHalfWidth},${targetY - perpY * beamHalfWidth}`}
                fill="url(#gc-mouse-amber-beam)"
                filter="url(#gc-atrium-blur)"
              />
            </>
          ) : null}
        </g>

        {/* Physical rotating ceiling spotlight housing */}
        <g>
          {/* Fixed ceiling stem & yoke mount */}
          <rect x={spotOriginX - 10} y={10} width={20} height={6} rx={1} fill="#14161b" stroke="rgba(255,255,255,0.2)" strokeWidth="0.8" />
          <line x1={spotOriginX} y1={16} x2={spotOriginX} y2={spotOriginY - 10} stroke="rgba(255,255,255,0.25)" strokeWidth="2.4" />
          <circle cx={spotOriginX} cy={spotOriginY} r={3} fill="#9ca3af" />

          {/* Rotating spotlight barrel pointing at target */}
          <g transform={`translate(${spotOriginX}, ${spotOriginY}) rotate(${showMouseSpot ? spotAngleDeg : 0})`}>
            <rect x={-10} y={-11} width={20} height={22} rx={2} fill="#16181d" stroke="rgba(255,255,255,0.26)" strokeWidth="0.9" />
            <line x1={-9} y1={-4} x2={9} y2={-4} stroke="rgba(255,255,255,0.14)" strokeWidth="0.8" />
            <line x1={-9} y1={2} x2={9} y2={2} stroke="rgba(255,255,255,0.14)" strokeWidth="0.8" />
            <polygon points="-10,11 10,11 13,16 -13,16" fill="#0d0e12" stroke="rgba(253,230,138,0.45)" strokeWidth="0.9" />
            <ellipse
              cx={0}
              cy={15.5}
              rx={9.5}
              ry={3}
              fill={showMouseSpot ? '#fef3c7' : '#fde68a'}
              opacity={showMouseSpot ? 0.96 : 0.45}
            />
          </g>
        </g>

        {/* Animated colored museum spotlights sweeping over the side plates */}
        <g style={{ mixBlendMode: 'screen' }}>
          {[
            { cx: 52, cy: 322, spread: 64, len: 295, fill: 'url(#gc-spot-blue)', dot: '#74aaff', cls: 'gc-spot-beam-a', delay: '0s' },
            { cx: 152, cy: 322, spread: 54, len: 265, fill: 'url(#gc-spot-violet)', dot: '#a78bfa', cls: 'gc-spot-beam-b', delay: '1.1s' },
            { cx: 238, cy: 322, spread: 44, len: 240, fill: 'url(#gc-spot-cyan)', dot: '#38bdf8', cls: 'gc-spot-beam-a', delay: '2.2s' },
            { cx: 1388, cy: 322, spread: 64, len: 295, fill: 'url(#gc-spot-amber)', dot: '#fde68a', cls: 'gc-spot-beam-b', delay: '0.4s' },
            { cx: 1288, cy: 322, spread: 54, len: 265, fill: 'url(#gc-spot-blue)', dot: '#74aaff', cls: 'gc-spot-beam-a', delay: '1.6s' },
            { cx: 1202, cy: 322, spread: 44, len: 240, fill: 'url(#gc-spot-violet)', dot: '#a78bfa', cls: 'gc-spot-beam-b', delay: '2.7s' },
          ].map((s, idx) => (
            <g key={`spot-${idx}`}>
              <circle cx={s.cx} cy={s.cy} r={3} fill={s.dot} opacity="0.85" />
              <g
                className={s.cls}
                style={{
                  transformOrigin: `${s.cx}px ${s.cy}px`,
                  animationDelay: s.delay,
                }}
              >
                <polygon
                  points={`${s.cx - 3},${s.cy} ${s.cx + 3},${s.cy} ${s.cx + s.spread},${s.cy + s.len} ${s.cx - s.spread},${s.cy + s.len}`}
                  fill={s.fill}
                  filter="url(#gc-floor-blur)"
                />
              </g>
            </g>
          ))}
        </g>

        {/* Subtle micro-grain overlay across the concrete scene */}
        <rect x="0" y="0" width="1440" height="800" filter="url(#gc-concrete-noise)" opacity="0.7" />
      </svg>

      {/* Tablet & Mobile portrait-tuned RTX Crossed-Light Atrium */}
      <svg
        viewBox="0 0 600 900"
        preserveAspectRatio="none"
        className="block h-full w-full lg:hidden"
      >
        <defs>
          <linearGradient id="gc-mob-atrium-blue" x1="18%" y1="8%" x2="82%" y2="86%">
            <stop offset="0%" stopColor="#e0f2fe" stopOpacity="0.44" />
            <stop offset="45%" stopColor="#59a7ff" stopOpacity="0.20" />
            <stop offset="100%" stopColor="#2d81ff" stopOpacity="0" />
          </linearGradient>
          <linearGradient id="gc-mob-atrium-warm" x1="82%" y1="8%" x2="18%" y2="86%">
            <stop offset="0%" stopColor="#fef3c7" stopOpacity="0.36" />
            <stop offset="45%" stopColor="#f59e0b" stopOpacity="0.16" />
            <stop offset="100%" stopColor="#d97706" stopOpacity="0" />
          </linearGradient>
          <linearGradient id="gc-mob-col-front-l" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#222730" />
            <stop offset="45%" stopColor="#12151b" />
            <stop offset="100%" stopColor="#090a0d" />
          </linearGradient>
          <linearGradient id="gc-mob-col-front-r" x1="100%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#28231e" />
            <stop offset="45%" stopColor="#151311" />
            <stop offset="100%" stopColor="#09090b" />
          </linearGradient>
          <linearGradient id="gc-mob-col-side-l" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#bae6fd" stopOpacity="0.44" />
            <stop offset="45%" stopColor="#334155" stopOpacity="0.62" />
            <stop offset="100%" stopColor="#141820" />
          </linearGradient>
          <linearGradient id="gc-mob-col-side-r" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#fef3c7" stopOpacity="0.38" />
            <stop offset="45%" stopColor="#44382c" stopOpacity="0.58" />
            <stop offset="100%" stopColor="#161412" />
          </linearGradient>
          <linearGradient id="gc-mob-floor-sheen" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#07080b" stopOpacity="1" />
            <stop offset="22%" stopColor="#0c0e13" stopOpacity="0.94" />
            <stop offset="62%" stopColor="#141821" stopOpacity="0.82" />
            <stop offset="100%" stopColor="#090a0d" stopOpacity="0.98" />
          </linearGradient>
          <linearGradient id="gc-mob-floor-fade" x1="0%" y1="670" x2="0%" y2="900" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#ffffff" stopOpacity="0" />
            <stop offset="30%" stopColor="#ffffff" stopOpacity="0.08" />
            <stop offset="80%" stopColor="#ffffff" stopOpacity="0.16" />
          </linearGradient>
          <clipPath id="gc-mob-floor-clip">
            <polygon points="0,735 160,670 440,670 600,735 600,900 0,900" />
          </clipPath>
          <filter id="gc-mob-atrium-blur" x="-15%" y="-15%" width="130%" height="130%">
            <feGaussianBlur stdDeviation="14" />
          </filter>
        </defs>

        {/* Side walls & dark back alcove */}
        <polygon points="0,0 160,180 160,670 0,735" fill="#0d0f13" />
        <polygon points="600,0 440,180 440,670 600,735" fill="#0f0e0d" />
        <rect x="160" y="180" width="280" height="490" fill="#07080b" />

        {/* Skylights */}
        <polygon points="24,0 132,0 186,92 98,92" fill="rgba(186,230,253,0.30)" stroke="rgba(147,197,253,0.45)" strokeWidth="0.9" />
        <polygon points="576,0 468,0 414,92 502,92" fill="rgba(253,230,138,0.24)" stroke="rgba(253,230,138,0.40)" strokeWidth="0.9" />

        {/* Crossed volumetric beams + central gently swaying amber spotlight */}
        <g style={{ mixBlendMode: 'screen' }} filter="url(#gc-mob-atrium-blur)">
          <polygon points="74,100 150,100 500,765 365,765" fill="url(#gc-mob-atrium-blue)" />
          <polygon points="526,100 450,100 235,765 100,765" fill="url(#gc-mob-atrium-warm)" />
        </g>
        <g style={{ mixBlendMode: 'screen' }}>
          <circle cx="300" cy="24" r="3.5" fill="#fde68a" opacity="0.75" />
          <g className="gc-spot-beam-a" style={{ transformOrigin: '300px 24px' }}>
            <polygon points="295,24 305,24 368,620 232,620" fill="url(#gc-spot-amber)" filter="url(#gc-mob-atrium-blur)" opacity="0.45" />
          </g>
        </g>

        {/* Subtle side gallery plates + colored spotlights for tablet/mobile */}
        <g opacity="0.75">
          {[
            { x1: 68, y1: 425, x2: 102, y2: 432, h1: 112, h2: 96 },
            { x1: 114, y1: 436, x2: 140, y2: 441, h1: 86, h2: 74 },
            { x1: 498, y1: 432, x2: 532, y2: 425, h1: 96, h2: 112 },
            { x1: 460, y1: 441, x2: 486, y2: 436, h1: 74, h2: 86 },
          ].map((p, idx) => (
            <g key={`mob-p-${idx}`}>
              <line x1={p.x1 + 3} y1={285} x2={p.x1 + 3} y2={p.y1} stroke="rgba(255,255,255,0.20)" strokeWidth="0.6" />
              <line x1={p.x2 - 3} y1={285} x2={p.x2 - 3} y2={p.y2} stroke="rgba(255,255,255,0.20)" strokeWidth="0.6" />
              <polygon
                points={`${p.x1},${p.y1} ${p.x2},${p.y2} ${p.x2},${p.y2 + p.h2} ${p.x1},${p.y1 + p.h1}`}
                fill="url(#gc-plate-grad)"
                stroke="rgba(226,232,240,0.28)"
                strokeWidth="0.75"
              />
            </g>
          ))}
        </g>

        {/* Continuous glossy floor fading seamlessly into back wall */}
        <polygon points="0,735 160,670 440,670 600,735 600,900 0,900" fill="url(#gc-mob-floor-sheen)" />
        <g clipPath="url(#gc-mob-floor-clip)">
          <ellipse cx="420" cy="765" rx="110" ry="24" fill="rgba(89,167,255,0.22)" />
          <ellipse cx="180" cy="765" rx="110" ry="24" fill="rgba(251,191,36,0.18)" />
          <g stroke="url(#gc-mob-floor-fade)" strokeWidth="0.75">
            <line x1="0" y1="712" x2="600" y2="712" opacity="0.6" />
            <line x1="0" y1="774" x2="600" y2="774" opacity="0.85" />
            <line x1="215" y1="670" x2="70" y2="900" />
            <line x1="300" y1="670" x2="300" y2="900" />
            <line x1="385" y1="670" x2="530" y2="900" />
          </g>
        </g>

        {/* Rear columns sitting on back floor */}
        <g opacity="0.85">
          <polygon points="146,170 162,170 162,674 146,674" fill="url(#gc-mob-col-front-l)" />
          <polygon points="162,170 170,180 170,670 162,674" fill="url(#gc-mob-col-side-l)" opacity="0.6" />
          <polygon points="438,170 454,170 454,674 438,674" fill="url(#gc-mob-col-front-r)" />
          <polygon points="430,180 438,170 438,674 430,670" fill="url(#gc-mob-col-side-r)" opacity="0.6" />
        </g>

        {/* Front 3D framing columns near edges so center UI has full breathing room */}
        <g>
          <polygon points="18,16 44,16 44,724 18,724" fill="url(#gc-mob-col-front-l)" />
          <polygon points="44,16 56,28 56,718 44,724" fill="url(#gc-mob-col-side-l)" />
          <line x1="44" y1="16" x2="44" y2="724" stroke="rgba(186,230,253,0.48)" strokeWidth="1" />

          <polygon points="556,16 582,16 582,724 556,724" fill="url(#gc-mob-col-front-r)" />
          <polygon points="544,28 556,16 556,724 544,718" fill="url(#gc-mob-col-side-r)" />
          <line x1="556" y1="16" x2="556" y2="724" stroke="rgba(253,230,138,0.42)" strokeWidth="1" />
        </g>
      </svg>

      {/* Soft dark center vignette so typography & controls stay crisp */}
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_48%_40%_at_center,var(--bg)_16%,transparent_100%)] opacity-75" />
    </div>
  );
}

export function LandingHome({
  loadError,
  onOpenByQuery,
}: LandingHomeProps) {
  const [lang] = useLang();
  const isEs = lang === 'es';

  const heroRef = useRef<HTMLElement | null>(null);
  const downloadMenuRef = useRef<HTMLDivElement | null>(null);
  const [downloadMenuOpen, setDownloadMenuOpen] = useState(false);
  const [pointerSvg, setPointerSvg] = useState<{ x: number; y: number; active: boolean }>({
    x: 720,
    y: 520,
    active: false,
  });

  useEffect(() => {
    if (!downloadMenuOpen) return;
    const onPointerDown = (event: MouseEvent) => {
      if (downloadMenuRef.current && !downloadMenuRef.current.contains(event.target as Node)) {
        setDownloadMenuOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setDownloadMenuOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [downloadMenuOpen]);

  const [finderInput, setFinderInput] = useState('');
  const [finderError, setFinderError] = useState<string | null>(null);

  const handleHeroMouseMove = (event: React.MouseEvent<HTMLElement>) => {
    const el = heroRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    const x = Math.max(0, Math.min(1440, ((event.clientX - rect.left) / rect.width) * 1440));
    const y = Math.max(54, Math.min(800, ((event.clientY - rect.top) / rect.height) * 800));
    setPointerSvg({ x, y, active: true });
  };

  const handleFindSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    const raw = finderInput.trim();
    if (!raw) {
      setFinderError(
        isEs
          ? 'Escribe el alias de la galería o pega el enlace que te enviaron.'
          : 'Enter your gallery alias or paste the link you received.'
      );
      return;
    }
    setFinderError(null);

    const slug = extractGallerySlug(raw);
    if (slug && !raw.includes('drive.google.com') && !raw.startsWith('http://') && !raw.startsWith('https://')) {
      window.location.href = `/g/${encodeURIComponent(slug)}`;
      return;
    }
    if (slug && (raw.includes('/g/') || raw.includes('?s='))) {
      window.location.href = `/g/${encodeURIComponent(slug)}`;
      return;
    }

    onOpenByQuery(raw);
  };

  return (
    <div className="min-h-svh bg-[var(--bg)] text-[var(--ink)]">
      <TopBar activeRoute="gallery" />

      {loadError ? (
        <div
          role="alert"
          className="border-b border-[var(--danger)]/40 bg-[var(--danger)]/10 px-4 py-3 text-center text-xs text-[var(--danger)] sm:px-6"
        >
          {loadError}
        </div>
      ) : null}

      <main>
        {/* Full-viewport Interstellar-style brutalist tesseract hero */}
        <section
          id="inicio"
          ref={heroRef}
          onMouseMove={handleHeroMouseMove}
          onMouseLeave={() => setPointerSvg((prev) => ({ ...prev, active: false }))}
          className="relative flex min-h-[calc(100svh-var(--topbar-h))] w-full flex-col items-center justify-center overflow-hidden border-b border-[var(--line)] bg-[var(--bg)] px-4 py-7 text-center sm:px-6 sm:py-14"
        >
          <AtriumCrossedLightBackdrop pointerSvg={pointerSvg} />

          {/* Centered Brand Mark, Copy, Dual CTA & Client Finder */}
          <div className="relative z-10 mx-auto flex w-full max-w-2xl flex-col items-center">
            <h1 className="font-display text-3xl uppercase leading-none tracking-[0.08em] text-[var(--ink-strong)] drop-shadow-[0_0_28px_rgba(45,129,255,0.28)] sm:text-6xl lg:text-[70px]">
              GALLERYCRAFT
            </h1>

            <p className="mt-2.5 text-base font-semibold tracking-[-0.01em] text-[var(--ink-strong)] sm:mt-4 sm:text-[22px]">
              {isEs ? 'Tus fotos en la nube, entregadas con estilo.' : 'Your cloud photos, delivered with style.'}
            </p>
            <p className="mt-1.5 max-w-md text-xs leading-relaxed text-[var(--muted)] sm:mt-2.5 sm:text-sm">
              {isEs
                ? 'Convierte tus carpetas en una galería elegante en menos de un minuto. Sin cuentas para tus clientes y tus originales siempre bajo tu control.'
                : 'Turn your cloud folders into a clean client gallery in under a minute. No client accounts required, and your originals stay under your control.'}
            </p>

            {/* Visual Cloud Provider Badges */}
            <div className="mt-3 flex flex-wrap items-center justify-center gap-1.5 sm:mt-4 sm:gap-2" aria-label={isEs ? 'Proveedores compatibles' : 'Supported cloud providers'}>
              <span className="hud-label inline-flex items-center gap-1.5 rounded-[3px] border border-[var(--line)] bg-[var(--panel)]/85 px-2 py-0.5 text-[9px] text-[var(--ink)] backdrop-blur-sm sm:px-2.5 sm:py-1 sm:text-[10px]">
                <svg width="12" height="11" viewBox="0 0 24 22" fill="#0061ff" aria-hidden="true">
                  <path d="M6 0 0 3.8 6 7.6 12 3.8 6 0zm12 0-6 3.8 6 3.8 6-3.8L18 0zM0 11.4 6 15.2l6-3.8-6-3.8-6 3.8zm18-3.8-6 3.8 6 3.8 6-3.8-6-3.8zM6 16.5l6 3.8 6-3.8-6-3.8-6 3.8z" />
                </svg>
                Dropbox
              </span>
              <span className="hud-label inline-flex items-center gap-1.5 rounded-[3px] border border-[var(--line)] bg-[var(--panel)]/85 px-2 py-0.5 text-[9px] text-[var(--ink)] backdrop-blur-sm sm:px-2.5 sm:py-1 sm:text-[10px]">
                <svg width="12" height="11" viewBox="0 0 87.3 78" aria-hidden="true">
                  <path d="M6.6 66.85 10.45 73.5c.8 1.4 1.95 2.5 3.3 3.3l13.75-23.8H0c0 1.55.4 3.1 1.2 4.5z" fill="#0066da" />
                  <path d="M43.65 25 29.9 1.2c-1.35.8-2.5 1.9-3.3 3.3L1.2 48.5C.4 49.9 0 51.45 0 53h27.5z" fill="#00ac47" />
                  <path d="M73.55 76.8c1.35-.8 2.5-1.9 3.3-3.3l1.6-2.75 7.65-13.25c.8-1.4 1.2-2.95 1.2-4.5H59.8l5.85 11.5z" fill="#ea4335" />
                  <path d="M43.65 25 57.4 1.2C56.05.4 54.5 0 52.9 0H34.4c-1.6 0-3.15.45-4.5 1.2z" fill="#00832d" />
                  <path d="M59.8 53H27.5L13.75 76.8c1.35.8 2.9 1.2 4.5 1.2h50.8c1.6 0 3.15-.45 4.5-1.2z" fill="#2684fc" />
                  <path d="M73.4 26.5 60.7 4.5c-.8-1.4-1.95-2.5-3.3-3.3L43.65 25 59.8 53h27.45c0-1.55-.4-3.1-1.2-4.5z" fill="#ffba00" />
                </svg>
                Google Drive
              </span>
              <span className="hud-label inline-flex items-center gap-1.5 rounded-[3px] border border-[var(--line)] bg-[var(--panel)]/85 px-2 py-0.5 text-[9px] text-[var(--ink)] backdrop-blur-sm sm:px-2.5 sm:py-1 sm:text-[10px]">
                <svg width="13" height="10" viewBox="0 0 24 16" fill="#f38020" aria-hidden="true">
                  <path d="M18.6 14H5.2A4.2 4.2 0 0 1 4.6 5.65 5.7 5.7 0 0 1 15.7 4.2a4.6 4.6 0 0 1 2.9 9.8z" />
                </svg>
                Cloudflare R2
              </span>
            </div>

            <div className="mt-4 w-full max-w-[430px] sm:mt-7">
              <p className="hud-label mb-1.5 flex items-center justify-center gap-1.5 text-[10px] text-[var(--muted)] sm:mb-2">
                <Search size={11} className="text-[var(--accent-ink)]" aria-hidden="true" />
                {isEs ? '¿Tienes una galería que encontrar?' : 'Looking for a gallery?'}
              </p>
              <form onSubmit={handleFindSubmit} className="flex flex-row gap-1.5 sm:gap-2">
                <input
                  type="text"
                  value={finderInput}
                  onChange={(e) => {
                    setFinderInput(e.target.value);
                    if (finderError) setFinderError(null);
                  }}
                  placeholder={isEs ? 'Alias o enlace...' : 'e.g. sunday-rides or link'}
                  aria-label={isEs ? 'Nombre o enlace de la galería' : 'Gallery alias or link'}
                  className="min-w-0 flex-1 rounded-[3px] border border-[var(--line-strong)] bg-[var(--sunken)]/90 px-3 py-2 font-mono-ui text-xs text-[var(--ink-strong)] placeholder:text-[var(--faint)] backdrop-blur-sm sm:px-3.5 sm:py-2.5"
                />
                <button
                  type="submit"
                  className="hud-label flex h-[38px] shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-[3px] border border-[var(--accent)] bg-[var(--accent)] px-3.5 text-[10px] text-white hover:opacity-95 sm:h-[40px] sm:px-4"
                >
                  {isEs ? 'Abrir' : 'Open'}
                  <ArrowRight size={13} aria-hidden="true" />
                </button>
              </form>
              {finderError ? (
                <p role="alert" className="mt-2 text-xs text-[var(--danger)]">
                  {finderError}
                </p>
              ) : null}
            </div>

            <div className="mt-4 w-full max-w-xl border-t border-[var(--line)] pt-3.5 sm:mt-7 sm:pt-5">
              <p className="hud-label mb-2 text-[10px] text-[var(--muted)] sm:mb-3">
                {isEs ? '¿Eres fotógrafo?' : 'Are you a photographer?'}
              </p>
              <div className="flex flex-wrap items-center justify-center gap-2 sm:gap-2.5">
                <a
                  href="/studio"
                  className="hud-label flex h-[36px] items-center gap-1.5 rounded-[3px] border border-[var(--invert-bg)] bg-[var(--invert-bg)] px-4 text-[10px] text-[var(--invert-fg)] no-underline transition-opacity hover:opacity-90 sm:h-[40px] sm:gap-2 sm:px-5"
                >
                  <Camera size={13} aria-hidden="true" />
                  {isEs ? 'Ir a Studio' : 'Open Studio'}
                </a>
                <a
                  href="/g/ejemplo"
                  className="hud-label flex h-[36px] items-center gap-1.5 rounded-[3px] border border-[var(--line-strong)] bg-[var(--panel)]/85 px-4 text-[10px] text-[var(--ink-strong)] no-underline backdrop-blur-sm transition-colors hover:bg-[var(--wash-hover)] sm:h-[40px] sm:gap-2 sm:px-5"
                >
                  <LayoutGrid size={13} aria-hidden="true" />
                  {isEs ? 'Ver ejemplo' : 'View Example'}
                </a>
                <div ref={downloadMenuRef} className="relative hidden sm:inline-flex">
                  <button
                    type="button"
                    aria-haspopup="menu"
                    aria-expanded={downloadMenuOpen}
                    onClick={() => setDownloadMenuOpen((prev) => !prev)}
                    className="hud-label inline-flex h-[40px] cursor-pointer items-center gap-2 rounded-[3px] border border-[var(--accent)]/50 bg-[var(--wash-selected)] px-4 text-[10px] text-[var(--accent-ink)] backdrop-blur-sm transition-colors hover:border-[var(--accent)]"
                  >
                    <Download size={13} aria-hidden="true" />
                    Desktop (Win)
                    <ChevronDown
                      size={12}
                      aria-hidden="true"
                      className={`transition-transform duration-150 ${downloadMenuOpen ? 'rotate-180' : ''}`}
                    />
                  </button>

                  {downloadMenuOpen ? (
                    <div
                      role="menu"
                      aria-label={isEs ? 'Elegir descarga de Desktop' : 'Choose Desktop download'}
                      className="absolute right-0 bottom-full z-30 mb-2 w-64 rounded-[3px] border border-[var(--line-strong)] bg-[var(--panel)]/95 p-1.5 text-left shadow-2xl backdrop-blur-md"
                    >
                      <a
                        role="menuitem"
                        href="https://github.com/javierfr7625-cell/GalleryCraft/releases/latest/download/GalleryCraft-Desktop-Setup.exe"
                        onClick={() => setDownloadMenuOpen(false)}
                        className="flex items-start gap-2.5 rounded-[2px] px-2.5 py-2 text-[var(--ink-strong)] no-underline transition-colors hover:bg-[var(--wash-selected)]"
                      >
                        <Download size={14} className="mt-0.5 shrink-0 text-[var(--accent-ink)]" aria-hidden="true" />
                        <span className="min-w-0">
                          <span className="block text-xs font-semibold">
                            {isEs ? 'Instalador (.exe)' : 'Installer (.exe)'}
                          </span>
                          <span className="block text-[10px] text-[var(--muted)]">
                            {isEs
                              ? 'Recomendado · Acceso directo y auto-update'
                              : 'Recommended · Shortcut & auto-update'}
                          </span>
                        </span>
                      </a>

                      <a
                        role="menuitem"
                        href="https://github.com/javierfr7625-cell/GalleryCraft/releases/latest/download/GalleryCraft-Desktop-win-x64.zip"
                        onClick={() => setDownloadMenuOpen(false)}
                        className="mt-0.5 flex items-start gap-2.5 rounded-[2px] px-2.5 py-2 text-[var(--ink-strong)] no-underline transition-colors hover:bg-[var(--wash-hover)]"
                      >
                        <Package size={14} className="mt-0.5 shrink-0 text-[var(--muted)]" aria-hidden="true" />
                        <span className="min-w-0">
                          <span className="block text-xs font-semibold">
                            {isEs ? 'Portable (.zip)' : 'Portable (.zip)'}
                          </span>
                          <span className="block text-[10px] text-[var(--muted)]">
                            {isEs ? 'Sin instalación · Descomprimir y abrir' : 'No install · Unzip and run'}
                          </span>
                        </span>
                      </a>

                      <div className="my-1 border-t border-[var(--line)]" />

                      <a
                        role="menuitem"
                        href="https://github.com/javierfr7625-cell/GalleryCraft/releases/latest"
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() => setDownloadMenuOpen(false)}
                        className="hud-label block rounded-[2px] px-2.5 py-1.5 text-[9px] text-[var(--muted)] no-underline transition-colors hover:bg-[var(--wash-hover)] hover:text-[var(--ink-strong)]"
                      >
                        {isEs ? 'Ver release en GitHub →' : 'View release on GitHub →'}
                      </a>
                    </div>
                  ) : null}
                </div>
              </div>
            </div>

            <p className="hud-label mt-4 hidden text-[9px] tracking-[0.18em] text-[var(--faint)] sm:mt-7 sm:block sm:text-[10px]">
              {isEs
                ? 'OPEN SOURCE · MULTI-NUBE · CLOUDFLARE D1 · SIN CUENTAS PARA CLIENTES'
                : 'OPEN SOURCE · MULTI-CLOUD · CLOUDFLARE D1 · ZERO CLIENT LOGINS'}
            </p>
          </div>

          <nav
            aria-label={isEs ? 'Secciones de la página' : 'Page sections'}
            className="absolute bottom-5 right-5 z-10 hidden flex-col items-end gap-1 font-mono-ui text-[9px] uppercase tracking-[0.14em] text-[var(--faint)] lg:flex"
          >
            <a href="#inicio" className="no-underline hover:text-[var(--ink-strong)]">
              {isEs ? 'Inicio' : 'Home'}
            </a>
            <a href="#como-funciona" className="no-underline hover:text-[var(--ink-strong)]">
              {isEs ? 'Cómo funciona' : 'How it works'}
            </a>
            <a href="/g/ejemplo" className="no-underline hover:text-[var(--ink-strong)]">
              {isEs ? 'Ejemplo' : 'Example'}
            </a>
            <a href="/studio" className="no-underline hover:text-[var(--ink-strong)]">
              Studio
            </a>
          </nav>
        </section>

        {/* How it works — visual brutalist workflow showcase */}
        <section id="como-funciona" className="mx-auto max-w-[1240px] px-4 py-16 sm:px-6 sm:py-20">
          <div className="mb-10 flex flex-wrap items-end justify-between gap-4 border-b border-[var(--line)] pb-6">
            <div>
              <span className="hud-label text-[var(--accent-ink)]">{isEs ? 'FLUJO DE TRABAJO · 3 PASOS' : 'WORKFLOW · 3 STEPS'}</span>
              <h2 className="font-display mt-1.5 text-3xl text-[var(--ink-strong)] sm:text-4xl">
                {isEs ? '¿Cómo funciona?' : 'How does it work?'}
              </h2>
              <p className="mt-2 max-w-xl text-sm text-[var(--muted)]">
                {isEs
                  ? 'De tu carpeta en la nube a una galería lista para entregar en menos de un minuto. Sin subir copias a nuestros servidores.'
                  : 'From your cloud folder to a client-ready gallery in under a minute. Zero duplicate uploads to our servers.'}
              </p>
            </div>
            <a
              href="/g/ejemplo"
              className="hud-label inline-flex h-[36px] items-center gap-2 rounded-[3px] border border-[var(--line-strong)] bg-[var(--controls)] px-4 text-[10px] text-[var(--ink-strong)] no-underline hover:bg-[var(--wash-hover)]"
            >
              <LayoutGrid size={13} aria-hidden="true" />
              {isEs ? 'Ver galería de ejemplo' : 'Explore live example'}
              <ArrowRight size={12} aria-hidden="true" />
            </a>
          </div>

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
            {/* Step 01: Connect Cloud */}
            <article className="corner-ticks flex flex-col justify-between border border-[var(--line)] bg-[var(--panel)] p-5 sm:p-6">
              <div>
                <div className="flex items-center justify-between">
                  <span className="hud-label rounded-[3px] border border-[var(--accent)]/40 bg-[var(--wash-selected)] px-2 py-0.5 text-[10px] text-[var(--accent-ink)]">
                    01 · {isEs ? 'FUENTE' : 'SOURCE'}
                  </span>
                  <FolderOpen size={16} className="text-[var(--faint)]" aria-hidden="true" />
                </div>

                {/* Visual Mockup 01 */}
                <div className="mt-4 space-y-2 border border-[var(--line)] bg-[var(--sunken)] p-3.5">
                  <div className="grid grid-cols-2 gap-1.5">
                    <div className="flex items-center gap-1.5 rounded-[3px] border border-[var(--accent)] bg-[var(--wash-selected)] px-2 py-1.5">
                      <span className="h-2 w-2 rounded-full bg-[#0061ff]" />
                      <span className="hud-label text-[9px] text-[var(--ink-strong)]">Dropbox</span>
                    </div>
                    <div className="flex items-center gap-1.5 rounded-[3px] border border-[var(--line)] bg-[var(--panel)] px-2 py-1.5">
                      <span className="h-2 w-2 rounded-full bg-[#00ac47]" />
                      <span className="hud-label text-[9px] text-[var(--muted)]">Google Drive</span>
                    </div>
                    <div className="flex items-center gap-1.5 rounded-[3px] border border-[var(--line)] bg-[var(--panel)] px-2 py-1.5 opacity-55">
                      <span className="h-2 w-2 shrink-0 rounded-full bg-[#0364b8]" />
                      <span className="hud-label whitespace-nowrap text-[9px] text-[var(--faint)]">OneDrive</span>
                    </div>
                    <div className="flex items-center gap-1.5 rounded-[3px] border border-[var(--line)] bg-[var(--panel)] px-2 py-1.5">
                      <span className="h-2 w-2 rounded-full bg-[#f38020]" />
                      <span className="hud-label text-[9px] text-[var(--muted)]">R2 / S3</span>
                    </div>
                  </div>
                  <div className="flex items-center justify-between border border-[var(--line)] bg-[var(--panel)] px-2.5 py-2">
                    <span className="truncate font-mono-ui text-[10px] text-[var(--ink-strong)]">/Boda_Elena_Marco</span>
                    <span className="hud-label shrink-0 text-[9px] text-[var(--accent-ink)]">148 PHOTOS ✓</span>
                  </div>
                </div>

                <h3 className="font-display mt-5 text-xl text-[var(--ink-strong)]">
                  {isEs ? 'Conecta tu nube' : 'Connect your cloud'}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-[var(--muted)]">
                  {isEs ? (
                    <>
                      Inicia sesión con <strong>Dropbox</strong> o <strong>Google Drive</strong> en <strong>/studio</strong>, o pega enlaces de <strong>Cloudflare R2 / S3</strong>. Si una carpeta es privada, la haces pública en 1 clic.
                    </>
                  ) : (
                    <>
                      Sign in with <strong>Dropbox</strong> or <strong>Google Drive</strong> in <strong>/studio</strong>, or connect <strong>Cloudflare R2 / S3</strong>. Private folders switch to public in one click.
                    </>
                  )}
                </p>
              </div>
            </article>

            {/* Step 02: Customize Cover & Preview */}
            <article className="corner-ticks flex flex-col justify-between border border-[var(--line)] bg-[var(--panel)] p-5 sm:p-6">
              <div>
                <div className="flex items-center justify-between">
                  <span className="hud-label rounded-[3px] border border-[var(--accent)]/40 bg-[var(--wash-selected)] px-2 py-0.5 text-[10px] text-[var(--accent-ink)]">
                    02 · {isEs ? 'DISEÑO' : 'DESIGN'}
                  </span>
                  <Sparkles size={16} className="text-[var(--faint)]" aria-hidden="true" />
                </div>

                {/* Visual Mockup 02 */}
                <div className="mt-4 overflow-hidden border border-[var(--line)] bg-[var(--sunken)]">
                  <div className="relative h-24 w-full overflow-hidden">
                    <img
                      src="/demo/01_courtyard_light.svg"
                      alt="Gallery cover preview"
                      loading="lazy"
                      className="h-full w-full object-cover opacity-80"
                    />
                    <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/45 px-3 text-center">
                      <span className="font-display text-xs uppercase tracking-[0.14em] text-white">ELENA &amp; MARCO</span>
                      <span className="mt-1 rounded-[2px] border border-white/60 px-2 py-0.5 font-mono-ui text-[8px] uppercase tracking-widest text-white">
                        {isEs ? 'VER GALERÍA' : 'VIEW GALLERY'}
                      </span>
                    </div>
                  </div>
                  <div className="grid grid-cols-3 gap-1 p-1.5">
                    <img src="/demo/02_spiral_travertine.svg" alt="" loading="lazy" className="aspect-[4/3] w-full object-cover" />
                    <div className="relative">
                      <img src="/demo/03_arch_window.svg" alt="" loading="lazy" className="aspect-[4/3] w-full object-cover" />
                      <span className="absolute right-1 top-1 flex h-4 w-4 items-center justify-center rounded-full bg-[var(--accent)] text-[8px] text-white">
                        ♥
                      </span>
                    </div>
                    <img src="/demo/04_orchid_chiaroscuro.svg" alt="" loading="lazy" className="aspect-[4/3] w-full object-cover" />
                  </div>
                </div>

                <h3 className="font-display mt-5 text-xl text-[var(--ink-strong)]">
                  {isEs ? 'Elige portada y protege' : 'Style cover & lock'}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-[var(--muted)]">
                  {isEs
                    ? 'Escoge entre 6 diseños de portada, previsualiza el resultado en vivo y añade tu contraseña de edición. Tus originales nunca salen de tu cuenta.'
                    : 'Choose from 6 cover layouts, check a live preview, and set your edit password. Your originals never leave your own storage.'}
                </p>
              </div>
            </article>

            {/* Step 03: Share & Client Delivery */}
            <article className="corner-ticks flex flex-col justify-between border border-[var(--line)] bg-[var(--panel)] p-5 sm:p-6">
              <div>
                <div className="flex items-center justify-between">
                  <span className="hud-label rounded-[3px] border border-[var(--accent)]/40 bg-[var(--wash-selected)] px-2 py-0.5 text-[10px] text-[var(--accent-ink)]">
                    03 · {isEs ? 'ENTREGA' : 'DELIVER'}
                  </span>
                  <Link2 size={16} className="text-[var(--faint)]" aria-hidden="true" />
                </div>

                {/* Visual Mockup 03 */}
                <div className="mt-4 space-y-2.5 border border-[var(--line)] bg-[var(--sunken)] p-3.5">
                  <div className="flex items-center justify-between gap-2 border border-[var(--accent)]/40 bg-[var(--panel)] px-2.5 py-2">
                    <span className="truncate font-mono-ui text-[10px] text-[var(--ink-strong)]">
                      gallerycraft.pages.dev/g/elena-marco
                    </span>
                    <span className="hud-label shrink-0 rounded-[2px] bg-[var(--accent)] px-1.5 py-0.5 text-[8px] text-white">
                      LIVE
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <span className="hud-label rounded-[3px] border border-[var(--line)] bg-[var(--panel)] px-2 py-1 text-[9px] text-[var(--ink)]">
                      WhatsApp
                    </span>
                    <span className="hud-label rounded-[3px] border border-[var(--line)] bg-[var(--panel)] px-2 py-1 text-[9px] text-[var(--ink)]">
                      {isEs ? 'Descargar' : 'Download'}
                    </span>
                    <span className="hud-label rounded-[3px] border border-[var(--line)] bg-[var(--panel)] px-2 py-1 text-[9px] text-[var(--accent-ink)]">
                      ♥ 24 Favorites
                    </span>
                  </div>
                  <p className="font-mono-ui text-[9px] uppercase tracking-wider text-[var(--faint)]">
                    {isEs ? '0 logins · Descarga directa en máxima calidad' : '0 logins · Full-res direct downloads'}
                  </p>
                </div>

                <h3 className="font-display mt-5 text-xl text-[var(--ink-strong)]">
                  {isEs ? 'Comparte el enlace corto' : 'Share the short link'}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-[var(--muted)]">
                  {isEs ? (
                    <>
                      Envía <code>/g/tu-alias</code> por WhatsApp. Tu cliente navega en móvil o desktop, marca favoritas y descarga todas en <strong>.zip</strong> sin registrarse.
                    </>
                  ) : (
                    <>
                      Send <code>/g/your-slug</code> via WhatsApp or email. Clients swipe on mobile, pick favorites, and download all photos as <strong>.zip</strong> with zero login.
                    </>
                  )}
                </p>
              </div>
            </article>
          </div>
        </section>
      </main>

      <footer className="border-t border-[var(--line)] bg-[var(--panel)]">
        <div className="mx-auto flex max-w-[1200px] flex-wrap items-center justify-between gap-4 px-4 py-5 sm:px-6">
          <span className="hud-label text-[var(--ink-strong)]">GALLERYCRAFT v0.1</span>
          <div className="flex flex-wrap items-center gap-4">
            <a href="/privacy" className="hud-label text-[var(--faint)] no-underline hover:text-[var(--ink-strong)]">
              {isEs ? 'Privacidad' : 'Privacy'}
            </a>
            <a href="/terms" className="hud-label text-[var(--faint)] no-underline hover:text-[var(--ink-strong)]">
              {isEs ? 'Términos' : 'Terms'}
            </a>
            <span className="hud-label text-[var(--faint)]">
              {isEs ? 'SIN CUENTAS PARA CLIENTES · INSPIRED BY ARTCRAFT' : 'ZERO CLIENT LOGINS · INSPIRED BY ARTCRAFT'}
            </span>
          </div>
        </div>
      </footer>
    </div>
  );
}
