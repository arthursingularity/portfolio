"use client";

import { useEffect, useState } from "react";

export default function Pama({ size = 80, className = "", isTyping: controlledIsTyping, onClick }) {
    const [internalIsTyping, setInternalIsTyping] = useState(false);
    const isControlled = controlledIsTyping !== undefined;
    const isTyping = isControlled ? controlledIsTyping : internalIsTyping;
    const [wavesActive, setWavesActive] = useState(false);
    const [isBlinking, setIsBlinking] = useState(false);
    const [eyeOffset, setEyeOffset] = useState({ x: 0, y: 0 });

    // Mantém a animação das ondas ativa durante o recolhimento para evitar corte seco
    useEffect(() => {
        if (isTyping) {
            setWavesActive(true);
            return;
        }

        const stopTimeout = setTimeout(() => {
            setWavesActive(false);
        }, 550);

        return () => clearTimeout(stopTimeout);
    }, [isTyping]);

    // Piscada orgânica (pausa automaticamente no modo typing)
    useEffect(() => {
        if (isTyping) {
            setIsBlinking(false);
            return;
        }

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
        if (isTyping) {
            setEyeOffset({ x: 0, y: 0 });
            return;
        }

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

    const handleClick = (e) => {
        if (!isControlled) {
            setInternalIsTyping((prev) => !prev);
        }
        onClick?.(e);
    };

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

        @keyframes pama-blob-1 {
          0% {
            border-radius: 58% 42% 48% 52% / 44% 58% 42% 56%;
            transform: rotate(0deg) scale(1.08);
          }
          50% {
            border-radius: 44% 56% 58% 42% / 56% 42% 58% 44%;
            transform: rotate(180deg) scale(1.13);
          }
          100% {
            border-radius: 58% 42% 48% 52% / 44% 58% 42% 56%;
            transform: rotate(360deg) scale(1.08);
          }
        }

        @keyframes pama-blob-2 {
          0% {
            border-radius: 45% 55% 60% 40% / 56% 44% 56% 44%;
            transform: rotate(360deg) scale(1.11);
          }
          50% {
            border-radius: 60% 40% 45% 55% / 42% 58% 44% 56%;
            transform: rotate(180deg) scale(1.06);
          }
          100% {
            border-radius: 45% 55% 60% 40% / 56% 44% 56% 44%;
            transform: rotate(0deg) scale(1.11);
          }
        }

        @keyframes pama-blob-3 {
          0% {
            border-radius: 52% 48% 42% 58% / 60% 48% 52% 40%;
            transform: rotate(45deg) scale(1.07);
          }
          50% {
            border-radius: 40% 60% 54% 46% / 46% 56% 44% 54%;
            transform: rotate(225deg) scale(1.14);
          }
          100% {
            border-radius: 52% 48% 42% 58% / 60% 48% 52% 40%;
            transform: rotate(405deg) scale(1.07);
          }
        }
      `}</style>

            <button
                type="button"
                onClick={handleClick}
                aria-label={isTyping ? "Pama pensando" : "Avatar Pama"}
                aria-pressed={isTyping}
                style={{ width: size, height: size }}
                className={`buttonHover relative block aspect-square cursor-pointer select-none focus:outline-none ${className}`}
            >
                {/* Corpo laranja + camadas onduladas */}
                <div className="pointer-events-none absolute inset-0 drop-shadow-lg">
                    {/* Onda 1 */}
                    <div
                        className={`absolute inset-0 transition-transform duration-500 ease-in-out ${isTyping ? "scale-100 rotate-0" : "scale-[0.68] -rotate-45"
                            }`}
                    >
                        <div
                            style={
                                wavesActive
                                    ? { animation: "pama-blob-1 7s linear infinite" }
                                    : undefined
                            }
                            className="h-full w-full rounded-[46%] bg-[#FF6600]"
                        />
                    </div>

                    {/* Onda 2 */}
                    <div
                        className={`absolute inset-0 transition-transform duration-500 ease-in-out ${isTyping ? "scale-100 rotate-0" : "scale-[0.68] rotate-45"
                            }`}
                    >
                        <div
                            style={
                                wavesActive
                                    ? { animation: "pama-blob-2 9.5s linear infinite" }
                                    : undefined
                            }
                            className="h-full w-full rounded-[46%] bg-[#FF6600]"
                        />
                    </div>

                    {/* Onda 3 */}
                    <div
                        className={`absolute inset-0 transition-transform duration-500 ease-in-out ${isTyping ? "scale-100 rotate-0" : "scale-[0.68] -rotate-30"
                            }`}
                    >
                        <div
                            style={
                                wavesActive
                                    ? { animation: "pama-blob-3 11.5s linear infinite" }
                                    : undefined
                            }
                            className="h-full w-full rounded-[46%] bg-[#FF6600]"
                        />
                    </div>

                    {/* Corpo base (fica por cima das ondas para escondê-las ao recolher) */}
                    <div
                        className={`absolute inset-0 bg-[#FF6600] transition-all duration-500 ease-in-out ${isTyping ? "rounded-[32%]" : "rounded-[25%]"
                            }`}
                    />
                </div>

                {/* Container dos olhos / pontos */}
                <div
                    style={{
                        transform: `translate(${eyeOffset.x}%, ${eyeOffset.y}%)`,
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
                            className={`h-full w-full origin-center rounded-full bg-black transition-transform duration-100 ease-in-out ${!isTyping && isBlinking ? "scale-y-[0.12]" : "scale-y-100"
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
                            className={`h-full w-full origin-center rounded-full bg-black transition-transform duration-100 ease-in-out ${!isTyping && isBlinking ? "scale-y-[0.12]" : "scale-y-100"
                                }`}
                        />
                    </div>
                </div>
            </button>
        </div>
    );
}