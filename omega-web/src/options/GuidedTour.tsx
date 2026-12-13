import React, { useEffect, useLayoutEffect, useState } from 'react';
import { X } from 'lucide-react';
import { Button } from '../components/ui';
import { tr } from '../lib/i18n';
import { useOmegaTarget } from '../lib/omegaTarget';
import { useOptions } from './OptionsContext';

export type TourId = 'options' | 'switch';

interface TourStep {
  id: string;
  textKey: string;
  selector: string | null;
  placement: 'right' | 'top' | 'bottom' | 'top-right';
  showSkip?: boolean;
  isFinal?: boolean;
}

const TOURS: Record<TourId, TourStep[]> = {
  options: [
    {
      id: 'fixed-profile-step',
      textKey: 'options_guide_fixedProfileStep',
      selector: '.as-nav-item[data-profile-type="FixedProfile"]',
      placement: 'right',
      showSkip: true,
    },
    {
      id: 'fixed-servers-step',
      textKey: 'options_guide_fixedServersStep',
      selector: '[data-testid="fixed-servers"]',
      placement: 'top',
      showSkip: true,
    },
    {
      id: 'auto-switch-profile-step',
      textKey: 'options_guide_autoSwitchProfileStep',
      selector: '.as-nav-item[data-profile-type="SwitchProfile"]',
      placement: 'right',
      showSkip: true,
    },
    {
      id: 'add-more-profiles-step',
      textKey: 'options_guide_addMoreProfilesStep',
      selector: '[data-tour="nav-new-profile"]',
      placement: 'right',
      isFinal: true,
    },
  ],
  switch: [
    {
      id: 'condition-step',
      textKey: 'options_guide_conditionStep',
      selector: '.as-switch-rule-row',
      placement: 'bottom',
      showSkip: true,
    },
    {
      id: 'condition-type-step',
      textKey: 'options_guide_conditionTypeStep',
      selector: '[data-tour="condition-type-th"]',
      placement: 'bottom',
      showSkip: true,
    },
    {
      id: 'condition-profile-step',
      textKey: 'options_guide_conditionProfileStep',
      selector: '[data-tour="switch-rule-row-target"]',
      placement: 'bottom',
      showSkip: true,
    },
    {
      id: 'switch-default-step',
      textKey: 'options_guide_switchDefaultStep',
      selector: '[data-testid="switch-default-row"]',
      placement: 'top',
      showSkip: true,
    },
    {
      id: 'apply-switch-profile-step',
      textKey: 'options_guide_applySwitchProfileStep',
      selector: null,
      placement: 'top-right',
      isFinal: true,
    },
  ],
};

interface Rect {
  top: number;
  left: number;
  width: number;
  height: number;
}

const POPOVER_WIDTH = 340;
const MARGIN = 14;

function computePopoverStyle(rect: Rect | null, placement: TourStep['placement']): React.CSSProperties {
  if (!rect || placement === 'top-right') {
    return { top: 20, right: 20, width: POPOVER_WIDTH };
  }

  const vw = window.innerWidth || 1024;
  const vh = window.innerHeight || 768;
  const estHeight = 160;
  let top = rect.top;
  let left = rect.left;

  if (placement === 'right') {
    left = rect.left + rect.width + MARGIN;
    top = rect.top + rect.height / 2 - estHeight / 2;
  } else if (placement === 'bottom') {
    top = rect.top + rect.height + MARGIN;
    left = rect.left + rect.width / 2 - POPOVER_WIDTH / 2;
  } else if (placement === 'top') {
    top = rect.top - estHeight - MARGIN;
    left = rect.left + rect.width / 2 - POPOVER_WIDTH / 2;
    if (top < MARGIN) {
      top = rect.top + rect.height + MARGIN;
    }
  }

  left = Math.max(MARGIN, Math.min(left, vw - POPOVER_WIDTH - MARGIN));
  top = Math.max(MARGIN, Math.min(top, vh - estHeight - MARGIN));

  return { top, left, width: POPOVER_WIDTH };
}

