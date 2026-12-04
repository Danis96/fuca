import { ReactNode, useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { useAuth } from '../../contexts/AuthContext';
import { Home, Users, Calendar, Trophy, LogOut, History } from 'lucide-react';

interface LayoutProps {
  children: ReactNode;
  currentPage: string;
  onNavigate: (page: string) => void;
}

const navigation = [
  { name: 'Home', icon: Home, page: 'dashboard' },
  { name: 'Matches', icon: Calendar, page: 'matches' },
  { name: 'Players', icon: Users, page: 'players' },
  { name: 'Table', icon: Trophy, page: 'leaderboard' },
  { name: 'Seasons', icon: History, page: 'seasons' },
];

const spring = { type: 'spring' as const, stiffness: 420, damping: 34 };

export function Layout({ children, currentPage, onNavigate }: LayoutProps) {
  const { signOut, userProfile } = useAuth();
  const [accountOpen, setAccountOpen] = useState(false);
  const accountRef = useRef<HTMLDivElement>(null);
  const initial = (userProfile?.displayName || userProfile?.email || '?').charAt(0).toUpperCase();

  useEffect(() => {
    if (!accountOpen) return;
    const close = (event: MouseEvent) => {
      if (!accountRef.current?.contains(event.target as Node)) setAccountOpen(false);
    };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [accountOpen]);

  const accountMenu = (
    <div ref={accountRef} className="relative">
      <button
        type="button"
        aria-label="Account"
        aria-expanded={accountOpen}
        onClick={() => setAccountOpen((open) => !open)}
        className="w-10 h-10 rounded-full bg-[#2c2c2e] text-sm font-semibold flex items-center justify-center hover:bg-[#3a3a3c] transition"
      >
        {initial}
      </button>
      <AnimatePresence>
        {accountOpen && (
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: -6 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: -6 }}
            transition={{ duration: 0.16 }}
            className="absolute right-0 top-12 w-64 rounded-2xl glass p-2 shadow-2xl origin-top-right z-50"
          >
            <div className="px-3 py-2.5">
              <p className="text-sm font-medium truncate">{userProfile?.email}</p>
              <p className="text-xs text-[#a1a1a6] capitalize">{userProfile?.role}</p>
            </div>
            <div className="h-px bg-white/10 my-1" />
            <button
              type="button"
              onClick={() => signOut()}
              className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm text-[#ff453a] hover:bg-white/5 transition"
            >
              <LogOut className="w-4 h-4" strokeWidth={1.75} />
              Sign out
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );

  return (
    <div className="min-h-screen">
      {/* Desktop: floating pill */}
      <nav aria-label="Main" className="hidden lg:flex sticky top-4 z-40 justify-center px-4 pt-4">
        <div className="glass flex items-center gap-1 p-1.5 rounded-full shadow-[0_10px_40px_-10px_rgba(0,0,0,0.8)]">
          <button
            type="button"
            onClick={() => onNavigate('dashboard')}
            className="flex items-center gap-2 pl-1.5 pr-4 py-1 font-bold tracking-tight"
          >
            <img src="/fuca_logo.png" alt="" className="w-8 h-8 rounded-full object-cover" />
            Fuca
          </button>
          {navigation.map((item) => {
            const active = currentPage === item.page;
            return (
              <button
                key={item.page}
                type="button"
                onClick={() => onNavigate(item.page)}
                aria-current={active ? 'page' : undefined}
                className={`nav-link ${active ? 'active' : ''}`}
              >
                {active && (
                  <motion.span
                    layoutId="nav-pill"
                    className="absolute inset-0 rounded-full bg-[#f5f5f7]"
                    transition={spring}
                  />
                )}
                <span className="relative z-10">{item.name}</span>
              </button>
            );
          })}
          <div className="ml-1">{accountMenu}</div>
        </div>
      </nav>

      {/* Mobile: slim top bar */}
      <header className="lg:hidden sticky top-0 z-40 flex items-center justify-between px-5 pt-[max(env(safe-area-inset-top),12px)] pb-3 bg-black/70 backdrop-blur-xl">
        <div className="flex items-center gap-2 font-bold tracking-tight text-lg">
          <img src="/fuca_logo.png" alt="" className="w-8 h-8 rounded-full object-cover" />
          Fuca
        </div>
        {accountMenu}
      </header>

      <main className="pb-32 lg:pb-16">{children}</main>

      {/* Mobile: iOS-style tab bar */}
      <nav
        aria-label="Main"
        className="lg:hidden fixed inset-x-4 z-40 bottom-[max(env(safe-area-inset-bottom),16px)] glass rounded-full p-1.5 flex justify-around shadow-[0_10px_40px_-10px_rgba(0,0,0,0.9)]"
      >
        {navigation.map((item) => {
          const Icon = item.icon;
          const active = currentPage === item.page;
          return (
            <button
              key={item.page}
              type="button"
              aria-label={item.name}
              aria-current={active ? 'page' : undefined}
              onClick={() => onNavigate(item.page)}
              className="relative w-14 h-12 flex items-center justify-center rounded-full"
            >
              {active && (
                <motion.span layoutId="tab-pill" className="absolute inset-0 rounded-full bg-[#f5f5f7]" transition={spring} />
              )}
              <Icon
                className={`relative z-10 w-[22px] h-[22px] ${active ? 'text-black' : 'text-[#a1a1a6]'}`}
                strokeWidth={1.75}
              />
            </button>
          );
        })}
      </nav>
    </div>
  );
}
