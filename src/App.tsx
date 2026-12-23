import React, { useEffect, useState, Suspense } from 'react';
import { Crown, Smartphone, Tv, Users, Loader2 } from './components/FastIcons.tsx';
import { useMultiplayerSocket } from './hooks/useMultiplayerSocket.ts';
import { LandingBackground } from './components/LandingBackground.tsx';
import { ambientMusic } from './game/ambientMusic.ts';
import { getStoredHostSession, getStoredPlayerSession } from './utils/sessionStorage.ts';

// Dynamic Code Splitting: Lazy load heavy game views on demand
// Eliminates module evaluation overhead and main thread blocking on initial load
const HostLobbyView = React.lazy(() =>
  import('./components/HostLobbyView.tsx').then((m) => ({ default: m.HostLobbyView }))
);
const HostTableView = React.lazy(() =>
  import('./components/HostTableView.tsx').then((m) => ({ default: m.HostTableView }))
);
const MobilePlayerView = React.lazy(() =>
  import('./components/MobilePlayerView.tsx').then((m) => ({ default: m.MobilePlayerView }))
);
const MobileJoinScreen = React.lazy(() =>
  import('./components/MobileJoinScreen.tsx').then((m) => ({ default: m.MobileJoinScreen }))
);
const MobileLobbyWaiting = React.lazy(() =>
  import('./components/MobileLobbyWaiting.tsx').then((m) => ({ default: m.MobileLobbyWaiting }))
);
const MobileReconnectingScreen = React.lazy(() =>
  import('./components/MobileReconnectingScreen.tsx').then((m) => ({ default: m.MobileReconnectingScreen }))
);
const SoloTableView = React.lazy(() =>
  import('./components/SoloTableView.tsx').then((m) => ({ default: m.SoloTableView }))
);

const ViewLoadingFallback: React.FC = () => (
  <div className="min-h-screen bg-[#0B0F1A] text-slate-100 flex flex-col items-center justify-center p-6 text-center select-none font-sans">
    <div className="w-14 h-14 rounded-2xl bg-amber-500/20 border border-amber-500/40 flex items-center justify-center text-amber-300 shadow-[0_0_20px_rgba(245,158,11,0.25)] mb-3 animate-pulse">
      <Crown size={28} className="stroke-[2.5]" />
    </div>
    <div className="flex items-center gap-2 text-amber-200 font-['Cinzel'] font-bold text-sm tracking-wider">
      <Loader2 size={16} className="text-amber-400" />
      <span>Loading Table...</span>
    </div>
  </div>
);

type AppMode = 'choose_mode' | 'host' | 'player' | 'solo';

