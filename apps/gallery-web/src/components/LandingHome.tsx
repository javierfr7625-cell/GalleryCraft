import React, { useState } from 'react';
import { ArrowRight, Camera, Download, FolderOpen, LayoutGrid, Link2, Search, Sparkles } from 'lucide-react';
import { useLang } from '../lib/i18n';
import { extractGallerySlug } from '../lib/providers';
import { TopBar } from './TopBar';

interface LandingHomeProps {
  loadError: string | null;
  onOpenByQuery: (value: string) => void;
}

/**
 * Pure geometric Interstellar-style tesseract window corridor rendered as crisp
 * layered SVG perspective frames receding toward the center vanishing point.
 */
function TesseractBackdrop() {
  const cx = 600;
  const cy = 400;
  const depths = [
    { w: 1280, h: 860, o: 0.42, stroke: 'url(#gc-beam-blue)', delay: '0s' },
    { w: 1030, h: 690, o: 0.36, stroke: 'var(--line-strong)', delay: '0.8s' },
    { w: 800, h: 536, o: 0.34, stroke: 'url(#gc-beam-violet)', delay: '1.6s' },
    { w: 600, h: 402, o: 0.30, stroke: 'var(--line-strong)', delay: '2.4s' },
    { w: 430, h: 288, o: 0.44, stroke: 'url(#gc-beam-blue)', delay: '3.2s' },
    { w: 286, h: 192, o: 0.28, stroke: 'rgba(116,170,255,0.55)', delay: '4.0s' },
    { w: 174, h: 116, o: 0.20, stroke: 'var(--line)', delay: '4.8s' },
  ];

  const rays: Array<[number, number]> = [
    [0, 0],
    [200, 0],
    [400, 0],
    [600, 0],
    [800, 0],
    [1000, 0],
    [1200, 0],
    [1200, 160],
    [1200, 320],
    [1200, 480],
    [1200, 640],
    [1200, 800],
    [1000, 800],
    [800, 800],
    [600, 800],
    [400, 800],
    [200, 800],
    [0, 800],
    [0, 640],
    [0, 480],
    [0, 320],
    [0, 160],
  ];

  const windowPanes: Array<{ points: string; fill: string; stroke: string }> = [
    { points: '22,48 182,134 182,312 22,338', fill: 'rgba(45,129,255,0.10)', stroke: 'rgba(89,167,255,0.55)' },
    { points: '22,364 182,346 182,516 22,592', fill: 'rgba(139,92,246,0.06)', stroke: 'rgba(167,139,250,0.34)' },
    { points: '204,148 326,214 326,362 204,344', fill: 'rgba(255,255,255,0.04)', stroke: 'rgba(255,255,255,0.22)' },
    { points: '204,386 326,390 326,524 204,562', fill: 'rgba(245,158,11,0.07)', stroke: 'rgba(251,191,36,0.38)' },
    { points: '344,228 424,270 424,380 344,368', fill: 'rgba(45,129,255,0.09)', stroke: 'rgba(89,167,255,0.45)' },
    { points: '1178,48 1018,134 1018,312 1178,338', fill: 'rgba(139,92,246,0.08)', stroke: 'rgba(167,139,250,0.45)' },
    { points: '1178,364 1018,346 1018,516 1178,592', fill: 'rgba(45,129,255,0.11)', stroke: 'rgba(89,167,255,0.58)' },
    { points: '996,148 874,214 874,362 996,344', fill: 'rgba(56,189,248,0.07)', stroke: 'rgba(56,189,248,0.40)' },
    { points: '996,386 874,390 874,524 996,562', fill: 'rgba(255,255,255,0.035)', stroke: 'rgba(255,255,255,0.20)' },
    { points: '856,228 776,270 776,380 856,368', fill: 'rgba(245,158,11,0.06)', stroke: 'rgba(251,191,36,0.34)' },
    { points: '110,16 346,16 420,120 248,120', fill: 'rgba(45,129,255,0.06)', stroke: 'rgba(89,167,255,0.32)' },
    { points: '440,16 760,16 710,118 490,118', fill: 'rgba(255,255,255,0.028)', stroke: 'var(--line)' },
    { points: '854,16 1090,16 952,120 780,120', fill: 'rgba(139,92,246,0.07)', stroke: 'rgba(167,139,250,0.38)' },
    { points: '110,784 346,784 420,680 248,680', fill: 'rgba(255,255,255,0.028)', stroke: 'var(--line)' },
    { points: '440,784 760,784 710,682 490,682', fill: 'rgba(45,129,255,0.05)', stroke: 'rgba(89,167,255,0.28)' },
    { points: '854,784 1090,784 952,680 780,680', fill: 'rgba(56,189,248,0.07)', stroke: 'rgba(56,189,248,0.36)' },
  ];

  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_55%_45%_at_50%_50%,rgba(45,129,255,0.16)_0%,rgba(139,92,246,0.08)_38%,transparent_72%)]" />
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_12%_22%,rgba(45,129,255,0.11)_0%,transparent_40%),radial-gradient(circle_at_88%_76%,rgba(56,189,248,0.10)_0%,transparent_40%),radial-gradient(circle_at_86%_20%,rgba(139,92,246,0.09)_0%,transparent_36%)]" />

      <svg viewBox="0 0 1200 800" preserveAspectRatio="xMidYMid slice" className="hidden h-full w-full md:block">
        <defs>
          <linearGradient id="gc-beam-blue" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#2d81ff" stopOpacity="0.85" />
            <stop offset="50%" stopColor="#74aaff" stopOpacity="0.28" />
            <stop offset="100%" stopColor="#38bdf8" stopOpacity="0.85" />
          </linearGradient>
          <linearGradient id="gc-beam-violet" x1="100%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#8b5cf6" stopOpacity="0.72" />
            <stop offset="50%" stopColor="#2d81ff" stopOpacity="0.22" />
            <stop offset="100%" stopColor="#f59e0b" stopOpacity="0.58" />
          </linearGradient>
        </defs>

        <g opacity="0.34">
          {rays.map(([x, y], idx) => (
            <line
              key={idx}
              x1={x}
              y1={y}
              x2={cx}
              y2={cy}
              stroke={idx % 5 === 0 ? 'rgba(116,170,255,0.6)' : 'var(--line-strong)'}
              strokeWidth={idx % 5 === 0 ? 1.1 : 0.8}
            />
          ))}
        </g>

        <g className="gc-tesseract-layer">
          {windowPanes.map((pane, idx) => (
            <polygon key={idx} points={pane.points} fill={pane.fill} stroke={pane.stroke} strokeWidth="1" />
          ))}
        </g>

        {depths.map((d, idx) => (
          <rect
            key={idx}
            x={cx - d.w / 2}
            y={cy - d.h / 2}
            width={d.w}
            height={d.h}
            fill="none"
            stroke={d.stroke}
            strokeWidth={idx === 4 ? 1.4 : 1}
            opacity={d.o}
            className="gc-tunnel-frame"
            style={{ animationDelay: d.delay }}
          />
        ))}
      </svg>

      {/* Portrait-tuned Interstellar tesseract for mobile viewports */}
      <svg viewBox="0 0 600 900" preserveAspectRatio="xMidYMid slice" className="h-full w-full md:hidden">
        <defs>
          <linearGradient id="gc-mob-blue" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#2d81ff" stopOpacity="0.82" />
            <stop offset="50%" stopColor="#74aaff" stopOpacity="0.25" />
            <stop offset="100%" stopColor="#38bdf8" stopOpacity="0.82" />
          </linearGradient>
        </defs>

        <g opacity="0.32">
          {[
            [0, 0],
            [150, 0],
            [300, 0],
            [450, 0],
            [600, 0],
            [600, 225],
            [600, 450],
            [600, 675],
            [600, 900],
            [450, 900],
            [300, 900],
            [150, 900],
            [0, 900],
            [0, 675],
            [0, 450],
            [0, 225],
          ].map(([x, y], idx) => (
            <line
              key={idx}
              x1={x}
              y1={y}
              x2={300}
              y2={450}
              stroke={idx % 4 === 0 ? 'rgba(116,170,255,0.58)' : 'var(--line-strong)'}
              strokeWidth={idx % 4 === 0 ? 1.1 : 0.75}
            />
          ))}
        </g>

        <g className="gc-tesseract-layer">
          <polygon points="18,36 120,120 120,280 18,220" fill="rgba(45,129,255,0.09)" stroke="rgba(89,167,255,0.48)" strokeWidth="1" />
          <polygon points="582,36 480,120 480,280 582,220" fill="rgba(139,92,246,0.07)" stroke="rgba(167,139,250,0.40)" strokeWidth="1" />
          <polygon points="18,680 120,620 120,780 18,864" fill="rgba(245,158,11,0.06)" stroke="rgba(251,191,36,0.34)" strokeWidth="1" />
          <polygon points="582,680 480,620 480,780 582,864" fill="rgba(45,129,255,0.10)" stroke="rgba(89,167,255,0.52)" strokeWidth="1" />
          <polygon points="145,14 455,14 410,115 190,115" fill="rgba(45,129,255,0.05)" stroke="rgba(89,167,255,0.28)" strokeWidth="1" />
          <polygon points="145,886 455,886 410,785 190,785" fill="rgba(56,189,248,0.06)" stroke="rgba(56,189,248,0.32)" strokeWidth="1" />
        </g>

        {[
          { w: 560, h: 840, o: 0.36, stroke: 'url(#gc-mob-blue)', delay: '0s' },
          { w: 430, h: 645, o: 0.30, stroke: 'var(--line-strong)', delay: '1.0s' },
          { w: 310, h: 465, o: 0.34, stroke: 'url(#gc-mob-blue)', delay: '2.0s' },
          { w: 204, h: 306, o: 0.24, stroke: 'var(--line)', delay: '3.0s' },
        ].map((d, idx) => (
          <rect
            key={idx}
            x={300 - d.w / 2}
            y={450 - d.h / 2}
            width={d.w}
            height={d.h}
            fill="none"
            stroke={d.stroke}
            strokeWidth={idx === 2 ? 1.2 : 1}
            opacity={d.o}
            className="gc-tunnel-frame"
            style={{ animationDelay: d.delay }}
          />
        ))}
      </svg>

      <div className="absolute inset-0 bg-[radial-gradient(ellipse_42%_38%_at_center,var(--bg)_26%,transparent_100%)] opacity-85" />
    </div>
  );
}

