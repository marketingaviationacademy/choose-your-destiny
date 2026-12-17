import { useCallback, useEffect, useRef, useState } from 'react';
import { cockpitAudio } from './audio/cockpitAudio';
import { AcademyLogo } from './components/AcademyLogo';
import { AviationBackground } from './components/AviationBackground';
import { AviationInstrumentStage } from './components/AviationInstrumentStage';
import { GatewayButton } from './components/GatewayButton';
import { OpeningIntro } from './components/OpeningIntro';
import { RunwayGraphic } from './components/RunwayGraphic';
import { GATEWAY_LINKS, type GatewayLinkItem } from './data/gatewayLinks';

const BUTTON_DELAY_CLASSES = [
  '[animation-delay:190ms]',
  '[animation-delay:260ms]',
  '[animation-delay:330ms]',
  '[animation-delay:400ms]',
] as const;

export default function App() {
  const [showIntro, setShowIntro] = useState(true);
  const showIntroRef = useRef(true);
  const [hoveredLink, setHoveredLink] = useState<GatewayLinkItem | null>(null);
  const [activatedId, setActivatedId] = useState<GatewayLinkItem['id'] | null>(null);
  const activationTimerRef = useRef<number | null>(null);

  useEffect(() => {
    showIntroRef.current = showIntro;
  }, [showIntro]);

  // Automatically attempt cockpit background ambience & intro startup audio on load;
  // silently unlocks on first interaction if browser autoplay policies defer audio.
  useEffect(() => {
    cockpitAudio.initAutomaticExperience(() => showIntroRef.current);

    return () => {
      if (activationTimerRef.current !== null) {
        window.clearTimeout(activationTimerRef.current);
      }
      cockpitAudio.dispose();
    };
  }, []);

  const handleIntroComplete = useCallback(() => {
    showIntroRef.current = false;
    setShowIntro(false);
  }, []);

  const handleHoverStart = useCallback((item: GatewayLinkItem) => {
    setHoveredLink(item);
    cockpitAudio.playSwitchTick(false);
  }, []);

  const handleHoverEnd = useCallback(() => {
    setHoveredLink(null);
  }, []);

  const handleSelectLink = useCallback((item: GatewayLinkItem) => {
    cockpitAudio.playButtonSound(item.id);
    setActivatedId(item.id);
    setHoveredLink(item);

    if (activationTimerRef.current !== null) {
      window.clearTimeout(activationTimerRef.current);
    }
    activationTimerRef.current = window.setTimeout(() => {
      setActivatedId(null);
    }, 650);
  }, []);

  const activeStageLink =
    GATEWAY_LINKS.find((link) => link.id === activatedId) ?? hoveredLink;

  return (
    <div className="relative flex min-h-screen w-full flex-col bg-white text-[#22262C]">
      {/* Short, elegant opening experience with Skip Intro */}
      {showIntro && <OpeningIntro onComplete={handleIntroComplete} />}

      {/* Subtle animated flight-path & aircraft silhouette background layer */}
      <AviationBackground />

      {/* Top Header: Official Academy Logo */}
      <header className="relative z-20 mx-auto flex w-full max-w-[1200px] items-center justify-center px-5 pt-6 pb-2 sm:justify-start sm:px-8 sm:pt-8 lg:px-12">
        <div className="animate-gateway-fade flex items-center justify-center sm:justify-start">
          <AcademyLogo size="header" />
        </div>
      </header>

      {/* Main Digital Gateway Workspace */}
      <main
        key={showIntro ? 'preload' : 'live'}
        className="relative z-10 mx-auto flex w-full max-w-[1200px] flex-1 flex-col justify-center px-5 pt-8 pb-8 sm:px-8 sm:pt-10 lg:px-12 lg:pt-8"
      >
        <div className="grid w-full grid-cols-1 items-center gap-12 lg:grid-cols-12 lg:gap-10">
          {/* Primary Focus Column: Status, Heading & Four Interactive Navigation Controls */}
          <section className="mx-auto flex w-full max-w-[540px] flex-col lg:col-span-6 lg:mx-0 lg:max-w-[530px]">
            {/* Minimal Aviation Status Element (clean unboxed cockpit metadata) */}
            <div className="animate-gateway-up flex flex-wrap items-center justify-center gap-x-2.5 gap-y-1 text-[11px] font-normal tracking-[0.11em] text-[#7A828F] uppercase [animation-delay:40ms] lg:justify-start">
              <span>
                FLIGHT STATUS: <span className="text-[#E1251B]">READY</span>
              </span>
              <span aria-hidden="true" className="text-[#D2D7E0]">
                ·
              </span>
              <span>DESTINATION: YOUR NEXT JOURNEY</span>
            </div>

            {/* Subtle horizon accent rule */}
            <div
              aria-hidden="true"
              className="animate-gateway-fade mx-auto mt-5 mb-5 h-[1.5px] w-9 bg-[#E1251B]/80 [animation-delay:80ms] lg:mx-0"
            />

            {/* Main Heading */}
            <h1 className="animate-gateway-up text-center text-[22px] leading-[1.32] font-normal tracking-[0.06em] text-balance text-[#1F2329] [animation-delay:110ms] sm:text-[26px] lg:text-left">
              YOUR AVIATION JOURNEY STARTS HERE.
            </h1>

            {/* Supporting Text */}
            <p className="animate-gateway-up mt-3.5 text-center text-[14.5px] leading-[1.68] font-normal text-[#636B77] [animation-delay:150ms] sm:text-[15px] lg:text-left">
              Explore our world of aviation. Connect with us and take your next step towards the
              skies.
            </p>

            {/* Four Primary Cockpit Navigation Controls */}
            <nav
              aria-label="Airways Aviation Academy official destinations"
              className="mt-8 flex w-full flex-col gap-3.5 sm:mt-9"
            >
              {GATEWAY_LINKS.map((item, idx) => (
                <GatewayButton
                  key={item.id}
                  item={item}
                  delayClass={BUTTON_DELAY_CLASSES[idx] ?? '[animation-delay:400ms]'}
                  isActivated={activatedId === item.id}
                  onHoverStart={handleHoverStart}
                  onHoverEnd={handleHoverEnd}
                  onSelect={handleSelectLink}
                />
              ))}
            </nav>
          </section>

          {/* Desktop Right-Side (Mobile Below-Buttons) Technical Aircraft & Compass Stage */}
          <aside className="animate-gateway-fade mx-auto flex w-full max-w-[460px] flex-col items-center justify-center [animation-delay:240ms] lg:col-span-6 lg:max-w-none">
            <AviationInstrumentStage activeLink={activeStageLink} />
          </aside>
        </div>

        {/* Subtle Animated Runway Graphic near the footer */}
        <div className="mt-12 w-full sm:mt-14 lg:mt-16">
          <RunwayGraphic />
        </div>
      </main>

      {/* Minimal Centered Footer */}
      <footer className="animate-gateway-up relative z-10 mx-auto w-full max-w-[1200px] px-5 pt-2 pb-10 text-center [animation-delay:540ms] sm:pb-12">
        <p className="text-[11.5px] leading-[1.6] font-normal tracking-[0.1em] text-[#5F6773] uppercase">
          STAY CONNECTED. STAY INSPIRED. STAY AVIATION.
        </p>
        <p className="mt-1.5 text-[12px] font-normal tracking-[0.04em] text-[#929AA6]">
          Airways Aviation Academy | Hyderabad
        </p>
      </footer>
    </div>
  );
}
