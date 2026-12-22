import React, { useState } from 'react';
import { useVelt } from '../context/VeltContext';

export function AuthPanel({ compact = false }: { compact?: boolean }) {
  const { signIn, signInWithEmail, signUpWithEmail } = useVelt();
  const [mode, setMode] = useState<'signup' | 'signin'>('signup');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    try {
      if (mode === 'signup') {
        await signUpWithEmail(username, email, password);
      } else {
        await signInWithEmail(username || email, password);
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className={compact ? 'space-y-4 text-left' : 'bg-[#181818] rounded-2xl p-6 sm:p-7 velt-shadow-heavy border border-white/[0.06] space-y-4 text-left max-w-md mx-auto'}>
      <div className="flex items-center gap-2 bg-[#121212] p-1 rounded-full border border-white/[0.08]">
        <button
          type="button"
          onClick={() => setMode('signup')}
          className={`flex-1 py-2 rounded-full text-xs font-bold transition-colors cursor-pointer ${
            mode === 'signup' ? 'bg-[#1ed760] text-[#121212]' : 'text-[#b3b3b3] hover:text-white'
          }`}
        >
          Create Account
        </button>
        <button
          type="button"
          onClick={() => setMode('signin')}
          className={`flex-1 py-2 rounded-full text-xs font-bold transition-colors cursor-pointer ${
            mode === 'signin' ? 'bg-[#1ed760] text-[#121212]' : 'text-[#b3b3b3] hover:text-white'
          }`}
        >
          Sign In
        </button>
      </div>

      <form onSubmit={handleSubmit} className="space-y-3">
        <div>
          <label className="block text-[11px] font-bold uppercase tracking-wider text-[#b3b3b3] mb-1">
            {mode === 'signup' ? 'Username' : 'Username or Email'}
          </label>
          <input
            type="text"
            required
            minLength={2}
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            placeholder={mode === 'signup' ? 'armaan_studio' : 'username or email'}
            className="w-full bg-[#1f1f1f] text-white placeholder-[#8a8a8a] text-sm rounded-lg px-3.5 py-2.5 velt-input-inset focus:outline-none focus:ring-1 focus:ring-[#1ed760]"
          />
        </div>

        {mode === 'signup' && (
          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wider text-[#b3b3b3] mb-1">
              Email
            </label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="w-full bg-[#1f1f1f] text-white placeholder-[#8a8a8a] text-sm rounded-lg px-3.5 py-2.5 velt-input-inset focus:outline-none focus:ring-1 focus:ring-[#1ed760]"
            />
          </div>
        )}

        <div>
          <label className="block text-[11px] font-bold uppercase tracking-wider text-[#b3b3b3] mb-1">
            Password
          </label>
          <input
            type="password"
            required
            minLength={6}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="At least 6 characters"
            className="w-full bg-[#1f1f1f] text-white placeholder-[#8a8a8a] text-sm rounded-lg px-3.5 py-2.5 velt-input-inset focus:outline-none focus:ring-1 focus:ring-[#1ed760]"
          />
        </div>

        <button
          type="submit"
          disabled={submitting}
          className="w-full rounded-full bg-[#1ed760] hover:bg-[#3be477] text-[#121212] py-2.5 velt-pill-label transition-colors cursor-pointer disabled:opacity-50"
        >
          {submitting
            ? mode === 'signup'
              ? 'Creating account...'
              : 'Signing in...'
            : mode === 'signup'
              ? 'Sign Up'
              : 'Sign In'}
        </button>
      </form>

      <div className="relative flex items-center py-1">
        <div className="flex-1 border-t border-white/[0.08]" />
        <span className="px-3 text-[10px] font-bold uppercase tracking-widest text-[#8a8a8a]">or</span>
        <div className="flex-1 border-t border-white/[0.08]" />
      </div>

      <button
        type="button"
        onClick={signIn}
        className="w-full rounded-full bg-[#1f1f1f] hover:bg-[#2a2a2a] text-white py-2.5 velt-pill-label border border-white/[0.08] transition-colors cursor-pointer"
      >
        Continue with Google
      </button>
    </div>
  );
}
