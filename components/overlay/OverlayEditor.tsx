'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  DEFAULT_OVERLAY_STATE,
  type CategoryPodium,
  type FieldVisibility,
  type MatchOverlayData,
  type OverlayState,
  type OverlayTransform,
  type RailSide,
  type SnapPosition,
  type StyleConfig,
  type TemplateId,
} from '@/lib/overlay/types';
import {
  fetchOverlayMatches,
  getEligiblePodiumForMatch,
  resolveOrgLogoUrl,
} from '@/lib/overlay/scorebadService';
import DesktopSidebar from './DesktopSidebar';
import SelectMatchStep from './steps/SelectMatchStep';
import UploadPhotoStep from './steps/UploadPhotoStep';
import TopBar from './TopBar';
import CanvasStage from './CanvasStage';
import BottomDock, { type OverlayTab } from './BottomDock';
import TemplateSheet from './sheets/TemplateSheet';
import StyleSheet from './sheets/StyleSheet';
import FieldsSheet from './sheets/FieldsSheet';
import MatchSearchSheet from './sheets/MatchSearchSheet';
import ExportModal from './sheets/ExportModal';

type WizardStep = 'select-match' | 'upload-photo' | 'customize';

/**
 * Generates a sleek built-in dark badminton court canvas backdrop (4:5 portrait)
 * so users can preview & play with all templates if they choose the demo photo.
 */
function createDemoCourtCanvas(): HTMLCanvasElement {
  const w = 1080;
  const h = 1350;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, '#0D131E');
  bg.addColorStop(0.45, '#121E2E');
  bg.addColorStop(0.75, '#0F2426');
  bg.addColorStop(1, '#091118');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  const spot1 = ctx.createRadialGradient(w * 0.25, h * 0.08, 10, w * 0.25, h * 0.12, w * 0.55);
  spot1.addColorStop(0, 'rgba(130, 190, 255, 0.24)');
  spot1.addColorStop(0.5, 'rgba(60, 120, 210, 0.08)');
  spot1.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = spot1;
  ctx.fillRect(0, 0, w, h);

  const spot2 = ctx.createRadialGradient(w * 0.78, h * 0.1, 10, w * 0.78, h * 0.14, w * 0.5);
  spot2.addColorStop(0, 'rgba(200, 255, 0, 0.14)');
  spot2.addColorStop(0.5, 'rgba(0, 210, 255, 0.05)');
  spot2.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = spot2;
  ctx.fillRect(0, 0, w, h);

  const floorTop = h * 0.52;
  const floorGrad = ctx.createLinearGradient(0, floorTop, 0, h);
  floorGrad.addColorStop(0, '#10342F');
  floorGrad.addColorStop(1, '#081B1A');
  ctx.fillStyle = floorGrad;
  ctx.fillRect(0, floorTop, w, h - floorTop);

  ctx.save();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(w * 0.18, floorTop + 20);
  ctx.lineTo(-w * 0.08, h);
  ctx.moveTo(w * 0.82, floorTop + 20);
  ctx.lineTo(w * 1.08, h);
  ctx.moveTo(w * 0.24, floorTop + 20);
  ctx.lineTo(w * 0.04, h);
  ctx.moveTo(w * 0.76, floorTop + 20);
  ctx.lineTo(w * 0.96, h);
  ctx.moveTo(w * 0.5, floorTop + 120);
  ctx.lineTo(w * 0.5, h);
  ctx.moveTo(w * 0.14, floorTop + 120);
  ctx.lineTo(w * 0.86, floorTop + 120);
  ctx.moveTo(w * 0.04, floorTop + 340);
  ctx.lineTo(w * 0.96, floorTop + 340);
  ctx.stroke();

  const netTop = h * 0.36;
  const netBot = h * 0.52;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
  ctx.lineWidth = 1.5;
  for (let x = 0; x <= w; x += 28) {
    ctx.beginPath();
    ctx.moveTo(x, netTop);
    ctx.lineTo(x, netBot);
    ctx.stroke();
  }
  for (let y = netTop; y <= netBot; y += 24) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(0, netTop);
  ctx.lineTo(w, netTop);
  ctx.stroke();

  const vig = ctx.createRadialGradient(w / 2, h * 0.45, w * 0.2, w / 2, h * 0.5, h * 0.75);
  vig.addColorStop(0, 'rgba(0,0,0,0)');
  vig.addColorStop(1, 'rgba(0,0,0,0.52)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, w, h);
  ctx.restore();

  return canvas;
}

