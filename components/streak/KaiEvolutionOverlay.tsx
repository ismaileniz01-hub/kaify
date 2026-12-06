"use client";

import Image from "next/image";
import { KAI_LEVEL_THRESHOLDS, KAI_LEVEL_AVATARS, type KaiLevel } from "@/lib/kai-level";
import { getMotionBudget, particleCount } from "@/lib/motion/perf-guards";

type KaiEvolutionOverlayProps = {
  pendingKaiLevel: KaiLevel;
  evolutionPhase: "idle" | "burning" | "evolving" | "done";
  t: (key: string, params?: Record<string, string | number>) => string;
};

export function KaiEvolutionOverlay({ pendingKaiLevel, evolutionPhase, t }: KaiEvolutionOverlayProps) {
  const prevLevel = (pendingKaiLevel - 1) as KaiLevel;
  const isLevel2 = pendingKaiLevel === 2;
  const isLevel3 = pendingKaiLevel === 3;
  const isLevel4 = pendingKaiLevel === 4;

  // Level'e göre renk paleti
  const colors = isLevel2 
    ? { primary: '#ff6b00', secondary: '#ffd700', accent: '#ff4500', glow: 'rgba(251,191,36,0.8)', text: 'text-orange-300', textGlow: 'rgba(255,100,0,0.8)' }
    : isLevel3
    ? { primary: '#8b5cf6', secondary: '#a78bfa', accent: '#7c3aed', glow: 'rgba(139,92,246,0.8)', text: 'text-purple-300', textGlow: 'rgba(139,92,246,0.8)' }
    : { primary: '#a855f7', secondary: '#c084fc', accent: '#7c3aed', glow: 'rgba(168,85,247,0.9)', text: 'text-purple-300', textGlow: 'rgba(168,85,247,0.9)' };

  // Level 3 için ekstra efektler
  const extraEffects = isLevel3 || isLevel4;

  const bgGrad = isLevel2 
    ? 'from-orange-700/50 via-orange-500/40 to-transparent'
    : isLevel3
    ? 'from-purple-700/50 via-purple-500/40 to-transparent'
    : 'from-purple-700/50 via-purple-500/40 to-transparent';
  const bgGrad2 = isLevel2
    ? 'from-yellow-500/30 via-orange-400/20 to-transparent'
    : isLevel3
    ? 'from-violet-500/30 via-purple-400/20 to-transparent'
    : 'from-violet-500/30 via-purple-400/20 to-transparent';
  const flameGrad = isLevel2
    ? 'linear-gradient(to top, rgba(255,80,0,0.9), rgba(255,150,0,0.6), transparent)'
    : isLevel3
    ? 'linear-gradient(to top, rgba(139,92,246,0.9), rgba(167,139,250,0.6), transparent)'
    : 'linear-gradient(to top, rgba(168,85,247,0.9), rgba(196,113,245,0.6), transparent)';
  const flameGrad2 = isLevel2
    ? 'linear-gradient(to top, rgba(255,200,0,0.9), rgba(255,255,100,0.5), transparent)'
    : isLevel3
    ? 'linear-gradient(to top, rgba(196,181,253,0.9), rgba(255,255,255,0.5), transparent)'
    : 'linear-gradient(to top, rgba(233,213,255,0.9), rgba(255,255,255,0.5), transparent)';
  const sparkColors = isLevel2
    ? ['#ffd700', '#ff6b00', '#ff4500', '#ff0000', '#ffff00']
    : isLevel3
    ? ['#a78bfa', '#8b5cf6', '#7c3aed', '#6d28d9', '#c4b5fd']
    : ['#c084fc', '#a78bfa', '#e9d5ff', '#7c3aed', '#d8b4fe'];
  const ringColor1 = isLevel2 ? 'rgba(251,191,36,0.4)' : isLevel3 ? 'rgba(139,92,246,0.4)' : 'rgba(168,85,247,0.5)';
  const ringColor2 = isLevel2 ? 'rgba(251,146,60,0.3)' : isLevel3 ? 'rgba(124,58,237,0.3)' : 'rgba(147,51,234,0.3)';
  const lightGrad = isLevel2
    ? 'from-amber-400/30 via-yellow-300/20 to-transparent'
    : isLevel3
    ? 'from-purple-400/30 via-violet-300/20 to-transparent'
    : 'from-purple-400/30 via-violet-300/20 to-transparent';
  const lightGrad2 = isLevel2
    ? 'from-white/20 via-amber-300/30 to-transparent'
    : isLevel3
    ? 'from-white/20 via-purple-300/30 to-transparent'
    : 'from-white/20 via-purple-300/30 to-transparent';
  const lightGrad3 = isLevel2
    ? 'from-white/30 via-yellow-200/40 to-transparent'
    : isLevel3
    ? 'from-white/30 via-violet-200/40 to-transparent'
    : 'from-white/30 via-violet-200/40 to-transparent';
  const beamColor = isLevel2 ? 'rgba(251,191,36,0.6)' : isLevel3 ? 'rgba(139,92,246,0.6)' : 'rgba(168,85,247,0.7)';
  const fireRingGrad = isLevel2
    ? 'from-orange-500/40 via-red-500/30 to-transparent'
    : isLevel3
    ? 'from-purple-500/40 via-violet-500/30 to-transparent'
    : 'from-purple-500/40 via-violet-500/30 to-transparent';
  const fireRingGrad2 = isLevel2
    ? 'from-yellow-400/30 via-orange-500/20 to-transparent'
    : isLevel3
    ? 'from-violet-400/30 via-purple-500/20 to-transparent'
    : 'from-violet-400/30 via-purple-500/20 to-transparent';
  const overlayGrad = isLevel2
    ? 'from-transparent via-orange-500/40 to-red-600/70'
    : isLevel3
    ? 'from-transparent via-purple-500/40 to-violet-600/70'
    : 'from-transparent via-purple-500/40 to-violet-600/70';
  const heatColor = isLevel2 ? 'rgba(255,100,0,0.15)' : isLevel3 ? 'rgba(139,92,246,0.15)' : 'rgba(168,85,247,0.15)';
  const meltGrad = isLevel2
    ? 'from-red-500/20 to-transparent'
    : isLevel3
    ? 'from-violet-500/20 to-transparent'
    : 'from-violet-500/20 to-transparent';
  const bornGlowGrad = isLevel2
    ? 'from-amber-400/30 via-yellow-300/20 to-transparent'
    : isLevel3
    ? 'from-purple-400/30 via-violet-300/20 to-transparent'
    : 'from-purple-400/30 via-violet-300/20 to-transparent';
  const bornGlowGrad2 = isLevel2
    ? 'from-white/20 via-amber-300/30 to-transparent'
    : isLevel3
    ? 'from-white/20 via-purple-300/30 to-transparent'
    : 'from-white/20 via-purple-300/30 to-transparent';
  const beamGrad = isLevel2
    ? 'from-transparent via-amber-400/40 to-transparent'
    : isLevel3
    ? 'from-transparent via-purple-400/40 to-transparent'
    : 'from-transparent via-purple-400/40 to-transparent';
  const beamGrad2 = isLevel2
    ? 'from-transparent via-yellow-300/30 to-transparent'
    : isLevel3
    ? 'from-transparent via-violet-300/30 to-transparent'
    : 'from-transparent via-violet-300/30 to-transparent';
  const explosionGrad = isLevel2
    ? 'from-amber-400/40 via-yellow-300/30 to-transparent'
    : isLevel3
    ? 'from-purple-400/40 via-violet-300/30 to-transparent'
    : 'from-purple-400/40 via-violet-300/30 to-transparent';
  const explosionGrad2 = isLevel2
    ? 'from-white/30 via-amber-300/40 to-transparent'
    : isLevel3
    ? 'from-white/30 via-purple-300/40 to-transparent'
    : 'from-white/30 via-purple-300/40 to-transparent';
  const explosionGrad3 = isLevel2
    ? 'from-yellow-200/40 via-white/30 to-transparent'
    : isLevel3
    ? 'from-violet-200/40 via-white/30 to-transparent'
    : 'from-violet-200/40 via-white/30 to-transparent';
  const haloGrad = isLevel2
    ? 'from-amber-400/20 via-yellow-300/10 to-transparent'
    : isLevel3
    ? 'from-purple-400/20 via-violet-300/10 to-transparent'
    : 'from-purple-400/20 via-violet-300/10 to-transparent';
  const dripColors = isLevel2
    ? { c1: 'from-orange-400 to-transparent', c2: 'from-red-400 to-transparent', c3: 'from-yellow-400 to-transparent' }
    : isLevel3
    ? { c1: 'from-purple-400 to-transparent', c2: 'from-violet-400 to-transparent', c3: 'from-fuchsia-400 to-transparent' }
    : { c1: 'from-purple-400 to-transparent', c2: 'from-violet-400 to-transparent', c3: 'from-fuchsia-400 to-transparent' };
  const energyColors = isLevel2
    ? ['#ffd700', '#ff6b00', '#ffffff', '#ff4500', '#ffff00']
    : isLevel3
    ? ['#a78bfa', '#8b5cf6', '#ffffff', '#7c3aed', '#c4b5fd']
    : ['#c084fc', '#a78bfa', '#e9d5ff', '#7c3aed', '#d8b4fe'];
  const transGrad = isLevel2
    ? 'from-orange-500 via-amber-400 to-yellow-300'
    : isLevel3
    ? 'from-purple-500 via-violet-400 to-fuchsia-300'
    : 'from-purple-500 via-violet-400 to-fuchsia-300';
  const transGrad2 = isLevel2
    ? 'from-red-400 via-amber-300 to-white'
    : isLevel3
    ? 'from-violet-400 via-purple-300 to-white'
    : 'from-violet-400 via-purple-300 to-white';
  const transGrad3 = isLevel2
    ? 'from-yellow-300 via-white to-yellow-300'
    : isLevel3
    ? 'from-fuchsia-300 via-white to-fuchsia-300'
    : 'from-fuchsia-300 via-white to-fuchsia-300';
  const filterStyle = isLevel2
    ? 'brightness(2.2) saturate(1.8) sepia(0.6) hue-rotate(-15deg) contrast(1.3)'
    : isLevel3
    ? 'brightness(2.2) saturate(1.8) sepia(0.6) hue-rotate(240deg) contrast(1.3)'
    : 'brightness(2.2) saturate(1.8) sepia(0.6) hue-rotate(270deg) contrast(1.3)';
  const oldFilter = isLevel2
    ? 'grayscale(1) brightness(0.3) sepia(0.5)'
    : isLevel3
    ? 'grayscale(1) brightness(0.3) sepia(0.5) hue-rotate(240deg)'
    : 'grayscale(1) brightness(0.3) sepia(0.5) hue-rotate(270deg)';
  const newFilter = isLevel2
    ? 'brightness(1.8) saturate(1.4) drop-shadow(0 0 40px rgba(251,191,36,0.8))'
    : isLevel3
    ? 'brightness(1.8) saturate(1.4) drop-shadow(0 0 40px rgba(139,92,246,0.8))'
    : 'brightness(1.8) saturate(1.4) drop-shadow(0 0 40px rgba(168,85,247,0.8))';
  const finalFilter = isLevel2
    ? 'drop-shadow(0 0 40px rgba(251,191,36,0.7)) drop-shadow(0 0 80px rgba(251,146,60,0.3))'
    : isLevel3
    ? 'drop-shadow(0 0 40px rgba(139,92,246,0.7)) drop-shadow(0 0 80px rgba(124,58,237,0.3))'
    : 'drop-shadow(0 0 50px rgba(168,85,247,0.8)) drop-shadow(0 0 100px rgba(147,51,234,0.4))';
  const textShadowStyle = isLevel2
    ? '0 0 10px rgba(255,100,0,0.8), 0 0 30px rgba(255,50,0,0.4), 0 0 60px rgba(255,0,0,0.2)'
    : isLevel3
    ? '0 0 10px rgba(139,92,246,0.8), 0 0 30px rgba(124,58,237,0.4), 0 0 60px rgba(88,28,135,0.2)'
    : '0 0 10px rgba(168,85,247,0.8), 0 0 30px rgba(147,51,234,0.4), 0 0 60px rgba(126,34,206,0.2)';
  const textShadowStyle2 = isLevel2
    ? '0 0 15px rgba(251,191,36,0.8), 0 0 40px rgba(251,146,60,0.4), 0 0 80px rgba(251,191,36,0.2)'
    : isLevel3
    ? '0 0 15px rgba(139,92,246,0.8), 0 0 40px rgba(124,58,237,0.4), 0 0 80px rgba(139,92,246,0.2)'
    : '0 0 15px rgba(168,85,247,0.8), 0 0 40px rgba(147,51,234,0.4), 0 0 80px rgba(168,85,247,0.2)';
  const textShadowStyle3 = isLevel2
    ? '0 0 20px rgba(251,191,36,0.5), 0 0 40px rgba(251,146,60,0.3)'
    : isLevel3
    ? '0 0 20px rgba(139,92,246,0.5), 0 0 40px rgba(124,58,237,0.3)'
    : '0 0 20px rgba(168,85,247,0.5), 0 0 40px rgba(147,51,234,0.3)';

  const motion = getMotionBudget();
  const p = (n: number) => particleCount(n, motion);
  const shake =
    !motion.effects
      ? "none"
      : evolutionPhase === "burning"
        ? "screenShake 0.03s ease-in-out infinite, screenShake2 0.05s ease-in-out infinite 0.015s"
        : evolutionPhase === "evolving"
          ? "screenShake 0.04s ease-in-out infinite, screenShake3 0.06s ease-in-out infinite 0.02s"
          : evolutionPhase === "done" && isLevel4
            ? "screenShake 0.05s ease-in-out infinite, screenShake4 0.07s ease-in-out infinite 0.025s, screenShake2 0.09s ease-in-out infinite 0.04s"
            : evolutionPhase === "done"
              ? "screenShake 0.06s ease-in-out infinite, screenShake3 0.08s ease-in-out infinite 0.03s"
              : "none";

  return (
    <div className="reduced-motion-static fixed inset-0 z-50 flex items-center justify-center bg-black/95" style={{
      animation: shake,
    }}>

      {/* ===== YANMA FAZI ===== */}
      {evolutionPhase === "burning" && (
        <div className="relative flex flex-col items-center gap-4">
          {/* Alev tabanı - büyük ateş topu */}
          <div className={`absolute bottom-[25%] left-1/2 h-64 w-64 -translate-x-1/2 rounded-full bg-gradient-to-t ${bgGrad} blur-3xl`} style={{ animation: motion.effects ? 'fireBase 0.5s ease-in-out infinite' : 'none' }} />
          <div className={`absolute bottom-[25%] left-1/2 h-48 w-48 -translate-x-1/2 rounded-full bg-gradient-to-t ${bgGrad2} blur-2xl`} style={{ animation: motion.effects ? 'fireBase 0.7s ease-in-out infinite 0.15s' : 'none' }} />

          {/* Duman bulutları */}
          {[...Array(p(6))].map((_, i) => {
            const angle = (i / 6) * Math.PI * 2;
            const dist = 80 + Math.random() * 60;
            const x = Math.cos(angle) * dist;
            const y = Math.sin(angle) * dist - 40;
            return (
              <div
                key={`smoke-${i}`}
                className="absolute rounded-full"
                style={{
                  width: `${40 + Math.random() * 60}px`,
                  height: `${40 + Math.random() * 60}px`,
                  background: `radial-gradient(circle, rgba(100,80,60,0.3), transparent)`,
                  left: '50%',
                  top: '30%',
                  transform: `translate(calc(-50% + ${x}px), ${y}px)`,
                  animation: `smokeRise ${2 + Math.random() * 2}s ${Math.random() * 2}s ease-out infinite`,
                  filter: `blur(${8 + Math.random() * 12}px)`,
                }}
              />
            );
          })}

          {/* Yükselen alevler - 3 katman */}
          {[...Array(p(8))].map((_, i) => {
            const angle = (i / 8) * Math.PI * 2;
            const x = Math.cos(angle) * 50;
            const delay = i * 0.12;
            return (
              <div key={`flame-outer-${i}`}>
                <div
                  className="absolute bottom-[30%] left-1/2 h-24 w-4 -translate-x-1/2 rounded-full"
                  style={{
                    background: flameGrad,
                    transform: `translate(calc(-50% + ${x}px), 0) rotate(${(Math.random() - 0.5) * 40}deg)`,
                    animation: `flameRise ${0.6 + Math.random() * 0.4}s ${delay}s ease-out infinite`,
                    filter: `blur(${3 + Math.random() * 3}px)`,
                  }}
                />
                <div
                  className="absolute bottom-[30%] left-1/2 h-16 w-2 -translate-x-1/2 rounded-full"
                  style={{
                    background: flameGrad2,
                    transform: `translate(calc(-50% + ${x * 0.6}px), 0) rotate(${(Math.random() - 0.5) * 20}deg)`,
                    animation: `flameRise ${0.4 + Math.random() * 0.3}s ${delay + 0.06}s ease-out infinite`,
                    filter: `blur(2px)`,
                  }}
                />
              </div>
            );
          })}

          {/* Level 3 için ekstra mor kristal kıvılcımları */}
          {extraEffects && [...Array(p(20))].map((_, i) => {
            const angle = Math.random() * Math.PI * 2;
            const dist = 50 + Math.random() * 150;
            const x = Math.cos(angle) * dist;
            const y = Math.sin(angle) * dist - 50;
            const size = 2 + Math.random() * 5;
            return (
              <div
                key={`crystal-${i}`}
                className="absolute"
                style={{
                  left: '50%',
                  top: '35%',
                  transform: `translate(${x}px, ${y}px)`,
                  animation: `sparkBurst ${1.5 + Math.random() * 2}s ${Math.random() * 3}s ease-out infinite`,
                }}
              >
                <div
                  className="rounded-sm"
                  style={{
                    width: `${size}px`,
                    height: `${size * 1.5}px`,
                    background: `linear-gradient(to bottom, rgba(196,181,253,0.9), rgba(139,92,246,0.4))`,
                    boxShadow: `0 0 ${size * 3}px rgba(139,92,246,0.6)`,
                    transform: `rotate(${Math.random() * 360}deg)`,
                    clipPath: 'polygon(50% 0%, 100% 25%, 100% 75%, 50% 100%, 0% 75%, 0% 25%)',
                  }}
                />
              </div>
            );
          })}

          {/* Kıvılcım yağmuru - 30 adet */}
          {[...Array(p(30))].map((_, i) => {
            const angle = Math.random() * Math.PI * 2;
            const dist = 30 + Math.random() * 120;
            const x = Math.cos(angle) * dist;
            const y = Math.sin(angle) * dist - 30;
            const size = 1 + Math.random() * 3;
            return (
              <div
                key={`spark-${i}`}
                className="absolute rounded-full"
                style={{
                  width: `${size}px`,
                  height: `${size}px`,
                  background: sparkColors[i % sparkColors.length],
                  left: '50%',
                  top: '35%',
                  transform: `translate(${x}px, ${y}px)`,
                  animation: `sparkBurst ${0.8 + Math.random() * 1.2}s ${Math.random() * 2}s ease-out infinite`,
                  boxShadow: `0 0 ${2 + size * 2}px ${sparkColors[i % sparkColors.length]}`,
                }}
              />
            );
          })}

          {/* Eski Kai Level - yoğun yanma */}
          <div className="relative z-10 mt-24">
            <div className="relative" style={{ animation: 'burnShake 0.08s ease-in-out infinite' }}>
              {/* Alev çerçevesi */}
              <div className={`absolute -inset-8 rounded-full bg-gradient-to-b ${fireRingGrad} blur-2xl`} style={{ animation: 'fireRing 0.3s ease-in-out infinite' }} />
              <div className={`absolute -inset-4 rounded-full bg-gradient-to-b ${fireRingGrad2} blur-xl`} style={{ animation: 'fireRing 0.4s ease-in-out infinite 0.1s' }} />

              <Image
                src={KAI_LEVEL_AVATARS[prevLevel]}
                alt={t("streak.kai_level", { level: prevLevel })}
                width={128}
                height={128}
                className="h-32 w-32 object-contain"
                style={{
                  filter: filterStyle,
                  animation: 'burnPulse 0.15s ease-in-out infinite',
                }}
              />
              {/* Alev overlay */}
              <div className={`absolute inset-0 rounded-full bg-gradient-to-b ${overlayGrad} mix-blend-overlay`} style={{ animation: 'burnOverlay 0.2s ease-in-out infinite' }} />
              {/* Sıcaklık dalgası */}
              <div className="absolute -inset-6 rounded-full" style={{ animation: 'heatWave 0.5s ease-in-out infinite', background: `radial-gradient(circle, ${heatColor}, transparent 70%)` }} />
            </div>
          </div>

          {/* Alev yazısı */}
          <p className={`relative z-10 text-lg font-black tracking-[0.3em] ${colors.text}`} style={{ 
            animation: 'flicker 0.08s ease-in-out infinite',
            textShadow: textShadowStyle
          }}>
            {t("streak.evolving")}
          </p>

          {/* Alev çubuğu */}
          <div className="relative z-10 flex gap-1.5">
            {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => (
              <div
                key={i}
                className="w-1.5 rounded-full"
                style={{
                  height: `${12 + Math.random() * 20}px`,
                  background: i % 2 === 0 ? colors.primary : colors.secondary,
                  animation: `flameBar ${0.4 + Math.random() * 0.3}s ${i * 0.08}s ease-in-out infinite`,
                  boxShadow: `0 0 6px ${i % 2 === 0 ? colors.primary : colors.secondary}`,
                }}
              />
            ))}
          </div>
        </div>
      )}

      {/* ===== DÖNÜŞÜM FAZI ===== */}
      {evolutionPhase === "evolving" && (
        <div className="relative flex flex-col items-center gap-4" style={{ animation: 'screenShake 0.1s ease-in-out infinite' }}>
          {/* Işık halkaları - çok katmanlı */}
          {[...Array(p(8))].map((_, i) => (
            <div
              key={`ring-${i}`}
              className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full"
              style={{
                width: `${80 + i * 50}px`,
                height: `${80 + i * 50}px`,
                border: `2px solid ${i % 2 === 0 ? ringColor1 : ringColor2}`,
                animation: `lightRing ${1.2 + i * 0.2}s ease-out infinite`,
                animationDelay: `${i * 0.15}s`,
                boxShadow: `inset 0 0 ${10 + i * 5}px ${i % 2 === 0 ? ringColor1.replace('0.4', '0.1') : ringColor2.replace('0.3', '0.05')}`,
              }}
            />
          ))}

          {/* Işık patlaması - merkez */}
          <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2">
            <div className={`h-96 w-96 rounded-full bg-gradient-to-br ${lightGrad} blur-3xl`} style={{ animation: 'lightPulse 0.5s ease-in-out infinite' }} />
            <div className={`absolute inset-8 rounded-full bg-gradient-to-br ${lightGrad2} blur-2xl`} style={{ animation: 'lightPulse 0.7s ease-in-out infinite 0.15s' }} />
            <div className={`absolute inset-16 rounded-full bg-gradient-to-br ${lightGrad3} blur-xl`} style={{ animation: 'lightPulse 0.4s ease-in-out infinite 0.3s' }} />
          </div>

          {/* Level 3 için büyülü semboller */}
          {extraEffects && [...Array(p(8))].map((_, i) => {
            const angle = (i / 8) * Math.PI * 2;
            const dist = 100 + Math.random() * 80;
            const x = Math.cos(angle) * dist;
            const y = Math.sin(angle) * dist;
            const symbols = ['✦', '✧', '◇', '○', '☆', '❋', '✶', '✴'];
            return (
              <div
                key={`symbol-${i}`}
                className="absolute text-2xl"
                style={{
                  left: '50%',
                  top: '50%',
                  transform: `translate(calc(-50% + ${x}px), calc(-50% + ${y}px))`,
                  color: ['#a78bfa', '#c4b5fd', '#8b5cf6', '#7c3aed'][i % 4],
                  animation: `sparkle ${1 + Math.random()}s ${Math.random() * 2}s ease-in-out infinite`,
                  opacity: 0.6,
                  textShadow: `0 0 20px ${['#a78bfa', '#c4b5fd', '#8b5cf6', '#7c3aed'][i % 4]}`,
                }}
              >
                {symbols[i % symbols.length]}
              </div>
            );
          })}

          {/* Level 3 için kristal oluşumu */}
          {extraEffects && [...Array(p(12))].map((_, i) => {
            const angle = (i / 12) * Math.PI * 2;
            const dist = 40 + Math.random() * 60;
            const x = Math.cos(angle) * dist;
            const y = Math.sin(angle) * dist;
            const size = 3 + Math.random() * 8;
            return (
              <div
                key={`crystal-form-${i}`}
                className="absolute"
                style={{
                  left: '50%',
                  top: '50%',
                  transform: `translate(calc(-50% + ${x}px), calc(-50% + ${y}px))`,
                  animation: `born ${1.5 + Math.random()}s ease-out forwards ${Math.random() * 1.5}s`,
                  opacity: 0,
                }}
              >
                <div
                  style={{
                    width: `${size}px`,
                    height: `${size * 2}px`,
                    background: `linear-gradient(to bottom, rgba(196,181,253,0.8), rgba(139,92,246,0.3))`,
                    borderRadius: '2px',
                    transform: `rotate(${Math.random() * 360}deg)`,
                    boxShadow: `0 0 ${size * 2}px rgba(139,92,246,0.4)`,
                    clipPath: 'polygon(50% 0%, 100% 25%, 100% 75%, 50% 100%, 0% 75%, 0% 25%)',
                  }}
                />
              </div>
            );
          })}

          {/* Yükselen enerji parçacıkları */}
          {[...Array(p(15))].map((_, i) => (
            <div
              key={`particle-${i}`}
              className="absolute rounded-full"
              style={{
                width: `${2 + Math.random() * 4}px`,
                height: `${2 + Math.random() * 4}px`,
                background: energyColors[i % energyColors.length],
                left: `${20 + Math.random() * 60}%`,
                top: `${40 + Math.random() * 30}%`,
                animation: `energyRise ${1 + Math.random() * 1.5}s ${Math.random() * 2}s ease-out infinite`,
                boxShadow: `0 0 ${4 + Math.random() * 6}px ${energyColors[i % energyColors.length]}`,
              }}
            />
          ))}

          {/* Dönüşüm - eski Level'den yeni Level'e */}
          <div className="relative z-10 flex items-center gap-10">
            {/* Eski form - eriyip yok oluyor */}
            <div className="flex flex-col items-center gap-2">
              <div className="relative">
                <div className={`absolute -inset-4 rounded-full bg-gradient-to-b ${meltGrad} blur-xl`} style={{ animation: 'meltGlow 1s ease-in-out infinite' }} />
                <Image
                  src={KAI_LEVEL_AVATARS[prevLevel]}
                alt={t("streak.kai_level", { level: prevLevel })}
                  width={96}
                  height={96}
                  className="h-24 w-24 object-contain"
                  style={{ 
                    filter: oldFilter,
                    animation: 'meltAway 2s ease-in-out forwards',
                    opacity: 0.6,
                  }}
                />
                {/* Eriyen damlalar */}
                <div className={`absolute -bottom-6 left-1/2 h-10 w-1 -translate-x-1/2 rounded-full bg-gradient-to-b ${dripColors.c1}`} style={{ animation: 'drip 0.8s ease-in-out infinite' }} />
                <div className={`absolute -bottom-4 left-1/3 h-6 w-0.5 -translate-x-1/2 rounded-full bg-gradient-to-b ${dripColors.c2}`} style={{ animation: 'drip 1.1s ease-in-out infinite 0.3s' }} />
                <div className={`absolute -bottom-5 right-1/3 h-8 w-0.5 translate-x-1/2 rounded-full bg-gradient-to-b ${dripColors.c3}`} style={{ animation: 'drip 0.9s ease-in-out infinite 0.6s' }} />
              </div>
              <span className="text-xs text-zinc-600">{t("streak.level", { level: prevLevel })}</span>
            </div>

            {/* Dönüşüm enerjisi */}
            <div className="flex flex-col items-center gap-2">
              <div className="text-3xl" style={{ color: colors.secondary, animation: 'sparkle 0.3s ease-in-out infinite' }}>✦</div>
              <div className="relative h-12 w-20">
                <div className={`absolute inset-0 rounded-full bg-gradient-to-r ${transGrad} blur-sm`} style={{ animation: 'pulse 0.4s ease-in-out infinite' }} />
                <div className={`absolute inset-1 rounded-full bg-gradient-to-r ${transGrad2} blur-md`} style={{ animation: 'pulse 0.6s ease-in-out infinite 0.1s' }} />
                <div className={`absolute inset-2 rounded-full bg-gradient-to-r ${transGrad3} blur-lg`} style={{ animation: 'pulse 0.3s ease-in-out infinite 0.2s' }} />
              </div>
              <div className="text-3xl" style={{ color: colors.secondary, animation: 'sparkle 0.3s ease-in-out infinite 0.15s' }}>✦</div>
            </div>

            {/* Yeni form - doğuyor */}
            <div className="flex flex-col items-center gap-2">
              <div className="relative">
                {/* Işık halesi */}
                <div className={`absolute -inset-8 rounded-full bg-gradient-to-br ${bornGlowGrad} blur-3xl`} style={{ animation: 'bornGlow 0.5s ease-in-out infinite' }} />
                <div className={`absolute -inset-4 rounded-full bg-gradient-to-br ${bornGlowGrad2} blur-2xl`} style={{ animation: 'bornGlow 0.7s ease-in-out infinite 0.15s' }} />

                <Image
                  src={KAI_LEVEL_AVATARS[pendingKaiLevel]}
                  alt={t("streak.kai_level", { level: pendingKaiLevel })}
                  width={96}
                  height={96}
                  className="h-24 w-24 object-contain"
                  style={{
                    filter: newFilter,
                    animation: 'born 2s ease-out forwards, glowPulse 0.5s ease-in-out infinite',
                  }}
                />
                {/* Işık ışınları */}
                <div className={`absolute left-1/2 top-1/2 h-32 w-0.5 -translate-x-1/2 -translate-y-1/2 bg-gradient-to-b ${beamGrad}`} style={{ animation: 'lightBeam 0.8s ease-in-out infinite' }} />
                <div className={`absolute left-1/2 top-1/2 h-0.5 w-32 -translate-x-1/2 -translate-y-1/2 bg-gradient-to-r ${beamGrad}`} style={{ animation: 'lightBeam 0.8s ease-in-out infinite 0.2s' }} />
                <div className={`absolute left-1/2 top-1/2 h-28 w-0.5 -translate-x-1/2 -translate-y-1/2 rotate-45 bg-gradient-to-b ${beamGrad2}`} style={{ animation: 'lightBeam 0.8s ease-in-out infinite 0.4s' }} />
                <div className={`absolute left-1/2 top-1/2 h-28 w-0.5 -translate-x-1/2 -translate-y-1/2 -rotate-45 bg-gradient-to-b ${beamGrad2}`} style={{ animation: 'lightBeam 0.8s ease-in-out infinite 0.6s' }} />
              </div>
              <span className="text-xs font-bold" style={{ color: colors.secondary, animation: 'fadeIn 1s ease-out forwards' }}>{t("streak.level", { level: pendingKaiLevel })}</span>
            </div>
          </div>

          <p className={`relative z-10 text-lg font-black tracking-[0.3em] ${colors.text}`} style={{ 
            animation: 'glowPulse 0.4s ease-in-out infinite',
            textShadow: textShadowStyle2
          }}>
            {t("streak.transforming")}
          </p>
        </div>
      )}

      {/* ===== TAMAMLANDI FAZI ===== */}
      {evolutionPhase === "done" && (
        <div className="relative flex flex-col items-center gap-4">
          {/* Patlama halkaları */}
          {[...Array(p(12))].map((_, i) => (
            <div
              key={`explosion-${i}`}
              className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full"
              style={{
                width: `${40 + i * 40}px`,
                height: `${40 + i * 40}px`,
                border: `${1 + (i % 2)}px solid ${i % 2 === 0 ? ringColor1 : ringColor2}`,
                animation: `explosionRing ${0.8 + i * 0.1}s ease-out forwards`,
                animationDelay: `${i * 0.08}s`,
                opacity: 0,
                boxShadow: `0 0 ${10 + i * 5}px ${i % 2 === 0 ? ringColor1.replace('0.4', '0.15') : ringColor2.replace('0.3', '0.08')}`,
              }}
            />
          ))}

          {/* Işık patlaması */}
          <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2">
            <div className={`h-[500px] w-[500px] rounded-full bg-gradient-to-br ${explosionGrad} blur-3xl`} style={{ animation: 'explosion 1.2s ease-out forwards' }} />
            <div className={`absolute inset-12 rounded-full bg-gradient-to-br ${explosionGrad2} blur-2xl`} style={{ animation: 'explosion 1.2s ease-out forwards 0.2s' }} />
            <div className={`absolute inset-24 rounded-full bg-gradient-to-br ${explosionGrad3} blur-xl`} style={{ animation: 'explosion 1.2s ease-out forwards 0.4s' }} />
          </div>

          {/* Yükselen ışık sütunları */}
          {[...Array(p(8))].map((_, i) => {
            const angle = (i / 8) * Math.PI * 2;
            const x = Math.cos(angle) * 60;
            return (
              <div
                key={`beam-${i}`}
                className="absolute bottom-0 h-64 w-1 rounded-full"
                style={{
                  background: `linear-gradient(to top, ${beamColor}, transparent)`,
                  left: '50%',
                  transform: `translateX(calc(-50% + ${x}px))`,
                  animation: `lightBeamRise 1s ease-out forwards ${i * 0.1}s`,
                  opacity: 0,
                }}
              />
            );
          })}


          {/* Yeni Kai Level - görkemli çıkış */}
          <div className="relative z-10 flex flex-col items-center gap-3" style={{ animation: 'riseUp 0.8s ease-out forwards' }}>
            <div className="relative">
              <Image
                src={KAI_LEVEL_AVATARS[pendingKaiLevel]}
                alt={t("streak.kai_level", { level: pendingKaiLevel })}
                width={180}
                height={180}
                className="h-44 w-44 object-contain"
                style={{
                  filter: isLevel4 ? 'drop-shadow(0 0 50px rgba(168,85,247,0.8)) drop-shadow(0 0 100px rgba(147,51,234,0.4))' : finalFilter,
                  animation: isLevel4 ? 'level4Glow 2s ease-in-out infinite' : 'float 3s ease-in-out infinite',
                }}
              />
              {/* Işık halesi */}
              <div className={`absolute -inset-8 rounded-full bg-gradient-to-br ${haloGrad} blur-3xl animate-pulse`} />

              {/* Level 4 için ekstra neon mor hale */}
              {isLevel4 && (
                <>
                  <div className="absolute -inset-16 rounded-full" style={{
                    background: 'radial-gradient(circle, rgba(168,85,247,0.25), transparent 70%)',
                    animation: 'pulse 2s ease-in-out infinite',
                  }} />
                  <div className="absolute -inset-24 rounded-full" style={{
                    background: 'radial-gradient(circle, rgba(196,113,245,0.15), transparent 70%)',
                    animation: 'pulse 2s ease-in-out infinite 0.5s',
                  }} />
                </>
              )}
            </div>
            <p className="text-3xl font-bold" style={{ color: colors.secondary, textShadow: textShadowStyle3 }}>
              {t("streak.kai_level_up", { level: pendingKaiLevel })}
            </p>
            <p className="text-sm font-medium tracking-wider" style={{ color: colors.secondary.replace(')', '/80)') }}>
              {(() => {
                const info = KAI_LEVEL_THRESHOLDS.find((row) => row.level === pendingKaiLevel);
                return info ? t(info.labelKey) : "";
              })()}
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