export default function App() {
  const urlParams = new URLSearchParams(window.location.search);
  const sessionParam = urlParams.get('session');
  const roleParam = urlParams.get('role');

  const [mode, setMode] = useState<AppMode>(() => {
    const storedPlayer = getStoredPlayerSession();
    const storedHost = getStoredHostSession();
    if (sessionParam && roleParam === 'player') return 'player';
    if (roleParam === 'host') return 'host';
    if (sessionParam) return 'player';
    if (storedPlayer && storedPlayer.sessionId) return 'player';
    if (storedHost && storedHost.sessionId) return 'host';
    return 'choose_mode';
  });

  // Multiplayer WebSocket Hook
  const {
    isConnected,
    isReconnecting,
    isSessionVerified,
    sessionId,
    joinUrl,
    internetJoinUrl,
    lanJoinUrl,
    myPlayerId,
    myPlayerIndex,
    publicState,
    privateState,
    lobbyPlayers,
    canStart,
    errorMessage,
    storedPlayerSession,
    createHostSession,
    createNewHostRoom,
    closeHostSession,
    joinSession,
    leaveSession,
    reconnectManual,
    addAIPlayer,
    startHostGame,
    restartHostGame,
    sendGameAction,
  } = useMultiplayerSocket();

  // Initialize Host Session when entering host mode if none exists
  useEffect(() => {
    if (mode === 'host' && !sessionId) {
      createHostSession(15);
    }
  }, [mode, sessionId, createHostSession]);

  // Manage ambient music lifecycle based on active view mode
  useEffect(() => {
    if (mode === 'choose_mode') {
      if (!ambientMusic.getIsMuted()) {
        ambientMusic.start();
      }
    } else {
      ambientMusic.stop();
    }
  }, [mode]);

  // -------------------------------------------------------------
  // ROUTE 1: Dedicated Host View (Central Shared Board on TV/Tablet)
  // -------------------------------------------------------------
  if (mode === 'host') {
    if (!publicState || publicState.status === 'lobby') {
      return (
        <Suspense fallback={<ViewLoadingFallback />}>
          <HostLobbyView
            sessionId={isSessionVerified && sessionId ? sessionId : 'CREATING...'}
            isSessionReady={isSessionVerified && Boolean(sessionId)}
            errorMessage={errorMessage}
            joinUrl={joinUrl || `${window.location.origin}/?session=${sessionId || ''}&role=player`}
            internetJoinUrl={internetJoinUrl}
            lanJoinUrl={lanJoinUrl}
            players={lobbyPlayers}
            canStart={canStart}
            onStartGame={startHostGame}
            onAddAI={() => addAIPlayer('medium')}
            onCreateNewRoom={() => createNewHostRoom(15)}
            onExitHost={() => {
              closeHostSession();
              setMode('choose_mode');
            }}
          />
        </Suspense>
      );
    }

    return (
      <Suspense fallback={<ViewLoadingFallback />}>
        <HostTableView
          publicState={publicState}
          onRestartMatch={restartHostGame}
          onCreateNewRoom={() => createNewHostRoom(15)}
          onExitHost={() => {
            closeHostSession();
            setMode('choose_mode');
          }}
        />
      </Suspense>
    );
  }

  // -------------------------------------------------------------
  // ROUTE 2: Mobile Player View (Personal handheld controller)
  // -------------------------------------------------------------
  if (mode === 'player') {
    if (
      (isReconnecting || (storedPlayerSession && !publicState)) &&
      (sessionId || storedPlayerSession?.sessionId)
    ) {
      return (
        <Suspense fallback={<ViewLoadingFallback />}>
          <MobileReconnectingScreen
            sessionId={sessionId || storedPlayerSession?.sessionId || ''}
            playerName={storedPlayerSession?.playerName || 'Player'}
            avatar={storedPlayerSession?.avatar || '👑'}
            errorMessage={errorMessage}
            onCancel={() => {
              leaveSession();
              setMode('choose_mode');
            }}
            onManualRetry={reconnectManual}
          />
        </Suspense>
      );
    }

    if (!myPlayerId || !publicState || myPlayerIndex === null) {
      return (
        <Suspense fallback={<ViewLoadingFallback />}>
          <MobileJoinScreen
            initialSessionId={sessionParam || sessionId || ''}
            errorMessage={errorMessage}
            onJoin={(sCode, name, avatar) => {
              joinSession(sCode, name, avatar);
            }}
            onSwitchToHost={() => {
              createNewHostRoom(15);
              setMode('host');
            }}
          />
        </Suspense>
      );
    }

    if (publicState.status === 'lobby') {
      const myPlayer = publicState.players[myPlayerIndex];
      return (
        <Suspense fallback={<ViewLoadingFallback />}>
          <MobileLobbyWaiting
            sessionId={publicState.sessionId}
            myPlayerName={myPlayer?.name || 'Player'}
            myAvatar={myPlayer?.avatar || '👑'}
            myPlayerIndex={myPlayerIndex}
            lobbyPlayers={
              lobbyPlayers.length > 0
                ? lobbyPlayers
                : publicState.players.map((p, idx) => ({
                    id: p.id,
                    name: p.name,
                    avatar: p.avatar,
                    isAI: p.isAI,
                    connected: p.connected,
                    playerIndex: idx,
                  }))
            }
            onLeave={() => {
              leaveSession();
              setMode('choose_mode');
            }}
          />
        </Suspense>
      );
    }

    return (
      <Suspense fallback={<ViewLoadingFallback />}>
        <MobilePlayerView
          publicState={publicState}
          privateState={privateState}
          myPlayerId={myPlayerId}
          myPlayerIndex={myPlayerIndex}
          onSendAction={sendGameAction}
          errorMessage={errorMessage}
          isConnected={isConnected}
          onLeaveGame={() => {
            leaveSession();
            setMode('choose_mode');
          }}
        />
      </Suspense>
    );
  }

  // -------------------------------------------------------------
  // ROUTE 3: Initial Mode Chooser (Welcome Screen)
  // -------------------------------------------------------------
  if (mode === 'choose_mode') {
    return (
      <div className="min-h-screen bg-[#0B0F1A] text-slate-100 flex flex-col items-center justify-center p-4 sm:p-6 select-none relative overflow-hidden font-sans">
        {/* Animated 3D Gems, Golden Stardust & Ambient Background */}
        <LandingBackground defaultMode="canvas" />

        <div className="w-full max-w-xl p-6 sm:p-8 rounded-3xl bg-[#121826]/90 border border-amber-400/30 shadow-[0_25px_70px_rgba(0,0,0,0.85),0_0_40px_rgba(245,158,11,0.18)] backdrop-blur-xl flex flex-col items-center text-center relative z-10 transition-all">
          {/* Subtle Top Golden Accent Line */}
          <div className="absolute top-0 inset-x-8 h-[2px] bg-gradient-to-r from-transparent via-amber-400/80 to-transparent" />

          <div className="w-16 h-16 rounded-2xl bg-amber-500/20 border border-amber-500/50 flex items-center justify-center text-amber-300 shadow-[0_0_25px_rgba(245,158,11,0.35)] mb-4 animate-gem-float">
            <Crown size={32} className="stroke-[2.5]" />
          </div>

          <h1 className="font-['Cinzel'] font-black text-2xl sm:text-3xl text-amber-200 tracking-wider">
            SPLENDOR
          </h1>
          <p className="font-['Cinzel'] font-bold text-xs sm:text-sm text-amber-400/90 tracking-widest uppercase mt-0.5 mb-6">
            Renaissance Gem Masters • Multiplayer Experience
          </p>

          <p className="text-xs sm:text-sm text-slate-300 max-w-md mb-8">
            Experience authentic tabletop Splendor where one screen acts as the dedicated Host board, and all players connect via mobile phones.
          </p>

          {/* 3 Main Mode Selection Tiles */}
          <div className="flex flex-col gap-3.5 w-full">
            {/* 1. Host Mode (Featured Primary Option) */}
            <button
              type="button"
              onMouseEnter={() => ambientMusic.playCardHover(0)}
              onClick={() => {
                ambientMusic.stop();
                createNewHostRoom(15);
                setMode('host');
              }}
              className="w-full p-4 rounded-2xl bg-[#0B0F1A]/80 hover:bg-[#0B0F1A] border border-amber-500/50 hover:border-amber-400 flex items-center gap-4 transition-all hover:scale-[1.015] shadow-lg hover:shadow-[0_0_30px_rgba(245,158,11,0.3)] cursor-pointer text-left group backdrop-blur-md"
            >
              <div className="w-12 h-12 rounded-xl bg-amber-400 text-slate-950 flex items-center justify-center shrink-0 group-hover:scale-110 transition-transform shadow-[0_0_15px_rgba(245,158,11,0.5)]">
                <Tv size={24} className="stroke-[2.5]" />
              </div>
              <div className="flex-1 min-w-0">
                <div className="font-['Cinzel'] font-black text-base text-amber-200 group-hover:text-amber-100 flex items-center gap-2">
                  <span>START HOST TABLE VIEW</span>
                  <span className="text-[10px] bg-amber-400 text-slate-950 font-black px-1.5 py-0.2 rounded-full uppercase">
                    TV / Table
                  </span>
                </div>
                <div className="text-xs text-slate-400 mt-0.5">
                  Creates room & displays large QR code for mobile phones to scan and join.
                </div>
              </div>
            </button>

            {/* 2. Join as Mobile Player */}
            <button
              type="button"
              onMouseEnter={() => ambientMusic.playCardHover(1)}
              onClick={() => {
                ambientMusic.stop();
                setMode('player');
              }}
              className="w-full p-4 rounded-2xl bg-[#0B0F1A]/80 hover:bg-[#0B0F1A] border border-sky-500/30 hover:border-sky-400/70 flex items-center gap-4 transition-all hover:scale-[1.015] shadow-md hover:shadow-[0_0_25px_rgba(56,189,248,0.25)] cursor-pointer text-left group backdrop-blur-md"
            >
              <div className="w-12 h-12 rounded-xl bg-sky-500/20 text-sky-300 flex items-center justify-center shrink-0 group-hover:scale-110 transition-transform border border-sky-400/40 shadow">
                <Smartphone size={24} />
              </div>
              <div className="flex-1 min-w-0">
                <div className="font-['Cinzel'] font-black text-base text-slate-200 group-hover:text-sky-200">
                  JOIN ON MOBILE
                </div>
                <div className="text-xs text-slate-400 mt-0.5">
                  Enter 6-letter room code or join directly via scanned QR code.
                </div>
              </div>
            </button>

            {/* 3. Solo Practice vs AI */}
            <button
              type="button"
              onMouseEnter={() => ambientMusic.playCardHover(2)}
              onClick={() => {
                ambientMusic.stop();
                setMode('solo');
              }}
              className="w-full p-3.5 rounded-2xl bg-[#0B0F1A]/60 hover:bg-[#0B0F1A]/90 border border-emerald-500/20 hover:border-emerald-400/50 flex items-center gap-4 transition-all hover:scale-[1.015] shadow-sm hover:shadow-[0_0_20px_rgba(16,185,129,0.2)] cursor-pointer text-left group backdrop-blur-md"
            >
              <div className="w-12 h-12 rounded-xl bg-emerald-500/15 text-emerald-400 flex items-center justify-center shrink-0 border border-emerald-500/30">
                <Users size={20} />
              </div>
              <div className="flex-1 min-w-0">
                <div className="font-['Cinzel'] font-bold text-sm text-slate-300 group-hover:text-emerald-200">
                  Solo Practice vs AI
                </div>
                <div className="text-xs text-slate-400">
                  Single-device mode against computer opponents.
                </div>
              </div>
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <Suspense fallback={<ViewLoadingFallback />}>
      <SoloTableView onExitSolo={() => setMode('choose_mode')} />
    </Suspense>
  );
}
