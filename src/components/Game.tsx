/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useRef, useState } from 'react';

// Constants
const BASE_SPEED = 150; // halved (was 300)
const SPEED_INC = 5; // halved (was 10)
const GRAVITY_CONSTANT = 1200; // calibrated for ~1.5s transit
const PLAYER_SIZE = 32;
const PLATFORM_HEIGHT = 60;
const SPIKE_SIZE = 40;
const SPAWN_INTERVAL = 500; // intensified (was 800)

interface Marking {
  angle: number;
  length: number;
  isCircle: boolean;
  offset: number;
}

interface Entity {
  x: number;
  y: number;
  width: number;
  height: number;
  type: 'platform' | 'spike';
  side: 'top' | 'bottom';
}

export default function Game() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [gameState, setGameState] = useState<'START' | 'PLAYING' | 'GAMEOVER'>('START');
  const [scoreDisplay, setScoreDisplay] = useState(0);
  const [highScore, setHighScore] = useState(() => {
    const saved = localStorage.getItem('gravity-pulse-highscore');
    return saved ? parseInt(saved, 10) : 0;
  });

  // Mutable game state for the loop
  const state = useRef({
    playerY: 300,
    playerVy: 0,
    gravityDir: 1, // 1 for down, -1 for up
    speed: BASE_SPEED,
    entities: [] as Entity[],
    distance: 0,
    score: 0,
    lastSpawnX: 0,
    lastActionTime: 0,
    markings: [] as Marking[],
    hue: 0,
    isAlive: true,
    startTime: 0,
  });

  const handleAction = () => {
    if (gameState === 'START') {
      startGame();
    } else if (gameState === 'PLAYING') {
      state.current.gravityDir *= -1;
      state.current.lastActionTime = Date.now();
    } else if (gameState === 'GAMEOVER') {
      startGame();
    }
  };

  const startGame = () => {
    // Generate random markings for this run
    const markings: Marking[] = [];
    const count = 4 + Math.floor(Math.random() * 5);
    for (let i = 0; i < count; i++) {
      markings.push({
        angle: Math.random() * Math.PI * 2,
        length: 0.4 + Math.random() * 0.6,
        isCircle: Math.random() > 0.7,
        offset: Math.random() * (PLAYER_SIZE / 4)
      });
    }

    state.current = {
      playerY: window.innerHeight / 2,
      playerVy: 0,
      gravityDir: 1,
      speed: BASE_SPEED,
      entities: [],
      distance: 0,
      score: 0,
      lastSpawnX: -SPAWN_INTERVAL, // spawn immediately
      lastActionTime: Date.now(),
      markings,
      hue: 0,
      isAlive: true,
      startTime: Date.now(),
    };
    setScoreDisplay(0);
    setGameState('PLAYING');
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animationFrameId: number;
    let lastTime: number = 0;

    const spawnEntities = (viewWidth: number, viewHeight: number) => {
      const s = state.current;
      if (s.distance - s.lastSpawnX > SPAWN_INTERVAL) {
        s.lastSpawnX = s.distance;

        // Random platform width
        const width = 150 + Math.random() * 300; // smaller (was 200-600)
        
        // Intensified platform count
        // Randomly pick vertical positions
        const platformCount = Math.random() > 0.4 ? 2 : 1; 

        // After 2500 points, some sections are "Spike Tunnels" (both sides lined with spikes)
        const isSpikeTunnel = s.score > 2500 && Math.random() > 0.8;
        
        // If it's a tunnel, we override and force two platforms at edges
        const effectivePlatformCount = isSpikeTunnel ? 2 : (Math.random() > 0.4 ? 2 : 1);
        const tunnelWidth = 800; // Longer platforms for tunnels
        const effectiveWidth = isSpikeTunnel ? tunnelWidth : width;

        // Dynamic spike probability: increase by 20% per 30 points
        const baseThreshold = 0.6; // 40% base spike chance
        const reductionPer30 = 0.12; 
        const currentThreshold = Math.max(0.01, baseThreshold - (Math.floor(s.score / 30) * reductionPer30));

        for (let i = 0; i < effectivePlatformCount; i++) {
          let py: number;
          if (isSpikeTunnel) {
            // Tunnel platforms narrow towards the center every 1000 points
            const narrowingPerSide = Math.floor(s.score / 1000) * 10; // 10px per side = 20px total gap reduction
            
            // Calculate minimum gap for 12 clicks per second (CPS)
            // verticalSpeed = viewHeight / 1.5
            // minGapRequired = PLAYER_SIZE + verticalSpeed / (2 * clicksPerSecond)
            const verticalSpeed = viewHeight / 1.5;
            const minGap = PLAYER_SIZE + (verticalSpeed / 24); // 24 = 2 * 12
            
            // Total height consumed by standard platforms and spikes
            const baseObstacleHeight = 2 * (PLATFORM_HEIGHT + SPIKE_SIZE);
            const initialGap = viewHeight - baseObstacleHeight;
            
            // Calculate how much we can narrow before hitting the 12 CPS limit
            const maxTotalNarrowing = initialGap - minGap;
            const currentTotalNarrowing = Math.min(narrowingPerSide * 2, maxTotalNarrowing);
            const currentNarrowingPerSide = currentTotalNarrowing / 2;

            py = i === 0 ? currentNarrowingPerSide : viewHeight - PLATFORM_HEIGHT - currentNarrowingPerSide;
          } else {
            py = Math.random() * (viewHeight - PLATFORM_HEIGHT);
          }
          
          const side = py < viewHeight / 2 ? 'top' : 'bottom' as const;
          
          s.entities.push({
            x: s.distance + viewWidth,
            y: py,
            width: effectiveWidth,
            height: PLATFORM_HEIGHT,
            type: 'platform',
            side
          });

          if (isSpikeTunnel) {
            // Line the ENTIRE surface with spikes
            const isOnTopHalf = py < viewHeight / 2;
            const spikeY = isOnTopHalf ? py + PLATFORM_HEIGHT : py - SPIKE_SIZE;
            const spikeSide = isOnTopHalf ? 'top' : 'bottom';
            
            const numSpikes = Math.floor(effectiveWidth / SPIKE_SIZE);
            for (let j = 0; j < numSpikes; j++) {
              s.entities.push({
                x: s.distance + viewWidth + (j * SPIKE_SIZE),
                y: spikeY,
                width: SPIKE_SIZE,
                height: SPIKE_SIZE,
                type: 'spike',
                side: spikeSide
              });
            }
          } else {
            // Standard random spike logic
            if (Math.random() > currentThreshold) {
              const spikeX = s.distance + viewWidth + 50 + Math.random() * (effectiveWidth - 100);
              const isOnTopHalf = py < viewHeight / 2;
              const spikeY = isOnTopHalf ? py + PLATFORM_HEIGHT : py - SPIKE_SIZE;
              const spikeSide = isOnTopHalf ? 'top' : 'bottom'; 
              
              // Validation: Ensure the spike doesn't spawn inside another platform
              const isInsideAnotherPlatform = s.entities.some(e => {
                if (e.type !== 'platform') return false;
                const hOverlap = spikeX < e.x + e.width && spikeX + SPIKE_SIZE > e.x;
                const vOverlap = spikeY + 2 < e.y + e.height && spikeY + SPIKE_SIZE - 2 > e.y;
                return hOverlap && vOverlap;
              });

              if (!isInsideAnotherPlatform) {
                s.entities.push({
                  x: spikeX,
                  y: spikeY,
                  width: SPIKE_SIZE,
                  height: SPIKE_SIZE,
                  type: 'spike',
                  side: spikeSide
                });
              }
            }
          }
        }
      }

      // Cleanup off-screen entities
      s.entities = s.entities.filter(e => e.x + e.width > s.distance - 100);
    };

    const update = (time: number) => {
      if (!lastTime) lastTime = time;
      const dt = (time - lastTime) / 1000;
      lastTime = time;

      const s = state.current;
      const { width, height } = canvas;

      if (gameState === 'PLAYING') {
        // Increase speed
        s.speed += SPEED_INC * dt;
        s.distance += s.speed * dt;
        s.hue = (s.hue + 100 * dt) % 360;
        
        // Score logic: scales with speed. 1 every 0.4s (2.5/s) at BASE_SPEED
        s.score += (2.5 * (s.speed / BASE_SPEED)) * dt;

        // Physics
        // User requested 1.5s to cross screen. 
        // We use a constant force or a target gravity.
        // Transit time T: we want y to go from 0 to H or H to 0.
        // If we use constant velocity it's easier to hit the 1.5s mark.
        // User said "approximately 1.5s".
        const verticalSpeed = height / 1.5;
        s.playerY += s.gravityDir * verticalSpeed * dt;

        // Constraints
        // In this game, platforms are at the edges. 
        // We'll treat the area OUTSIDE the platforms as death.
        // If height is 600, platforms are 0-40 and 560-600.
        // Player size is 15.
        // If gravity is down (1), player should stop at y = 560 - 15 = 545.
        // If gravity is up (-1), player should stop at y = 40.
        
        let onPlatformSurface = false;
        for (const e of s.entities) {
          if (e.type !== 'platform') continue;
          const ex = e.x - s.distance + 100;
          if (100 + PLAYER_SIZE > ex && 100 < ex + e.width) {
             // Upward gravity (s.gravityDir === -1)
             if (s.gravityDir === -1) {
                // Check if we hit the bottom of a platform
                if (s.playerY <= e.y + e.height && s.playerY >= e.y + e.height - 20) {
                   s.playerY = e.y + e.height;
                   onPlatformSurface = true;
                }
             } 
             // Downward gravity (s.gravityDir === 1)
             else {
                // Check if we hit the top of a platform
                if (s.playerY + PLAYER_SIZE >= e.y && s.playerY + PLAYER_SIZE <= e.y + 20) {
                   s.playerY = e.y - PLAYER_SIZE;
                   onPlatformSurface = true;
                }
             }
          }
        }

        // Horizontal collision (hitting side of platform)
        for (const e of s.entities) {
          if (e.type !== 'platform') continue;
          const ex = e.x - s.distance + 100;
          // Check if player is vertically overlapping with the platform
          const isPlayerInPlatformY = s.playerY + PLAYER_SIZE > e.y && s.playerY < e.y + e.height;
          
          if (isPlayerInPlatformY && 100 + PLAYER_SIZE > ex && 100 < ex + 10) {
             s.isAlive = false;
          }
        }

        if (!onPlatformSurface) {
           // Not on a platform, check if we fell off screen
           if (s.playerY < -50 || s.playerY > height + 50) {
             s.isAlive = false;
           }
        }

        // Spawning
        spawnEntities(width, height);

        // Collision Check (Spikes)
        const playerCenter = {
          x: 100 + PLAYER_SIZE / 2,
          y: s.playerY + PLAYER_SIZE / 2
        };

        for (const e of s.entities) {
          if (e.type === 'spike') {
            const ex = e.x - s.distance + 100;
            // Making hitboxes slightly inaccurate/forgiving (10px inward padding)
            const padding = 10;
            if (
              100 + padding < ex + e.width - padding &&
              100 + PLAYER_SIZE - padding > ex + padding &&
              s.playerY + padding < e.y + e.height - padding &&
              s.playerY + PLAYER_SIZE - padding > e.y + padding
            ) {
              s.isAlive = false;
            }
          }
        }

        if (!s.isAlive) {
          setGameState('GAMEOVER');
          const finalScore = Math.floor(s.score);
          if (finalScore > highScore) {
            setHighScore(finalScore);
            localStorage.setItem('gravity-pulse-highscore', finalScore.toString());
          }
        }

        setScoreDisplay(Math.floor(s.score));
      }

      // Draw
      ctx.clearRect(0, 0, width, height);

      // Background Speed Lines (Decorative)
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.05)';
      ctx.lineWidth = 1;
      for (let i = 0; i < 5; i++) {
        const y = (i * 150 + (s.distance * 0.5)) % height;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(width, y);
        ctx.stroke();
      }

      // Draw Entities
      s.entities.forEach(e => {
        const x = e.x - s.distance + 100;
        if (e.type === 'platform') {
          ctx.fillStyle = '#ffffff';
          ctx.strokeStyle = '#000000';
          ctx.lineWidth = 4;
          ctx.fillRect(x, e.y, e.width, e.height);
          ctx.strokeRect(x, e.y, e.width, e.height);
        } else {
          // Spike
          ctx.fillStyle = '#000000';
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 1;
          ctx.beginPath();
          if (e.side === 'top') {
            ctx.moveTo(x, e.y);
            ctx.lineTo(x + e.width / 2, e.y + e.height);
            ctx.lineTo(x + e.width, e.y);
          } else {
            ctx.moveTo(x, e.y + e.height);
            ctx.lineTo(x + e.width / 2, e.y);
            ctx.lineTo(x + e.width, e.y + e.height);
          }
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        }
      });

      // Draw Player
      if (gameState === 'PLAYING' && s.isAlive) {
        const cx = 100 + PLAYER_SIZE / 2;
        const cy = s.playerY + PLAYER_SIZE / 2;
        
        ctx.save();
        
        // Rolling Rotation
        const rotation = s.distance / (PLAYER_SIZE / 2);

        // Glow
        ctx.shadowBlur = 20;
        ctx.shadowColor = 'rgba(200, 200, 200, 0.6)';
        
        // Base color
        ctx.beginPath();
        ctx.arc(cx, cy, PLAYER_SIZE / 2, 0, Math.PI * 2);
        ctx.fillStyle = '#4b5563';
        ctx.fill();
        ctx.shadowBlur = 0;

        // Interior "Rolling" Markings (Randomized)
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(rotation);
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.2)';
        ctx.lineWidth = 1.5;
        
        s.markings.forEach(m => {
          if (m.isCircle) {
            ctx.beginPath();
            ctx.arc(m.offset, 0, (PLAYER_SIZE / 8) * m.length, 0, Math.PI * 2);
            ctx.stroke();
          } else {
            ctx.save();
            ctx.rotate(m.angle);
            ctx.beginPath();
            ctx.moveTo(- (PLAYER_SIZE / 2) * m.length, m.offset);
            ctx.lineTo((PLAYER_SIZE / 2) * m.length, m.offset);
            ctx.stroke();
            ctx.restore();
          }
        });
        
        ctx.restore();
        
        // Static Lighting Gradient (Overlay)
        const gradient = ctx.createRadialGradient(cx - 8, cy - 8, 2, cx, cy, PLAYER_SIZE / 2);
        gradient.addColorStop(0, 'rgba(255, 255, 255, 0.4)');
        gradient.addColorStop(0.5, 'rgba(255, 255, 255, 0.1)');
        gradient.addColorStop(1, 'rgba(0, 0, 0, 0.4)');
        
        ctx.fillStyle = gradient;
        ctx.beginPath();
        ctx.arc(cx, cy, PLAYER_SIZE / 2, 0, Math.PI * 2);
        ctx.fill();
        
        // Inner rim
        ctx.strokeStyle = 'rgba(0,0,0,0.4)';
        ctx.lineWidth = 2;
        ctx.stroke();
        
        ctx.restore();
      }

      animationFrameId = requestAnimationFrame(update);
    };

    animationFrameId = requestAnimationFrame(update);

    const handleResize = () => {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
    };
    window.addEventListener('resize', handleResize);
    handleResize();

    return () => {
      cancelAnimationFrame(animationFrameId);
      window.removeEventListener('resize', handleResize);
    };
  }, [gameState, highScore]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat) return; // FIX: Prevent 60Hz flipping when holding key
      if ([' ', 'w', 'W', 'ArrowUp'].includes(e.key)) {
        e.preventDefault();
        handleAction();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [gameState]);

  return (
    <div 
      className="relative w-full h-full overflow-hidden cursor-pointer font-sans"
      style={{ background: 'radial-gradient(circle at center, #121212 0%, #080808 100%)' }}
      onMouseDown={handleAction}
    >
      <canvas ref={canvasRef} className="block w-full h-full" />
      
      {/* Decorative Scanlines */}
      <div className="absolute inset-0 scanline pointer-events-none z-10 opacity-30"></div>
      <div className="absolute inset-0 border-[20px] border-black/20 pointer-events-none z-20"></div>

      {/* UI Overlay */}
      <div className="absolute top-10 left-10 right-10 flex justify-between pointer-events-none font-sans z-30">
        <div>
          <div className="text-[10px] uppercase tracking-[0.2em] text-white/40 mb-1">SCORE</div>
          <div className="text-2xl font-light text-white font-mono">{scoreDisplay.toLocaleString().padStart(6, '0')}</div>
        </div>
        
        <div className="text-center">
          <div className="text-[10px] uppercase tracking-[0.2em] text-white/40 mb-1">Gravity State</div>
          <div className={`text-sm font-light tracking-[0.1em] ${state.current.gravityDir === 1 ? 'text-blue-400' : 'text-green-400'}`}>
            {state.current.gravityDir === 1 ? '▼' : '▲'}
          </div>
          <div className="flex justify-center mt-2 gap-0.5">
            {[1, 2, 3, 4, 5].map((i) => {
              const difficultyLevel = Math.min(5, Math.floor(scoreDisplay / 1000) + 1);
              return (
                <div 
                  key={i} 
                  className={`w-1 h-5 bg-white ${i > difficultyLevel ? 'opacity-10' : 'opacity-100 shadow-[0_0_8px_rgba(255,255,255,0.5)]'}`}
                />
              );
            })}
          </div>
        </div>

        <div className="text-right">
          <div className="text-[10px] uppercase tracking-[0.2em] text-white/40 mb-1">HI-SCORE</div>
          <div className="text-2xl font-light text-[#f27d26] font-mono">{highScore.toLocaleString()}</div>
        </div>
      </div>

      {/* Footer Controls Hint */}
      <div className="absolute bottom-10 left-0 w-full flex justify-center opacity-30 pointer-events-none z-30">
        <div className="flex items-center space-x-8">
          <div className="text-[10px] uppercase tracking-widest text-white border border-white/20 px-3 py-1">Space / Click : Switch Gravity</div>
          <div className="text-[10px] uppercase tracking-widest text-white border border-white/20 px-3 py-1">
            Velocity : {Math.floor(state.current.speed)}px/s
          </div>
        </div>
      </div>

      {gameState === 'START' && (
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/60 backdrop-blur-sm z-50">
          <div className="bg-[#080808] p-12 border border-white/10 shadow-[0_0_50px_rgba(0,0,0,0.5)] text-center animate-in fade-in zoom-in duration-500">
            <h1 className="text-7xl font-thin mb-2 tracking-[-0.05em] text-white">STEEL BALL RUN</h1>
            <div className="w-24 h-px bg-white/20 mx-auto mb-8"></div>
            <p className="text-sm tracking-[0.3em] font-light text-white/50 mb-10">START [SPACE]</p>
            <div className="flex gap-8 justify-center opacity-40">
               <div className="flex items-center gap-3 text-[10px] tracking-widest text-white"><div className="w-3 h-3 rounded-full border border-white bg-neutral-500"></div>YOU</div>
               <div className="flex items-center gap-3 text-[10px] tracking-widest text-white">▲ SPIKES</div>
            </div>
          </div>
        </div>
      )}

      {gameState === 'GAMEOVER' && (
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-red-900/20 backdrop-blur-xl z-50">
          <div className="bg-[#080808] p-12 border border-white/10 text-center">
            <h2 className="text-7xl font-thin mb-4 tracking-[-0.05em] text-red-500">GAME OVER</h2>
            <div className="text-3xl font-light text-white mb-2 font-mono">{scoreDisplay.toLocaleString()}</div>
            <p className="text-[10px] tracking-[0.4em] text-white/30 mb-8 uppercase">PLAY AGAIN?</p>
            <button 
              onClick={(e) => { e.stopPropagation(); startGame(); }}
              className="px-8 py-2 border border-white/20 text-white text-[10px] tracking-widest hover:bg-white hover:text-black transition-colors uppercase"
            >
              Restart
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