export const GuidedTour: React.FC = () => {
  const target = useOmegaTarget();
  const { activeTour, stopTour } = useOptions();
  const [stepIndex, setStepIndex] = useState(0);
  const [targetRect, setTargetRect] = useState<Rect | null>(null);

  useEffect(() => {
    setStepIndex(0);
  }, [activeTour]);

  const steps = activeTour ? TOURS[activeTour] : null;
  const step = steps ? steps[stepIndex] : null;

  useEffect(() => {
    if (!activeTour) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        stopTour();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeTour, stopTour]);

  useLayoutEffect(() => {
    if (!step) {
      setTargetRect(null);
      return;
    }
    let rafId = 0;
    let attempts = 0;

    const measure = () => {
      if (!step.selector) {
        setTargetRect(null);
        return;
      }
      const el = document.querySelector<HTMLElement>(step.selector);
      if (!el) {
        if (attempts < 15) {
          attempts += 1;
          rafId = window.requestAnimationFrame(measure);
        } else {
          setTargetRect(null);
        }
        return;
      }
      if (typeof el.scrollIntoView === 'function') {
        el.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      }
      const r = el.getBoundingClientRect();
      if (r.width === 0 && r.height === 0) {
        setTargetRect(null);
        return;
      }
      setTargetRect({ top: r.top, left: r.left, width: r.width, height: r.height });
    };

    measure();
    const onResizeOrScroll = () => measure();
    window.addEventListener('resize', onResizeOrScroll);
    window.addEventListener('scroll', onResizeOrScroll, true);
    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', onResizeOrScroll);
      window.removeEventListener('scroll', onResizeOrScroll, true);
    };
  }, [step]);

  if (!activeTour || !steps || !step) return null;

  const isLast = step.isFinal || stepIndex >= steps.length - 1;
  const popoverStyle = computePopoverStyle(targetRect, step.placement);

  const handleNext = () => {
    if (isLast) {
      stopTour();
    } else {
      setStepIndex((i) => i + 1);
    }
  };

  const pad = 4;
  const cutTop = targetRect ? Math.max(0, targetRect.top - pad) : 0;
  const cutLeft = targetRect ? Math.max(0, targetRect.left - pad) : 0;
  const cutWidth = targetRect ? targetRect.width + pad * 2 : 0;
  const cutHeight = targetRect ? targetRect.height + pad * 2 : 0;
  const cutBottom = cutTop + cutHeight;
  const cutRight = cutLeft + cutWidth;

  return (
    <div className="as-tour-layer" data-testid={`guided-tour-${activeTour}`}>
      {targetRect ? (
        <>
          <div className="as-tour-scrim" aria-hidden="true" style={{ top: 0, left: 0, right: 0, height: cutTop }} />
          <div className="as-tour-scrim" aria-hidden="true" style={{ top: cutBottom, left: 0, right: 0, bottom: 0 }} />
          <div className="as-tour-scrim" aria-hidden="true" style={{ top: cutTop, left: 0, width: cutLeft, height: cutHeight }} />
          <div className="as-tour-scrim" aria-hidden="true" style={{ top: cutTop, left: cutRight, right: 0, height: cutHeight }} />
          <div
            className="as-tour-spotlight"
            aria-hidden="true"
            style={{
              top: cutTop,
              left: cutLeft,
              width: cutWidth,
              height: cutHeight,
            }}
          />
        </>
      ) : (
        <div className="as-tour-scrim" aria-hidden="true" style={{ inset: 0 }} />
      )}
      <div
        className="as-tour-popover"
        role="region"
        aria-label={tr('options_welcomeTitle', undefined, target)}
        style={popoverStyle}
      >
        <div className="as-tour-header">
          <span className="as-badge as-badge-accent">
            {stepIndex + 1} / {steps.length}
          </span>
          <Button
            variant="ghost"
            size="sm"
            iconOnly
            aria-label="Close walkthrough"
            onClick={stopTour}
          >
            <X size={14} />
          </Button>
        </div>
        <div className="as-tour-body">
          {tr(step.textKey, undefined, target)
            .split(/<br\s*\/?>/i)
            .map((part) => part.trim())
            .filter(Boolean)
            .map((part, idx) => (
              <p key={idx} dangerouslySetInnerHTML={{ __html: part }} />
            ))}
        </div>
        <div className="as-tour-footer">
          {step.showSkip && (
            <Button variant="ghost" size="sm" onClick={stopTour}>
              {tr('options_guideSkip', undefined, target)}
            </Button>
          )}
          <Button variant="primary" size="sm" onClick={handleNext}>
            {tr(isLast ? 'options_guideDone' : 'options_guideNext', undefined, target)}
          </Button>
        </div>
      </div>
    </div>
  );
};