export function LandingHome({
  loadError,
  onOpenByQuery,
}: LandingHomeProps) {
  const [lang] = useLang();
  const isEs = lang === 'es';

  const [finderInput, setFinderInput] = useState('');
  const [finderError, setFinderError] = useState<string | null>(null);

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
          className="relative flex min-h-[calc(100svh-var(--topbar-h))] w-full flex-col items-center justify-center overflow-hidden border-b border-[var(--line)] bg-[var(--bg)] px-4 py-12 text-center sm:px-6 sm:py-14"
        >
          <TesseractBackdrop />

          {/* Centered Brand Mark, Copy, Dual CTA & Client Finder */}
          <div className="relative z-10 mx-auto flex max-w-2xl flex-col items-center">
            <h1 className="font-display text-4xl uppercase leading-none tracking-[0.08em] text-[var(--ink-strong)] drop-shadow-[0_0_28px_rgba(45,129,255,0.28)] sm:text-6xl lg:text-[70px]">
              GALLERYCRAFT
            </h1>

            <p className="mt-4 text-lg font-semibold tracking-[-0.01em] text-[var(--ink-strong)] sm:text-[22px]">
              {isEs ? 'Tus fotos en la nube, entregadas con estilo.' : 'Your cloud photos, delivered with style.'}
            </p>
            <p className="mt-2.5 max-w-md text-xs leading-relaxed text-[var(--muted)] sm:text-sm">
              {isEs
                ? 'Convierte tus carpetas en una galería elegante en menos de un minuto. Sin cuentas para tus clientes y tus originales siempre bajo tu control.'
                : 'Turn your cloud folders into a clean client gallery in under a minute. No client accounts required, and your originals stay under your control.'}
            </p>

            {/* Visual Cloud Provider Badges */}
            <div className="mt-4 flex flex-wrap items-center justify-center gap-2" aria-label={isEs ? 'Proveedores compatibles' : 'Supported cloud providers'}>
              <span className="hud-label inline-flex items-center gap-1.5 rounded-[3px] border border-[var(--line)] bg-[var(--panel)]/85 px-2.5 py-1 text-[10px] text-[var(--ink)] backdrop-blur-sm">
                <svg width="13" height="12" viewBox="0 0 24 22" fill="#0061ff" aria-hidden="true">
                  <path d="M6 0 0 3.8 6 7.6 12 3.8 6 0zm12 0-6 3.8 6 3.8 6-3.8L18 0zM0 11.4 6 15.2l6-3.8-6-3.8-6 3.8zm18-3.8-6 3.8 6 3.8 6-3.8-6-3.8zM6 16.5l6 3.8 6-3.8-6-3.8-6 3.8z" />
                </svg>
                Dropbox
              </span>
              <span className="hud-label inline-flex items-center gap-1.5 rounded-[3px] border border-[var(--line)] bg-[var(--panel)]/85 px-2.5 py-1 text-[10px] text-[var(--ink)] backdrop-blur-sm">
                <svg width="13" height="12" viewBox="0 0 87.3 78" aria-hidden="true">
                  <path d="M6.6 66.85 10.45 73.5c.8 1.4 1.95 2.5 3.3 3.3l13.75-23.8H0c0 1.55.4 3.1 1.2 4.5z" fill="#0066da" />
                  <path d="M43.65 25 29.9 1.2c-1.35.8-2.5 1.9-3.3 3.3L1.2 48.5C.4 49.9 0 51.45 0 53h27.5z" fill="#00ac47" />
                  <path d="M73.55 76.8c1.35-.8 2.5-1.9 3.3-3.3l1.6-2.75 7.65-13.25c.8-1.4 1.2-2.95 1.2-4.5H59.8l5.85 11.5z" fill="#ea4335" />
                  <path d="M43.65 25 57.4 1.2C56.05.4 54.5 0 52.9 0H34.4c-1.6 0-3.15.45-4.5 1.2z" fill="#00832d" />
                  <path d="M59.8 53H27.5L13.75 76.8c1.35.8 2.9 1.2 4.5 1.2h50.8c1.6 0 3.15-.45 4.5-1.2z" fill="#2684fc" />
                  <path d="M73.4 26.5 60.7 4.5c-.8-1.4-1.95-2.5-3.3-3.3L43.65 25 59.8 53h27.45c0-1.55-.4-3.1-1.2-4.5z" fill="#ffba00" />
                </svg>
                Google Drive
              </span>
              <span className="hud-label inline-flex items-center gap-1.5 rounded-[3px] border border-[var(--line)] bg-[var(--panel)]/85 px-2.5 py-1 text-[10px] text-[var(--ink)] backdrop-blur-sm">
                <svg width="14" height="11" viewBox="0 0 24 16" fill="#f38020" aria-hidden="true">
                  <path d="M18.6 14H5.2A4.2 4.2 0 0 1 4.6 5.65 5.7 5.7 0 0 1 15.7 4.2a4.6 4.6 0 0 1 2.9 9.8z" />
                </svg>
                Cloudflare R2
              </span>
            </div>

            <div className="mt-7 w-full max-w-[430px]">
              <p className="hud-label mb-2 flex items-center justify-center gap-1.5 text-[10px] text-[var(--muted)]">
                <Search size={11} className="text-[var(--accent-ink)]" aria-hidden="true" />
                {isEs ? '¿Tienes una galería que encontrar?' : 'Looking for a gallery?'}
              </p>
              <form onSubmit={handleFindSubmit} className="flex flex-col gap-2 sm:flex-row">
                <input
                  type="text"
                  value={finderInput}
                  onChange={(e) => {
                    setFinderInput(e.target.value);
                    if (finderError) setFinderError(null);
                  }}
                  placeholder={isEs ? 'Ej. motos-domingo o pega el enlace' : 'e.g. sunday-rides or paste link'}
                  aria-label={isEs ? 'Nombre o enlace de la galería' : 'Gallery alias or link'}
                  className="min-w-0 flex-1 rounded-[3px] border border-[var(--line-strong)] bg-[var(--sunken)]/90 px-3.5 py-2.5 font-mono-ui text-xs text-[var(--ink-strong)] placeholder:text-[var(--faint)] backdrop-blur-sm"
                />
                <button
                  type="submit"
                  className="hud-label flex h-[40px] shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-[3px] border border-[var(--accent)] bg-[var(--accent)] px-4 text-[10px] text-white hover:opacity-95"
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

            <div className="mt-7 w-full max-w-xl border-t border-[var(--line)] pt-5">
              <p className="hud-label mb-3 text-[10px] text-[var(--muted)]">
                {isEs ? '¿Eres fotógrafo?' : 'Are you a photographer?'}
              </p>
              <div className="flex flex-wrap items-center justify-center gap-2.5">
                <a
                  href="/studio"
                  className="hud-label flex h-[40px] items-center gap-2 rounded-[3px] border border-[var(--invert-bg)] bg-[var(--invert-bg)] px-5 text-[10px] text-[var(--invert-fg)] no-underline transition-opacity hover:opacity-90"
                >
                  <Camera size={13} aria-hidden="true" />
                  {isEs ? 'Ir a Studio' : 'Open Studio'}
                </a>
                <a
                  href="/g/ejemplo"
                  className="hud-label flex h-[40px] items-center gap-2 rounded-[3px] border border-[var(--line-strong)] bg-[var(--panel)]/85 px-5 text-[10px] text-[var(--ink-strong)] no-underline backdrop-blur-sm transition-colors hover:bg-[var(--wash-hover)]"
                >
                  <LayoutGrid size={13} aria-hidden="true" />
                  {isEs ? 'Ver ejemplo' : 'View Example'}
                </a>
                <a
                  href="/downloads/GalleryCraft-Desktop-win-x64.zip"
                  download
                  className="hud-label flex h-[40px] items-center gap-2 rounded-[3px] border border-[var(--accent)]/50 bg-[var(--wash-selected)] px-4 text-[10px] text-[var(--accent-ink)] no-underline backdrop-blur-sm transition-colors hover:border-[var(--accent)]"
                >
                  <Download size={13} aria-hidden="true" />
                  Desktop (Win)
                </a>
              </div>
            </div>

            <p className="hud-label mt-7 text-[9px] tracking-[0.18em] text-[var(--faint)] sm:text-[10px]">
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
                      <span className="h-2 w-2 rounded-full bg-[#0364b8]" />
                      <span className="hud-label text-[9px] text-[var(--faint)]">OneDrive (Soon)</span>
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
                      src="/demo/01.jpg"
                      alt="Gallery cover preview"
                      loading="lazy"
                      className="h-full w-full object-cover opacity-75"
                    />
                    <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/45 px-3 text-center">
                      <span className="font-display text-xs uppercase tracking-[0.14em] text-white">ELENA &amp; MARCO</span>
                      <span className="mt-1 rounded-[2px] border border-white/60 px-2 py-0.5 font-mono-ui text-[8px] uppercase tracking-widest text-white">
                        {isEs ? 'VER GALERÍA' : 'VIEW GALLERY'}
                      </span>
                    </div>
                  </div>
                  <div className="grid grid-cols-3 gap-1 p-1.5">
                    <img src="/demo/02.jpg" alt="" loading="lazy" className="aspect-[4/3] w-full object-cover" />
                    <div className="relative">
                      <img src="/demo/03.jpg" alt="" loading="lazy" className="aspect-[4/3] w-full object-cover" />
                      <span className="absolute right-1 top-1 flex h-4 w-4 items-center justify-center rounded-full bg-[var(--accent)] text-[8px] text-white">
                        ♥
                      </span>
                    </div>
                    <img src="/demo/04.jpg" alt="" loading="lazy" className="aspect-[4/3] w-full object-cover" />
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
                      All .zip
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