const SNAP_COORDS: Record<SnapPosition, { x: number; y: number }> = {
  top: { x: 0.5, y: 0.16 },
  center: { x: 0.5, y: 0.5 },
  bottom: { x: 0.5, y: 0.8 },
  'top-left': { x: 0.24, y: 0.16 },
  'top-right': { x: 0.76, y: 0.16 },
  'bottom-left': { x: 0.24, y: 0.82 },
  'bottom-right': { x: 0.76, y: 0.82 },
};

export default function OverlayEditor() {
  const [step, setStep] = useState<WizardStep>('select-match');
  const [state, setState] = useState<OverlayState>(DEFAULT_OVERLAY_STATE);
  const [podiums, setPodiums] = useState<Record<string, CategoryPodium>>({});
  const [isCustomMatch, setIsCustomMatch] = useState(false);
  const [activeTab, setActiveTab] = useState<OverlayTab | null>('template');
  const [exportOpen, setExportOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [fontsReady, setFontsReady] = useState(0);
  const [orgLogos, setOrgLogos] = useState<Record<string, HTMLImageElement>>({});

  const [photoSource, setPhotoSource] = useState<
    HTMLImageElement | HTMLCanvasElement | null
  >(null);
  const [hasUserPhoto, setHasUserPhoto] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const objectUrlRef = useRef<string | null>(null);
  const logoCacheRef = useRef<Map<string, HTMLImageElement>>(new Map());

  // Compute official Podium eligibility for the currently active match
  const eligiblePodium = useMemo(
    () => getEligiblePodiumForMatch(state.match, podiums),
    [state.match, podiums]
  );

  // Combined state with official podium data injected
  const effectiveState = useMemo<OverlayState>(
    () => ({
      ...state,
      podium: eligiblePodium,
    }),
    [state, eligiblePodium]
  );

  // Enforce Podium lock: if user switches to/edits a non-podium match while on podium-glass, revert to strava-minimal
  useEffect(() => {
    if (!eligiblePodium && state.templateId === 'podium-glass') {
      setState((prev) =>
        prev.templateId === 'podium-glass'
          ? { ...prev, templateId: 'strava-minimal' }
          : prev
      );
    }
  }, [eligiblePodium, state.templateId]);

  // Initialize demo court backdrop & preload official podiums on mount
  useEffect(() => {
    setPhotoSource(createDemoCourtCanvas());

    let active = true;
    fetchOverlayMatches('')
      .then((res) => {
        if (active && res.podiums) {
          setPodiums(res.podiums);
        }
      })
      .catch(() => {
        // Ignore offline error
      });

    return () => {
      active = false;
      if (objectUrlRef.current) {
        URL.revokeObjectURL(objectUrlRef.current);
      }
    };
  }, []);

  // Preload organization/faculty logos for teamA, teamB, and official podium entries
  useEffect(() => {
    const entries: Array<{ abbr?: string; url?: string }> = [
      {
        abbr: state.match.teamA.abbr,
        url: state.match.teamA.logoUrl || resolveOrgLogoUrl(state.match.teamA.abbr),
      },
      {
        abbr: state.match.teamB.abbr,
        url: state.match.teamB.logoUrl || resolveOrgLogoUrl(state.match.teamB.abbr),
      },
    ];

    if (eligiblePodium) {
      for (const list of [
        eligiblePodium.first,
        eligiblePodium.second,
        eligiblePodium.third,
      ]) {
        for (const item of list) {
          entries.push({
            abbr: item.abbr,
            url: item.logoUrl || resolveOrgLogoUrl(item.abbr),
          });
        }
      }
    }

    let active = true;
    const syncMap = () => {
      if (!active) return;
      const next: Record<string, HTMLImageElement> = {};
      for (const { abbr, url } of entries) {
        if (!url) continue;
        const cached = logoCacheRef.current.get(url);
        if (cached && cached.complete && cached.naturalWidth > 0) {
          next[url] = cached;
          if (abbr) {
            next[abbr] = cached;
            next[abbr.toUpperCase()] = cached;
          }
        }
      }
      setOrgLogos(next);
    };

    const uniqueUrls = new Set<string>();
    for (const { url } of entries) {
      if (url) uniqueUrls.add(url);
    }

    let pendingLoads = false;
    for (const url of uniqueUrls) {
      if (logoCacheRef.current.has(url)) continue;
      pendingLoads = true;
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        logoCacheRef.current.set(url, img);
        syncMap();
      };
      img.onerror = () => {
        // Ignore broken/missing logo URLs gracefully
      };
      img.src = url;
    }

    syncMap();
    if (!pendingLoads) {
      return () => {
        active = false;
      };
    }

    return () => {
      active = false;
    };
  }, [
    state.match.teamA.abbr,
    state.match.teamA.logoUrl,
    state.match.teamB.abbr,
    state.match.teamB.logoUrl,
    eligiblePodium,
  ]);

  // Ensure Google Fonts (Barlow Condensed, Prompt) are loaded before Canvas redraw
  useEffect(() => {
    let active = true;
    if (typeof document !== 'undefined' && document.fonts) {
      Promise.allSettled([
        document.fonts.ready,
        document.fonts.load('700 48px "Barlow Condensed"'),
        document.fonts.load('600 24px "Prompt"'),
      ]).then(() => {
        if (active) setFontsReady((n) => n + 1);
      });
    }
    return () => {
      active = false;
    };
  }, []);

  const loadPhotoFile = useCallback((file: File, advanceToCustomize: boolean) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      if (objectUrlRef.current) {
        URL.revokeObjectURL(objectUrlRef.current);
      }
      objectUrlRef.current = url;
      setPhotoSource(img);
      setHasUserPhoto(true);
      if (advanceToCustomize) {
        setActiveTab('template');
        setStep('customize');
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
    };
    img.src = url;
  }, []);

  const handleUploadClick = useCallback(() => {
    fileInputRef.current?.click();
  }, []);

  const handleHiddenFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      loadPhotoFile(file, false);
    }
    e.target.value = '';
  };

  const handleChangeMatch = useCallback((patch: Partial<MatchOverlayData>) => {
    setState((prev) => ({
      ...prev,
      match: { ...prev.match, ...patch },
    }));
    setIsCustomMatch(true);
  }, []);

  const handleApplyMatch = useCallback((selected: MatchOverlayData) => {
    setState((prev) => ({
      ...prev,
      match: {
        ...selected,
        tournamentMode: prev.match.tournamentMode,
        tournamentTitle:
          prev.match.tournamentMode === 'custom'
            ? prev.match.tournamentTitle
            : selected.tournamentTitle || prev.match.tournamentTitle,
      },
      visibility: {
        ...prev.visibility,
        showMedal:
          selected.medal && selected.medal !== 'none'
            ? true
            : prev.visibility.showMedal,
      },
    }));
    setIsCustomMatch(false);
  }, []);

  // Step 1 -> Step 2
  const handleSelectMatchFromStep1 = useCallback(
    (
      selected: MatchOverlayData,
      loadedPodiums: Record<string, CategoryPodium>
    ) => {
      if (loadedPodiums && Object.keys(loadedPodiums).length > 0) {
        setPodiums(loadedPodiums);
      }
      handleApplyMatch(selected);
      setStep('upload-photo');
    },
    [handleApplyMatch]
  );

  const handleManualEntryFromStep1 = useCallback(
    (loadedPodiums: Record<string, CategoryPodium>) => {
      if (loadedPodiums && Object.keys(loadedPodiums).length > 0) {
        setPodiums(loadedPodiums);
      }
      setIsCustomMatch(true);
      setStep('upload-photo');
    },
    []
  );

  // Step 2 -> Step 3
  const handlePickPhotoFromStep2 = useCallback(
    (file: File) => {
      loadPhotoFile(file, true);
    },
    [loadPhotoFile]
  );

  const handleUseDemoPhotoFromStep2 = useCallback(() => {
    if (!photoSource) {
      setPhotoSource(createDemoCourtCanvas());
    }
    setActiveTab(isCustomMatch ? 'match' : 'template');
    setStep('customize');
  }, [photoSource, isCustomMatch]);

  const handleChangeVisibility = useCallback(
    (patch: Partial<FieldVisibility>) => {
      setState((prev) => ({
        ...prev,
        visibility: { ...prev.visibility, ...patch },
      }));
    },
    []
  );

  const handleChangeStyle = useCallback((patch: Partial<StyleConfig>) => {
    setState((prev) => {
      const nextStyle = { ...prev.style, ...patch };
      const nextTransform =
        typeof patch.scale === 'number'
          ? { ...prev.transform, scale: patch.scale }
          : prev.transform;
      return {
        ...prev,
        style: nextStyle,
        transform: nextTransform,
      };
    });
  }, []);

  const handleChangeTransform = useCallback(
    (patch: Partial<OverlayTransform>) => {
      setState((prev) => {
        const nextTransform = { ...prev.transform, ...patch };
        const nextStyle =
          typeof patch.scale === 'number'
            ? { ...prev.style, scale: patch.scale }
            : prev.style;
        return {
          ...prev,
          transform: nextTransform,
          style: nextStyle,
        };
      });
    },
    []
  );

  const handleChangeScale = useCallback((scale: number) => {
    const clamped = Math.max(0.4, Math.min(1.5, scale));
    setState((prev) => ({
      ...prev,
      style: { ...prev.style, scale: clamped },
      transform: { ...prev.transform, scale: clamped },
    }));
  }, []);

  const handleSelectTemplate = useCallback(
    (id: TemplateId) => {
      // Strictly block podium-glass when match is not an official Podium winner
      if (id === 'podium-glass' && !eligiblePodium) {
        return;
      }

      setState((prev) => {
        let nextTransform = prev.transform;
        if (id === 'vertical-rail') {
          nextTransform = {
            ...prev.transform,
            x: prev.style.railSide === 'right' ? 0.82 : 0.18,
            y: 0.5,
          };
        } else if (prev.templateId === 'vertical-rail') {
          nextTransform = {
            ...prev.transform,
            x: 0.5,
            y: 0.78,
          };
        }
        return {
          ...prev,
          templateId: id,
          transform: nextTransform,
        };
      });
    },
    [eligiblePodium]
  );

  const handleSnapPosition = useCallback((snap: SnapPosition) => {
    const coords = SNAP_COORDS[snap];
    setState((prev) => ({
      ...prev,
      transform: {
        ...prev.transform,
        x: coords.x,
        y: coords.y,
      },
    }));
  }, []);

  const handleChangeRailSide = useCallback((side: RailSide) => {
    setState((prev) => ({
      ...prev,
      style: { ...prev.style, railSide: side },
      transform: {
        ...prev.transform,
        x: side === 'right' ? 0.82 : 0.18,
      },
    }));
  }, []);

  const content =
    step === 'select-match' ? (
      <SelectMatchStep
        selectedMatchId={state.match.id}
        onOpenMenu={() => setMobileMenuOpen(true)}
        onSelectMatch={handleSelectMatchFromStep1}
        onManualEntry={handleManualEntryFromStep1}
      />
    ) : step === 'upload-photo' ? (
      <UploadPhotoStep
        match={state.match}
        isCustomMatch={isCustomMatch}
        isPodiumEligible={Boolean(eligiblePodium)}
        onOpenMenu={() => setMobileMenuOpen(true)}
        onBackToMatch={() => setStep('select-match')}
        onPickFile={handlePickPhotoFromStep2}
        onUseDemoPhoto={handleUseDemoPhotoFromStep2}
      />
    ) : (
      <div className="relative flex h-[100dvh] w-full flex-col overflow-hidden bg-[#f4f7fc] text-slate-900">
        {/* Hidden native photo picker for quick change inside Step 3 */}
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          onChange={handleHiddenFileChange}
          className="hidden"
        />

        {/* Zone A: Light ScoreBad Liquid Glass Floating Top Bar */}
        <div className="shrink-0 pt-2">
          <TopBar
            match={effectiveState.match}
            isCustomMatch={isCustomMatch}
            hasUserPhoto={hasUserPhoto}
            onOpenMenu={() => setMobileMenuOpen(true)}
            onChangeMatchStep={() => setStep('select-match')}
            onChangePhotoStep={() => setStep('upload-photo')}
            onOpenExport={() => setExportOpen(true)}
          />
        </div>

        {/* Zone B: Interactive Canvas Stage (~65-72% viewport height) */}
        <CanvasStage
          photo={photoSource}
          hasUserPhoto={hasUserPhoto}
          state={effectiveState}
          fontsReady={fontsReady}
          orgLogos={orgLogos}
          onChangeTransform={handleChangeTransform}
          onUploadClick={handleUploadClick}
        />

        {/* Zone C: Minimal 4-Tab Light Liquid Glass Dock + Compact Bottom Sheet */}
        <BottomDock activeTab={activeTab} onSelectTab={setActiveTab}>
          {activeTab === 'template' && (
            <TemplateSheet
              state={effectiveState}
              fontsReady={fontsReady}
              orgLogos={orgLogos}
              podiumEligible={Boolean(eligiblePodium)}
              onSelectTemplate={handleSelectTemplate}
              onSnapPosition={handleSnapPosition}
              onChangeRailSide={handleChangeRailSide}
            />
          )}

          {activeTab === 'style' && (
            <StyleSheet
              style={effectiveState.style}
              onChangeStyle={handleChangeStyle}
              onChangeScale={handleChangeScale}
            />
          )}

          {activeTab === 'fields' && (
            <FieldsSheet
              match={effectiveState.match}
              visibility={effectiveState.visibility}
              onChangeMatch={handleChangeMatch}
              onChangeVisibility={handleChangeVisibility}
            />
          )}

          {activeTab === 'match' && (
            <MatchSearchSheet
              match={effectiveState.match}
              visibility={effectiveState.visibility}
              onApplyMatch={handleApplyMatch}
              onChangeMatch={handleChangeMatch}
              onChangeVisibility={handleChangeVisibility}
            />
          )}
        </BottomDock>

        {/* Dual Export iOS Share Sheet Modal */}
        <ExportModal
          open={exportOpen}
          photo={photoSource}
          state={effectiveState}
          orgLogos={orgLogos}
          onClose={() => setExportOpen(false)}
        />
      </div>
    );

  return (
    <div className="flex h-[100dvh] w-full overflow-hidden bg-[#f4f7fc]">
      <DesktopSidebar
        mobileOpen={mobileMenuOpen}
        onMobileClose={() => setMobileMenuOpen(false)}
      />
      <div className="flex-1 min-w-0 h-[100dvh] overflow-hidden">{content}</div>
    </div>
  );
}
