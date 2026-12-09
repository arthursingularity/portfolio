"use client";

import { useEffect, useState } from "react";

export default function Pama({ size = 80, className = "", isTyping = false }) {
    const [wavesCooldown, setWavesCooldown] = useState(false);
    const [prevIsTyping, setPrevIsTyping] = useState(isTyping);
    const [isBlinking, setIsBlinking] = useState(false);
    const [eyeOffset, setEyeOffset] = useState({ x: 0, y: 0 });

    if (prevIsTyping !== isTyping) {
        setPrevIsTyping(isTyping);
        if (!isTyping && prevIsTyping) {
            setWavesCooldown(true);
        }
    }

    const wavesActive = isTyping || wavesCooldown;
    const effectiveBlinking = !isTyping && isBlinking;
    const effectiveEyeOffset = isTyping ? { x: 0, y: 0 } : eyeOffset;

    // Mantém a animação das ondas ativa durante o recolhimento para evitar corte seco
    useEffect(() => {
        if (isTyping || !wavesCooldown) return;

        const stopTimeout = setTimeout(() => {
            setWavesCooldown(false);
        }, 550);

        return () => clearTimeout(stopTimeout);
    }, [isTyping, wavesCooldown]);

    // Piscada orgânica (pausa automaticamente no modo typing)
    useEffect(() => {
        if (isTyping) return;

        let blinkTimeout;
        let closeTimeout;
        let secondBlinkTimeout;

        const scheduleBlink = () => {
            const nextBlinkIn = 2400 + Math.random() * 3400;

            blinkTimeout = setTimeout(() => {
                setIsBlinking(true);

                closeTimeout = setTimeout(() => {
                    setIsBlinking(false);

                    if (Math.random() < 0.2) {
                        secondBlinkTimeout = setTimeout(() => {
                            setIsBlinking(true);
                            closeTimeout = setTimeout(() => {
                                setIsBlinking(false);
                                scheduleBlink();
                            }, 110);
                        }, 140);
                    } else {
                        scheduleBlink();
                    }
                }, 120);
            }, nextBlinkIn);
        };

        scheduleBlink();

        return () => {
            clearTimeout(blinkTimeout);
            clearTimeout(closeTimeout);
            clearTimeout(secondBlinkTimeout);
        };
    }, [isTyping]);

    // Movimentação sutil do olhar (centraliza e pausa no modo typing)
    useEffect(() => {
        if (isTyping) return;

        let lookTimeout;

        const positions = [
            { x: 0, y: 0 },
            { x: 0, y: 0 },
            { x: 5, y: -2 },
            { x: -5, y: -2 },
            { x: 4, y: 3 },
            { x: -4, y: 2 },
            { x: 0, y: -3 },
        ];

        const scheduleLook = () => {
            const nextMoveIn = 1800 + Math.random() * 2600;

            lookTimeout = setTimeout(() => {
                const nextPos =
                    positions[Math.floor(Math.random() * positions.length)];
                setEyeOffset(nextPos);
                scheduleLook();
            }, nextMoveIn);
        };

        scheduleLook();

        return () => clearTimeout(lookTimeout);
    }, [isTyping]);

    return (
        <div>
            <style>{`
        @keyframes pama-typing {
          0%, 100% {
            transform: translateY(0%);
            opacity: 0.35;
          }
          40% {
            transform: translateY(-55%);
            opacity: 1;
          }
          80% {
            transform: translateY(0%);
            opacity: 0.35;
          }
        }
      `}</style>

            <div
                role="img"
                aria-label={isTyping ? "Pama pensando" : "Avatar Pama"}
                style={{ width: size, height: size }}
                className={`relative block aspect-square select-none ${className}`}
            >
                {/* Corpo laranja + camadas onduladas */}
                <div className="pointer-events-none absolute inset-0 drop-shadow-lg">
                    {/* Onda 1 */}
                    <div
                        className={`absolute inset-0 transition-transform duration-500 ease-in-out ${isTyping ? "scale-100 rotate-0" : "scale-[0.68] -rotate-45"
                            }`}
                    >
                        <div className="h-full w-full rounded-[46%] bg-[#FF6600]" />
                    </div>

                    {/* Onda 2 */}
                    <div
                        className={`absolute inset-0 transition-transform duration-500 ease-in-out ${isTyping ? "scale-100 rotate-0" : "scale-[0.68] rotate-45"
                            }`}
                    >
                        <div className="h-full w-full rounded-[46%] bg-[#FF6600]" />
                    </div>

                    {/* Onda 3 */}
                    <div
                        className={`absolute inset-0 transition-transform duration-500 ease-in-out ${isTyping ? "scale-100 rotate-0" : "scale-[0.68] -rotate-30"
                            }`}
                    >
                        <div className="h-full w-full rounded-[46%] bg-[#FF6600]" />
                    </div>

                    {/* Corpo base (fica por cima das ondas para escondê-las ao recolher) */}
                    <div
                        className={`absolute inset-0 bg-[#FF6600] transition-all duration-500 ease-in-out rounded-[25%]`}
                    />
                </div>

                {/* Container dos olhos / pontos */}
                <div
                    style={{
                        transform: `translate(${effectiveEyeOffset.x}%, ${effectiveEyeOffset.y}%)`,
                    }}
                    className="absolute inset-0 z-10 transition-transform duration-500 ease-in-out"
                >
                    {/* Olho esquerdo -> Dot 1 */}
                    <div
                        className={`absolute transition-all duration-300 ease-in-out ${isTyping
                                ? "left-[20%] top-[43%] h-[15%] w-[15%]"
                                : "left-[22.5%] top-[22%] h-[36%] w-[11.5%]"
                            }`}
                    >
                        <div
                            style={
                                isTyping
                                    ? {
                                        animation: "pama-typing 1.1s ease-in-out infinite",
                                        animationDelay: "180ms",
                                    }
                                    : undefined
                            }
                            className={`h-full w-full origin-center rounded-full bg-black transition-transform duration-100 ease-in-out ${effectiveBlinking ? "scale-y-[0.12]" : "scale-y-100"
                                }`}
                        />
                    </div>

                    {/* Dot 2 (central — surge apenas no modo typing) */}
                    <div
                        className={`absolute left-[43%] top-[43%] h-[15%] w-[15%] transition-all duration-300 ease-in-out ${isTyping ? "scale-100 opacity-100" : "scale-0 opacity-0"
                            }`}
                    >
                        <div
                            style={
                                isTyping
                                    ? {
                                        animation: "pama-typing 1.1s ease-in-out infinite",
                                        animationDelay: "330ms",
                                    }
                                    : undefined
                            }
                            className="h-full w-full rounded-full bg-black"
                        />
                    </div>

                    {/* Olho direito -> Dot 3 */}
                    <div
                        className={`absolute transition-all duration-300 ease-in-out ${isTyping
                                ? "left-[66%] top-[43%] h-[15%] w-[15%]"
                                : "left-[66%] top-[22%] h-[36%] w-[11.5%]"
                            }`}
                    >
                        <div
                            style={
                                isTyping
                                    ? {
                                        animation: "pama-typing 1.1s ease-in-out infinite",
                                        animationDelay: "480ms",
                                    }
                                    : undefined
                            }
                            className={`h-full w-full origin-center rounded-full bg-black transition-transform duration-100 ease-in-out ${effectiveBlinking ? "scale-y-[0.12]" : "scale-y-100"
                                }`}
                        />
                    </div>
                </div>
            </div>
        </div>
    );
}