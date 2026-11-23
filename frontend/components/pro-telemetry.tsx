"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import Link from "next/link";

type ProTelemetryProps = {
  /** Render as an inline cockpit panel (no full-screen chrome / ESP32 connect UI). */
  embedded?: boolean;
  /** Connection state supplied by the parent app (embedded mode only). */
  connected?: boolean;
  /** Live RPM supplied by the parent app (embedded mode only). */
  liveRpm?: number;
  /** Route commands through the parent app's connection instead of a direct ESP32 socket. */
  onCommand?: (cmd: string) => void;
};

export default function ProTelemetry({
  embedded = false,
  connected = false,
  liveRpm,
  onCommand,
}: ProTelemetryProps = {}) {
  const [ipAddress, setIpAddress] = useState<string>("192.168.1.132");
  const [isConnected, setIsConnected] = useState<boolean>(false);
  const [statusText, setStatusText] = useState<string>("DISCONNECTED");
  const [masterGain, setMasterGain] = useState<number>(200);
  const [inputType, setInputType] = useState<string>("KB");
  const [hardwareId, setHardwareId] = useState<string>("WAITING FOR INPUT...");
  const [steeringAngle, setSteeringAngle] = useState<number>(0);
  const [gasVal, setGasVal] = useState<number>(0);
  const [brakeVal, setBrakeVal] = useState<number>(0);
  const [clutchVal, setClutchVal] = useState<number>(0);
  const [rpm, setRpm] = useState<string>("0000");
  const [activeKeys, setActiveKeys] = useState<{ [key: string]: boolean }>({
    w: false,
    a: false,
    s: false,
    d: false,
  });

  const socketRef = useRef<WebSocket | null>(null);
  const heartbeatRef = useRef<NodeJS.Timeout | null>(null);
  const activeKeysSetRef = useRef<Set<string>>(new Set());
  const gamepadIndexRef = useRef<number | null>(null);
  const lastCmdRef = useRef<string>("x");
  const lastSteerStateRef = useRef<string>("x");
  const lastSteerIndexRef = useRef<number>(50); // Center of 100 ticks
  const animFrameIdRef = useRef<number | null>(null);
  const onCommandRef = useRef<((cmd: string) => void) | undefined>(onCommand);

  useEffect(() => {
    onCommandRef.current = onCommand;
  }, [onCommand]);

  // Send raw command to WebSocket (or to the parent app when embedded)
  const sendCommand = useCallback((cmd: string) => {
    if (onCommandRef.current) {
      onCommandRef.current(cmd);
      lastCmdRef.current = cmd;
      return;
    }
    if (socketRef.current && socketRef.current.readyState === WebSocket.OPEN) {
      socketRef.current.send(cmd);
      lastCmdRef.current = cmd;
    }
  }, []);

  const sendSpeed = useCallback((val: number | string) => {
    if (onCommandRef.current) {
      onCommandRef.current("v" + val);
      return;
    }
    if (socketRef.current && socketRef.current.readyState === WebSocket.OPEN) {
      socketRef.current.send("v" + val);
    }
  }, []);

  // Connect to ESP32 WebSocket
  const connect = useCallback(() => {
    const ip = ipAddress.trim();
    if (!ip) return;

    setStatusText("ATTEMPTING SYNC...");
    try {
      const ws = new WebSocket(`ws://${ip}:81`);
      socketRef.current = ws;

      ws.onopen = () => {
        setIsConnected(true);
        setStatusText("CONNECTED • LIVE");
        sendSpeed(masterGain);

        if (heartbeatRef.current) clearInterval(heartbeatRef.current);
        heartbeatRef.current = setInterval(() => {
          sendCommand("h"); // Keep connection alive every 1s
        }, 1000);
      };

      ws.onmessage = (event) => {
        const msg = event.data;
        if (typeof msg === "string" && msg.startsWith("r")) {
          const val = msg.substring(1).trim();
          setRpm(val.padStart(4, "0"));
        }
      };

      ws.onclose = () => {
        setIsConnected(false);
        setStatusText("DISCONNECTED");
        socketRef.current = null;
        if (heartbeatRef.current) {
          clearInterval(heartbeatRef.current);
          heartbeatRef.current = null;
        }
      };

      ws.onerror = () => {
        setIsConnected(false);
        setStatusText("CONNECTION ERROR");
      };
    } catch {
      setIsConnected(false);
      setStatusText("DISCONNECTED");
    }
  }, [ipAddress, masterGain, sendCommand, sendSpeed]);

  const disconnect = useCallback(() => {
    if (socketRef.current) {
      socketRef.current.close();
      socketRef.current = null;
    }
    if (heartbeatRef.current) {
      clearInterval(heartbeatRef.current);
      heartbeatRef.current = null;
    }
    setIsConnected(false);
    setStatusText("DISCONNECTED");
  }, []);

  const toggleConnect = () => {
    if (isConnected || socketRef.current) {
      disconnect();
    } else {
      connect();
    }
  };

  // Find Logitech G29 Gamepad
  const findGamepad = useCallback(() => {
    if (typeof navigator === "undefined" || !navigator.getGamepads) return;
    const gamepads = navigator.getGamepads();
    gamepadIndexRef.current = null;

    for (let i = 0; i < gamepads.length; i++) {
      const gp = gamepads[i];
      if (
        gp &&
        (gp.id.toLowerCase().includes("logitech") ||
          gp.id.toLowerCase().includes("g29"))
      ) {
        gamepadIndexRef.current = i;
        setHardwareId(gp.id.toUpperCase());
        setInputType("G29");
        setStatusText("G29 DETECTED");
        break;
      }
    }

    if (gamepadIndexRef.current === null) {
      setHardwareId("NOT FOUND (PRESS A BUTTON ON G29)");
      setInputType("KB");
    }
  }, []);

  // Keyboard handlers (the dashboard already owns keyboard control when embedded)
  useEffect(() => {
    if (embedded) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (["w", "a", "s", "d"].includes(k) && !activeKeysSetRef.current.has(k)) {
        activeKeysSetRef.current.add(k);
        setActiveKeys((prev) => ({ ...prev, [k]: true }));
        sendCommand(k);
        setInputType("KB");
      }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (activeKeysSetRef.current.has(k)) {
        activeKeysSetRef.current.delete(k);
        setActiveKeys((prev) => ({ ...prev, [k]: false }));
        if (activeKeysSetRef.current.size === 0) {
          sendCommand("x");
        } else {
          const remaining = Array.from(activeKeysSetRef.current);
          sendCommand(remaining[remaining.length - 1]);
        }
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("keyup", handleKeyUp);

    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("keyup", handleKeyUp);
    };
  }, [sendCommand, embedded]);

  // Gamepad event listeners
  useEffect(() => {
    const onConnect = (e: GamepadEvent) => {
      console.log("Gamepad connected:", e.gamepad.id);
      findGamepad();
    };

    const onDisconnect = (e: GamepadEvent) => {
      if (gamepadIndexRef.current === e.gamepad.index) {
        gamepadIndexRef.current = null;
        setHardwareId("DISCONNECTED");
        setInputType("KB");
      }
    };

    window.addEventListener("gamepadconnected", onConnect);
    window.addEventListener("gamepaddisconnected", onDisconnect);

    // Initial check
    findGamepad();

    return () => {
      window.removeEventListener("gamepadconnected", onConnect);
      window.removeEventListener("gamepaddisconnected", onDisconnect);
    };
  }, [findGamepad]);

  // Gamepad continuous telemetry loop
  useEffect(() => {
    const updateTelemetry = () => {
      if (
        gamepadIndexRef.current !== null &&
        typeof navigator !== "undefined" &&
        navigator.getGamepads
      ) {
        const gp = navigator.getGamepads()[gamepadIndexRef.current];
        if (gp) {
          const isG29 = gp.id.toLowerCase().includes("g29");
          const steerAxis = gp.axes[0] || 0;
          let gasAxis: number;
          let brakeAxis: number;
          let clutchAxis: number;

          if (isG29) {
            gasAxis = gp.axes[2] !== undefined ? gp.axes[2] : 1;
            brakeAxis = gp.axes[3] !== undefined ? gp.axes[3] : 1;
            clutchAxis = gp.axes[1] !== undefined ? gp.axes[1] : 1;
          } else {
            gasAxis = gp.axes[1] ?? gp.axes[5] ?? 1;
            brakeAxis = gp.axes[2] ?? 1;
            clutchAxis = gp.axes[4] ?? 1;
          }

          const pedalsCalibrated = gasAxis !== 0 && brakeAxis !== 0;

          const normalizePedal = (val: number | undefined) => {
            if (val === undefined || (!pedalsCalibrated && val === 0)) return 0;
            const normalized = (val - 1) / -2;
            return Math.max(0, Math.min(1, normalized));
          };

          const gasReal = normalizePedal(gasAxis);
          const brakeReal = normalizePedal(brakeAxis);
          const clutchReal = normalizePedal(clutchAxis);

          const angle = steerAxis * 90;
          setSteeringAngle(Math.round(angle));
          setGasVal(Math.round(gasReal * 100));
          setBrakeVal(Math.round(brakeReal * 100));
          setClutchVal(Math.round(clutchReal * 100));

          // Incremental Steering Pulses (Tick-Based)
          const currentSteerIndex = Math.round((steerAxis + 1) * 50);
          if (currentSteerIndex !== lastSteerIndexRef.current) {
            const diff = currentSteerIndex - lastSteerIndexRef.current;
            const pulses = Math.min(Math.abs(diff), 2);
            const steeringPulseChar = diff > 0 ? "L" : "R";

            for (let i = 0; i < pulses; i++) {
              sendCommand(steeringPulseChar);
            }
            lastSteerIndexRef.current = currentSteerIndex;
          }

          // Sharp Turn Logic (Hold a/d past 45 degrees)
          let currentSteerState = "x";
          if (steerAxis < -0.5) currentSteerState = "a";
          else if (steerAxis > 0.5) currentSteerState = "d";

          if (currentSteerState !== lastSteerStateRef.current) {
            if (currentSteerState === "x") {
              sendCommand("c"); // Natural center
            } else {
              sendCommand(currentSteerState);
            }
            lastSteerStateRef.current = currentSteerState;
          }

          // Command Logic (Forward/Backward/Turn)
          let cmd = "x";
          let sendVal = 0;

          if (gasReal > 0.05) {
            cmd = "F";
            sendVal = Math.round(gasReal * 255);
          } else if (brakeReal > 0.05) {
            cmd = "B";
            sendVal = Math.round(brakeReal * 255);
          }

          // Keyboard indicator sync
          let kbSyncCmd = "x";
          if (cmd === "F" && sendVal > 20) kbSyncCmd = "w";
          else if (cmd === "B" && sendVal > 20) kbSyncCmd = "s";

          // Combined command logic
          const steerSuffix =
            currentSteerState === "x" ? "" : currentSteerState;
          let currentFullCmd =
            (cmd === "x" ? "x" : cmd + sendVal) + steerSuffix;

          if (
            cmd === "x" &&
            currentSteerState === "x" &&
            lastSteerStateRef.current !== "x"
          ) {
            currentFullCmd = "c";
          }

          if (
            currentFullCmd !== lastCmdRef.current &&
            activeKeysSetRef.current.size === 0
          ) {
            sendCommand(currentFullCmd);
            lastSteerStateRef.current = currentSteerState;
          }

          // Update active keys visualization when keyboard is idle
          if (activeKeysSetRef.current.size === 0) {
            setActiveKeys({
              w: kbSyncCmd === "w",
              s: kbSyncCmd === "s",
              a: currentSteerState === "a",
              d: currentSteerState === "d",
            });
          }
        }
      }

      animFrameIdRef.current = requestAnimationFrame(updateTelemetry);
    };

    animFrameIdRef.current = requestAnimationFrame(updateTelemetry);

    return () => {
      if (animFrameIdRef.current) {
        cancelAnimationFrame(animFrameIdRef.current);
      }
    };
  }, [sendCommand]);

  // Clean up on unmount
  useEffect(() => {
    return () => {
      disconnect();
    };
  }, [disconnect]);

  const handleGainChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = Number(e.target.value);
    setMasterGain(val);
    sendSpeed(val);
  };

  const handleResync = () => {
    findGamepad();
    if (gamepadIndexRef.current !== null) {
      setStatusText("WHEEL SYNCED");
      setTimeout(() => {
        if (
          socketRef.current &&
          socketRef.current.readyState === WebSocket.OPEN
        ) {
          setStatusText("CONNECTED • LIVE");
        }
      }, 2000);
    }
  };

  const isLive = embedded ? connected : isConnected;
  const displayRpm =
    embedded && liveRpm !== undefined ? String(liveRpm).padStart(4, "0") : rpm;
  const displayStatus = embedded
    ? connected
      ? "CONNECTED • LIVE"
      : "DISCONNECTED"
    : statusText;

  return (
    <div
      className={
        embedded
          ? "relative w-full font-['Orbitron',sans-serif] text-[#f0f0e0] select-none"
          : "relative flex min-h-screen w-full items-center justify-center bg-[#050502] font-['Orbitron',sans-serif] text-[#f0f0e0] overflow-hidden select-none py-16 px-4"
      }
    >
      {/* Background radial glowing gradients */}
      {!embedded && (
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_20%_20%,rgba(255,215,0,0.05)_0%,transparent_40%),radial-gradient(circle_at_80%_80%,rgba(255,215,0,0.05)_0%,transparent_40%)]" />
      )}

      {/* Main Dashboard Container */}
      <div className="relative z-10 mx-auto grid w-full max-w-[1200px] grid-cols-1 md:grid-cols-3 gap-5 rounded-[2rem] border border-[rgba(255,215,0,0.15)] bg-[rgba(15,15,5,0.9)] p-6 shadow-[0_0_100px_rgba(0,0,0,1),0_0_30px_rgba(255,215,0,0.05)] backdrop-blur-[20px]">
        {/* --- Header Section --- */}
        <header className="col-span-full flex flex-col sm:flex-row items-center justify-between border-b border-[rgba(255,215,0,0.1)] pb-4 gap-4">
          <div className="flex items-center gap-3">
            {embedded ? (
              <>
                <span className="text-sm font-black tracking-[4px] text-[#ffd700]">
                  PRO TELEMETRY
                </span>
                <span className="rounded bg-[rgba(255,215,0,0.1)] px-2 py-0.5 text-[10px] tracking-wider text-[#ffd700] border border-[rgba(255,215,0,0.2)]">
                  G29 COCKPIT
                </span>
              </>
            ) : (
              <>
                <h1 className="m-0 bg-gradient-to-b from-white to-[#ffd700] bg-clip-text text-2xl sm:text-3xl font-black tracking-[8px] text-transparent">
                  R.O.V.E.R
                </h1>
                <span className="rounded bg-[rgba(255,215,0,0.1)] px-2 py-0.5 text-[10px] tracking-wider text-[#ffd700] border border-[rgba(255,215,0,0.2)]">
                  PRO TELEMETRY
                </span>
              </>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {!embedded && (
              <>
                <input
                  type="text"
                  value={ipAddress}
                  onChange={(e) => setIpAddress(e.target.value)}
                  placeholder="ENTER ESP32 IP..."
                  className="w-36 sm:w-44 rounded bg-[rgba(0,0,0,0.5)] border border-[rgba(255,215,0,0.2)] px-3 py-1.5 text-xs text-[#ffd700] font-['Orbitron'] tracking-wider outline-none focus:border-[#ffd700]"
                />
                <button
                  onClick={toggleConnect}
                  className={`rounded px-4 py-1.5 text-xs font-bold tracking-wider transition-all duration-300 cursor-pointer ${
                    isLive
                      ? "bg-[#ff1744] text-white hover:bg-red-700"
                      : "bg-[#ffd700] text-black hover:bg-white hover:-translate-y-0.5"
                  }`}
                >
                  {isLive ? "TERMINATE" : "INITIALIZE"}
                </button>
              </>
            )}

            <button
              onClick={handleResync}
              className="rounded border border-[#ffd700] bg-[rgba(255,215,0,0.1)] px-3 py-1.5 text-[10px] font-bold tracking-wider text-[#ffd700] transition-all hover:bg-[rgba(255,215,0,0.2)] cursor-pointer"
            >
              RESYNC WHEEL
            </button>

            {!embedded && (
              <Link
                href="/dashboard"
                className="rounded border border-slate-700 bg-slate-900/60 px-3 py-1.5 text-[10px] font-bold text-slate-300 hover:text-white hover:border-slate-500 transition-all"
              >
                ← BACK TO DASHBOARD
              </Link>
            )}
          </div>
        </header>

        {/* --- Left Side: System State --- */}
        <aside className="flex flex-col gap-5 rounded-[1.5rem] border border-[rgba(255,215,0,0.05)] bg-[rgba(255,215,0,0.02)] p-5">
          {/* System Status */}
          <div>
            <div className="border-l-[3px] border-[#ffd700] pl-2.5 text-[0.7rem] uppercase tracking-[2px] text-[#8b7500]">
              System Status
            </div>
            <div className="mt-3.5 flex items-center gap-2 text-sm font-semibold">
              <span
                className={`inline-block h-2 w-2 rounded-full ${
                  isLive
                    ? "bg-[#ffd700] shadow-[0_0_10px_#ffd700] animate-pulse"
                    : "bg-[#aaa]"
                }`}
              />
              <span
                className={
                  isLive
                    ? "text-[#ffd700]"
                    : displayStatus.includes("ERROR")
                      ? "text-[#ff1744]"
                      : "text-slate-400"
                }
              >
                {displayStatus}
              </span>
            </div>
          </div>

          {/* Power Configuration */}
          <div>
            <div className="border-l-[3px] border-[#ffd700] pl-2.5 text-[0.7rem] uppercase tracking-[2px] text-[#8b7500]">
              Power Configuration
            </div>
            <div className="mt-3.5">
              <div className="mb-1.5 flex justify-between text-[0.7rem] uppercase text-[#888]">
                <span>Master Gain</span>
                <span className="font-bold text-[#ffd700]">{masterGain}</span>
              </div>
              <input
                type="range"
                min="0"
                max="255"
                value={masterGain}
                onChange={handleGainChange}
                className="w-full accent-[#ffd700] cursor-pointer"
              />
            </div>
          </div>

          {/* Control Mode */}
          <div>
            <div className="border-l-[3px] border-[#ffd700] pl-2.5 text-[0.7rem] uppercase tracking-[2px] text-[#8b7500]">
              Control Mode
            </div>
            <div className="mt-2.5 grid grid-cols-2 gap-3">
              <div className="rounded-[10px] bg-[rgba(255,255,255,0.02)] p-2.5">
                <div className="text-[0.6rem] uppercase text-[#666]">Input</div>
                <div className="text-sm font-bold text-[#ffd700]">
                  {inputType}
                </div>
              </div>
              <div className="rounded-[10px] bg-[rgba(255,255,255,0.02)] p-2.5">
                <div className="text-[0.6rem] uppercase text-[#666]">
                  Failsafe
                </div>
                <div className="text-sm font-bold text-[#00ff00]">ACTV</div>
              </div>
            </div>
          </div>

          {/* Direct Link to Standalone Raw HTML (hidden when embedded) */}
          {!embedded && (
            <div className="mt-auto pt-2 text-[10px] text-slate-500 font-mono">
              <span>DIRECT STANDALONE: </span>
              <a
                href="/telemetry.html"
                target="_blank"
                rel="noreferrer"
                className="text-[#ffd700] hover:underline"
              >
                /telemetry.html ↗
              </a>
            </div>
          )}
        </aside>

        {/* --- Center Section (The Wheel) --- */}
        <main className="flex flex-col items-center justify-center relative py-6">
          <div
            className="relative h-64 w-64 sm:h-80 sm:w-80 transition-transform duration-100 ease-out"
            style={{ transform: `rotate(${steeringAngle}deg)` }}
          >
            <svg
              className="h-full w-full filter drop-shadow-[0_0_20px_rgba(255,215,0,0.4)]"
              viewBox="0 0 100 100"
            >
              {/* Outer rim background */}
              <circle
                cx="50"
                cy="50"
                r="45"
                fill="none"
                stroke="rgba(255,215,0,0.1)"
                strokeWidth="8"
              />
              {/* Golden circular rim */}
              <circle
                cx="50"
                cy="50"
                r="45"
                fill="none"
                stroke="url(#goldGradient)"
                strokeWidth="4"
                strokeDasharray="282"
                strokeDashoffset="0"
              />
              {/* Spokes */}
              <line
                x1="50"
                y1="50"
                x2="50"
                y2="10"
                stroke="#ffd700"
                strokeWidth="6"
                strokeLinecap="round"
              />
              <line
                x1="50"
                y1="50"
                x2="15"
                y2="75"
                stroke="#ffd700"
                strokeWidth="6"
                strokeLinecap="round"
              />
              <line
                x1="50"
                y1="50"
                x2="85"
                y2="75"
                stroke="#ffd700"
                strokeWidth="6"
                strokeLinecap="round"
              />
              {/* Center Hub */}
              <circle
                cx="50"
                cy="50"
                r="8"
                fill="#111"
                stroke="#ffd700"
                strokeWidth="2"
              />

              <defs>
                <linearGradient
                  id="goldGradient"
                  x1="0%"
                  y1="0%"
                  x2="100%"
                  y2="100%"
                >
                  <stop offset="0%" stopColor="#ffd700" stopOpacity="1" />
                  <stop offset="100%" stopColor="#8b7500" stopOpacity="1" />
                </linearGradient>
              </defs>
            </svg>
          </div>

          <div className="mt-8 text-center">
            <span className="text-xs sm:text-sm font-bold tracking-widest text-[#ffd700]">
              STEERING ANGLE: {steeringAngle}°
            </span>
          </div>
        </main>

        {/* --- Right Side: Hardware Telemetry --- */}
        <aside className="flex flex-col gap-5 rounded-[1.5rem] border border-[rgba(255,215,0,0.05)] bg-[rgba(255,215,0,0.02)] p-5">
          {/* Pedal Box Layout */}
          <div>
            <div className="border-l-[3px] border-[#ffd700] pl-2.5 text-[0.7rem] uppercase tracking-[2px] text-[#8b7500] mb-3">
              Pedal Telemetry
            </div>
            <div className="grid grid-cols-3 gap-3 h-32">
              {/* Clutch (Left) */}
              <div className="flex flex-col items-center gap-2">
                <div className="text-[0.55rem] uppercase text-slate-400">
                  CLUTCH
                </div>
                <div className="relative flex h-full w-7 flex-col-reverse overflow-hidden rounded bg-[rgba(255,255,255,0.05)] border border-[rgba(255,255,255,0.02)]">
                  <div
                    className="w-full transition-all duration-75"
                    style={{
                      height: `${clutchVal}%`,
                      background: "linear-gradient(0deg, #444, #888)",
                      boxShadow: "0 0 10px rgba(100, 100, 100, 0.3)",
                    }}
                  />
                </div>
                <div className="text-[0.7rem] text-[#666]">{clutchVal}%</div>
              </div>

              {/* Brake (Center) */}
              <div className="flex flex-col items-center gap-2">
                <div className="text-[0.55rem] uppercase text-slate-400">
                  BRAKE
                </div>
                <div className="relative flex h-full w-7 flex-col-reverse overflow-hidden rounded bg-[rgba(255,255,255,0.05)] border border-[rgba(255,255,255,0.02)]">
                  <div
                    className="w-full transition-all duration-75"
                    style={{
                      height: `${brakeVal}%`,
                      background: "linear-gradient(0deg, #800, #ff1744)",
                      boxShadow: "0 0 10px rgba(255, 0, 0, 0.3)",
                    }}
                  />
                </div>
                <div className="text-[0.7rem] text-[#666]">{brakeVal}%</div>
              </div>

              {/* Gas (Right) */}
              <div className="flex flex-col items-center gap-2">
                <div className="text-[0.55rem] uppercase text-slate-400">
                  GAS
                </div>
                <div className="relative flex h-full w-7 flex-col-reverse overflow-hidden rounded bg-[rgba(255,255,255,0.05)] border border-[rgba(255,255,255,0.02)]">
                  <div
                    className="w-full transition-all duration-75"
                    style={{
                      height: `${gasVal}%`,
                      background: "linear-gradient(0deg, #8b7500, #ffd700)",
                      boxShadow: "0 0 10px rgba(255, 215, 0, 0.4)",
                    }}
                  />
                </div>
                <div className="text-[0.7rem] text-[#666]">{gasVal}%</div>
              </div>
            </div>
          </div>

          {/* Engine Pulse / RPM */}
          <div>
            <div className="border-l-[3px] border-[#ffd700] pl-2.5 text-[0.7rem] uppercase tracking-[2px] text-[#8b7500]">
              Engine Pulse
            </div>
            <div className="mt-2.5 rounded-[10px] border border-[rgba(255,215,0,0.1)] bg-[rgba(0,0,0,0.5)] p-2.5 text-center">
              <p className="m-0 text-xl font-black text-[#ffd700] drop-shadow-[0_0_10px_rgba(255,215,0,0.4)]">
                {displayRpm}
              </p>
              <p className="m-0 text-[0.6rem] uppercase text-[#666]">EST. RPM</p>
            </div>
          </div>

          {/* Active Overrides (WASD) */}
          <div>
            <div className="border-l-[3px] border-[#ffd700] pl-2.5 text-[0.7rem] uppercase tracking-[2px] text-[#8b7500]">
              Active Overrides
            </div>
            <div className="mt-3 flex flex-col items-center gap-2">
              <div
                className={`flex h-11 w-11 items-center justify-center rounded-lg border font-bold transition-all duration-100 ${
                  activeKeys.w
                    ? "border-white bg-[#ffd700] text-black shadow-[0_0_20px_rgba(255,215,0,0.4)]"
                    : "border-[rgba(255,215,0,0.1)] text-[rgba(255,215,0,0.2)]"
                }`}
              >
                W
              </div>
              <div className="flex gap-2">
                <div
                  className={`flex h-11 w-11 items-center justify-center rounded-lg border font-bold transition-all duration-100 ${
                    activeKeys.a
                      ? "border-white bg-[#ffd700] text-black shadow-[0_0_20px_rgba(255,215,0,0.4)]"
                      : "border-[rgba(255,215,0,0.1)] text-[rgba(255,215,0,0.2)]"
                  }`}
                >
                  A
                </div>
                <div
                  className={`flex h-11 w-11 items-center justify-center rounded-lg border font-bold transition-all duration-100 ${
                    activeKeys.s
                      ? "border-white bg-[#ffd700] text-black shadow-[0_0_20px_rgba(255,215,0,0.4)]"
                      : "border-[rgba(255,215,0,0.1)] text-[rgba(255,215,0,0.2)]"
                  }`}
                >
                  S
                </div>
                <div
                  className={`flex h-11 w-11 items-center justify-center rounded-lg border font-bold transition-all duration-100 ${
                    activeKeys.d
                      ? "border-white bg-[#ffd700] text-black shadow-[0_0_20px_rgba(255,215,0,0.4)]"
                      : "border-[rgba(255,215,0,0.1)] text-[rgba(255,215,0,0.2)]"
                  }`}
                >
                  D
                </div>
              </div>
            </div>
          </div>

          {/* Hardware ID */}
          <div>
            <div className="border-l-[3px] border-[#ffd700] pl-2.5 text-[0.7rem] uppercase tracking-[2px] text-[#8b7500]">
              Hardware ID
            </div>
            <div className="mt-2 break-all text-[0.65rem] text-[#555]">
              {hardwareId}
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
