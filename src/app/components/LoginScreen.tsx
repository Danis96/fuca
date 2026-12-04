import { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { useAuth } from '../../contexts/AuthContext';
import { Shield, LogIn, User as UserIcon } from 'lucide-react';
import { isAdminEmail } from '../../lib/admins';

type Mode = 'player' | 'admin';

export function LoginScreen() {
  const [mode, setMode] = useState<Mode>('player');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const { signInWithGoogle, signInWithEmail } = useAuth();

  const handleGoogle = async () => {
    setError('');
    setLoading(true);
    try {
      await signInWithGoogle();
    } catch (err) {
      console.error(err);
      setError('Failed to sign in with Google. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleAdminLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!isAdminEmail(email)) {
      setError('This email is not registered as an admin.');
      return;
    }
    setLoading(true);
    try {
      await signInWithEmail(email, password);
    } catch (err: any) {
      console.error(err);
      setError(err?.code === 'auth/invalid-credential'
        ? 'Wrong email or password.'
        : 'Failed to sign in. Please check your credentials.');
    } finally {
      setLoading(false);
    }
  };

  const direction = mode === 'player' ? -1 : 1;

  return (
    <div className="min-h-screen flex items-center justify-center px-5 py-12 relative overflow-hidden bg-black">
      <div
        aria-hidden="true"
        className="absolute inset-0 pointer-events-none"
        style={{ background: 'radial-gradient(90% 60% at 50% 0%, #0f2a18 0%, #050806 45%, #000 75%)' }}
      />
      <svg
        aria-hidden="true"
        viewBox="0 0 1200 760"
        preserveAspectRatio="xMidYMid slice"
        className="absolute inset-0 w-full h-full opacity-[0.07] pointer-events-none"
      >
        <g fill="none" stroke="#fff" strokeWidth="2">
          <rect x="60" y="60" width="1080" height="640" rx="4" />
          <line x1="600" y1="60" x2="600" y2="700" />
          <circle cx="600" cy="380" r="110" />
          <rect x="60" y="230" width="160" height="300" />
          <rect x="980" y="230" width="160" height="300" />
        </g>
      </svg>

      <motion.div
        className="relative w-full max-w-[400px] text-center"
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
      >
        <motion.img
          src="/fuca_logo.png"
          alt=""
          className="w-24 h-24 mx-auto rounded-full object-cover ring-1 ring-white/15 shadow-[0_20px_60px_-15px_rgba(48,209,88,0.45)]"
          initial={{ scale: 0.6, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ delay: 0.1, type: 'spring', stiffness: 200, damping: 16 }}
        />
        <p className="eyebrow !text-[var(--brand)] mt-8">Sunday League</p>
        <h1 className="mt-2 text-6xl sm:text-7xl font-extrabold tracking-[-0.05em] leading-none !text-[#f5f5f7]">Fuca</h1>
        <p className="mt-4 text-[17px] text-[#a1a1a6]">Matches, table and bragging rights.</p>

        <div role="tablist" aria-label="Sign in as" className="segmented w-full mt-10 !grid grid-cols-2">
          {(['player', 'admin'] as Mode[]).map((m) => {
            const active = mode === m;
            const Icon = m === 'player' ? UserIcon : Shield;
            return (
              <button
                key={m}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => { setMode(m); setError(''); }}
                className="!py-2.5"
              >
                {active && (
                  <motion.span
                    layoutId="login-mode-indicator"
                    className="segmented-thumb"
                    transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                  />
                )}
                <span className="relative z-10 inline-flex items-center justify-center gap-2">
                  <Icon className="w-4 h-4" strokeWidth={1.75} />
                  {m === 'player' ? 'Player' : 'Admin'}
                </span>
              </button>
            );
          })}
        </div>

        <div className="relative mt-5 text-left">
          <AnimatePresence mode="wait" initial={false}>
            {mode === 'player' ? (
              <motion.div
                key="player"
                initial={{ opacity: 0, x: 24 * direction }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -24 * direction }}
                transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
              >
                <motion.button
                  type="button"
                  onClick={handleGoogle}
                  disabled={loading}
                  whileTap={{ scale: 0.98 }}
                  className="w-full h-14 rounded-full font-semibold text-[16px] flex items-center justify-center gap-3 transition hover:brightness-95 disabled:opacity-50 disabled:cursor-not-allowed"
                  style={{ background: '#f5f5f7', color: '#000' }}
                >
                  <svg className="w-5 h-5" viewBox="0 0 24 24" aria-hidden="true">
                    <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                    <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                    <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
                    <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
                  </svg>
                  {loading ? 'Signing in…' : 'Continue with Google'}
                </motion.button>
                <p className="text-[13px] text-[#8e8e93] text-center mt-4">
                  New users are registered as players automatically.
                </p>
              </motion.div>
            ) : (
              <motion.form
                key="admin"
                onSubmit={handleAdminLogin}
                initial={{ opacity: 0, x: 24 * direction }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -24 * direction }}
                transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
                className="space-y-3"
              >
                <label className="block">
                  <span className="sr-only">Email</span>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="field-input !h-14 !rounded-2xl !px-5 text-[16px]"
                    placeholder="Admin email"
                    autoComplete="email"
                    required
                  />
                </label>
                <label className="block">
                  <span className="sr-only">Password</span>
                  <input
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="field-input !h-14 !rounded-2xl !px-5 text-[16px]"
                    placeholder="Password"
                    autoComplete="current-password"
                    required
                  />
                </label>
                <motion.button
                  type="submit"
                  disabled={loading}
                  whileTap={{ scale: 0.98 }}
                  className="btn-primary w-full !h-14 text-[16px] disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <LogIn className="w-5 h-5" strokeWidth={2} />
                  {loading ? 'Signing in…' : 'Sign in as admin'}
                </motion.button>
                <p className="text-[13px] text-[#8e8e93] text-center pt-1">
                  Only authorised admin emails can sign in here.
                </p>
              </motion.form>
            )}
          </AnimatePresence>
        </div>

        <AnimatePresence>
          {error && (
            <motion.p
              role="alert"
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0, x: [0, -6, 6, -4, 4, 0] }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.35 }}
              className="mt-5 px-4 py-3 rounded-2xl bg-[rgba(255,69,58,0.12)] text-[#ff6961] text-sm"
            >
              {error}
            </motion.p>
          )}
        </AnimatePresence>
      </motion.div>
    </div>
  );
}
