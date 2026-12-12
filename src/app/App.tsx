import { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { AuthProvider, useAuth } from '../contexts/AuthContext';
import { DataProvider } from '../contexts/DataContext';
import { ThemeProvider } from '../contexts/ThemeContext';
import { LoginScreen } from './components/LoginScreen';
import { Layout } from './components/Layout';
import { DashboardHome } from './components/DashboardHome';
import { PlayersScreen } from './components/PlayersScreen';
import { MatchesScreen } from './components/MatchesScreen';
import { LeaderboardScreen } from './components/LeaderboardScreen';
import { PlayerProfileScreen } from './components/PlayerProfileScreen';
import { MatchRsvpScreen } from './components/MatchRsvpScreen';
import { SeasonsScreen } from './components/SeasonsScreen';
import { HeadToHeadScreen } from './components/rivalry/HeadToHeadScreen';
import { Toaster } from 'sonner';

function getRsvpMatchId() {
  const params = new URLSearchParams(window.location.search);
  return params.get('rsvp') === '1' ? params.get('match') : null;
}

export default function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <Toaster position="top-center" richColors />
        <AppContent />
      </AuthProvider>
    </ThemeProvider>
  );
}

function AppContent() {
  const { user, loading } = useAuth();
  const [currentPage, setCurrentPage] = useState('dashboard');
  const [selectedPlayerId, setSelectedPlayerId] = useState<string | null>(null);
  const [selectedPlayerSeasonId, setSelectedPlayerSeasonId] = useState<string | null>(null);
  const [h2h, setH2h] = useState<{ a: string; b?: string; key: number } | null>(null);
  const [rsvpMatchId, setRsvpMatchId] = useState<string | null>(() => getRsvpMatchId());

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <motion.div
          className="text-center"
          initial={{ opacity: 0, scale: 0.9 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.4 }}
        >
          <div className="w-16 h-16 border-4 border-emerald-500 border-t-transparent rounded-full animate-spin mx-auto mb-4 shadow-[0_0_30px_rgba(16,185,129,0.4)]"></div>
          <motion.p
            className="text-gray-400 tracking-wider uppercase text-xs"
            animate={{ opacity: [0.4, 1, 0.4] }}
            transition={{ duration: 1.6, repeat: Infinity, ease: 'easeInOut' }}
          >
            Loading the pitch…
          </motion.p>
        </motion.div>
      </div>
    );
  }

  if (!user) {
    return (
      <AnimatePresence mode="wait">
        <motion.div
          key="login"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.35 }}
        >
          <LoginScreen />
        </motion.div>
      </AnimatePresence>
    );
  }

  const pageKey = rsvpMatchId ? `rsvp-${rsvpMatchId}` : h2h ? `h2h-${h2h.key}` : selectedPlayerId ? `player-${selectedPlayerId}` : currentPage;

  const exitRsvp = () => {
    const nextUrl = new URL(window.location.href);
    nextUrl.searchParams.delete('match');
    nextUrl.searchParams.delete('rsvp');
    window.history.replaceState({}, '', nextUrl);
    setRsvpMatchId(null);
  };

  const renderPage = () => {
    if (rsvpMatchId) {
      return <MatchRsvpScreen matchId={rsvpMatchId} onBack={exitRsvp} />;
    }

    if (h2h) {
      return (
        <HeadToHeadScreen
          initialA={h2h.a}
          initialB={h2h.b}
          onBack={() => setH2h(null)}
          onOpenPlayer={(id) => {
            setH2h(null);
            setSelectedPlayerSeasonId(null);
            setSelectedPlayerId(id);
          }}
        />
      );
    }

    if (selectedPlayerId) {
      return (
        <PlayerProfileScreen
          playerId={selectedPlayerId}
          seasonId={selectedPlayerSeasonId ?? undefined}
          onCompare={(a, b) => setH2h({ a, b, key: Date.now() })}
          onBack={() => {
            setSelectedPlayerId(null);
            setSelectedPlayerSeasonId(null);
          }}
        />
      );
    }

    switch (currentPage) {
      case 'dashboard':
        return <DashboardHome onNavigate={setCurrentPage} onOpenRsvp={setRsvpMatchId} />;
      case 'players':
        return <PlayersScreen onSelectPlayer={(id) => { setSelectedPlayerSeasonId(null); setSelectedPlayerId(id); }} />;
      case 'matches':
        return <MatchesScreen />;
      case 'leaderboard':
        return <LeaderboardScreen onSelectPlayer={(id) => { setSelectedPlayerSeasonId(null); setSelectedPlayerId(id); }} onOpenDuo={(a, b) => setH2h({ a, b, key: Date.now() })} />;
      case 'seasons':
        return <SeasonsScreen onSelectPlayer={(id, seasonId) => { setSelectedPlayerSeasonId(seasonId); setSelectedPlayerId(id); }} />;
      default:
        return <DashboardHome onNavigate={setCurrentPage} onOpenRsvp={setRsvpMatchId} />;
    }
  };

  return (
    <DataProvider>
      <Layout currentPage={currentPage} onNavigate={(page) => { setH2h(null); setSelectedPlayerId(null); setSelectedPlayerSeasonId(null); setCurrentPage(page); }}>
        <AnimatePresence mode="wait">
          <motion.div
            key={pageKey}
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
          >
            {renderPage()}
          </motion.div>
        </AnimatePresence>
      </Layout>
    </DataProvider>
  );
}
