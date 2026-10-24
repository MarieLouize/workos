import { useState, type FormEvent } from 'react';
import { Link, Navigate, useSearchParams } from 'react-router-dom';
import { ArrowRight, LockKeyhole, Mail, Sparkles } from 'lucide-react';
import { useAuth } from '@/app/auth';
import { supabase, supabaseConfigured } from '@/lib/supabase/client';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { FormField } from '@/components/ui/form-field';
import { Input } from '@/components/ui/input';
import { InlineAlert } from '@/components/ui/inline-alert';
import { Separator } from '@/components/ui/separator';

type Mode = 'magic' | 'password';

function safeNext(value: string | null): string {
  return value && value.startsWith('/') && !value.startsWith('//') ? value : '/';
}

export function LoginPage() {
  const { session, loading } = useAuth();
  const [params] = useSearchParams();
  const next = safeNext(params.get('next'));
  const [mode, setMode] = useState<Mode>('magic');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  if (!loading && session) return <Navigate to={next} replace />;

  const redirectTo = `${window.location.origin}/auth/callback?next=${encodeURIComponent(next)}`;

  const sendMagicLink = async (event: FormEvent) => {
    event.preventDefault();
    if (!supabase) return;
    setBusy(true);
    setError(null);
    setMessage(null);
    const { error: otpError } = await supabase.auth.signInWithOtp({
      email,
      options: { emailRedirectTo: redirectTo },
    });
    setBusy(false);
    if (otpError) setError(otpError.message);
    else setMessage('Check your inbox for a sign-in link.');
  };

  const passwordAuth = async (intent: 'signin' | 'signup') => {
    if (!supabase) return;
    setBusy(true);
    setError(null);
    setMessage(null);
    const result =
      intent === 'signin'
        ? await supabase.auth.signInWithPassword({ email, password })
        : await supabase.auth.signUp({ email, password, options: { emailRedirectTo: redirectTo } });
    setBusy(false);
    if (result.error) {
      setError(result.error.message);
      return;
    }
    if (intent === 'signup' && !result.data.session) {
      setMessage('Account created. Check your email to confirm, then sign in.');
    }
  };

  const google = async () => {
    if (!supabase) return;
    setError(null);
    const { error: oauthError } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo },
    });
    if (oauthError) setError(oauthError.message);
  };

  return (
    <div className="grid min-h-[100dvh] bg-bg text-fg lg:grid-cols-[1.1fr_1fr]">
      <div className="hidden flex-col justify-between border-r border-border bg-surface/50 p-10 lg:flex">
        <div className="flex items-center gap-2">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-accent text-sm font-bold text-[var(--accent-contrast)]">
            W
          </span>
          <span className="text-sm font-semibold tracking-tight">WorkOS</span>
        </div>
        <div className="max-w-md">
          <h1 className="text-4xl font-semibold leading-tight tracking-tight">
            One career OS.
            <br />
            Jobs and publishing on the same context.
          </h1>
          <p className="mt-4 text-sm leading-6 text-muted">
            Configure your own job directions, seniority levels, sources, and scoring. Generate
            applications that cite evidence instead of inventing it.
          </p>
          <div className="mt-8 grid gap-3 text-sm">
            {[
              ['Hunt', 'Search profiles you control, with explainable matches.'],
              ['Studio', 'Resumes, letters, and answers grounded in your proof.'],
              ['Publish', 'Turn the same context into content and measure it.'],
            ].map(([title, body]) => (
              <div key={title} className="flex gap-3 rounded-card border border-border bg-surface p-4">
                <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-accent" aria-hidden />
                <div>
                  <div className="font-medium">{title}</div>
                  <div className="text-muted">{body}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
        <p className="text-xs text-muted">Multi-tenant by design. Every row is isolated by organization RLS.</p>
      </div>

      <div className="flex items-center justify-center p-5 sm:p-10">
        <div className="w-full max-w-sm">
          <div className="mb-6 lg:hidden">
            <span className="text-lg font-semibold">WorkOS</span>
          </div>
          <h2 className="text-2xl font-semibold tracking-tight">Sign in</h2>
          <p className="mt-1 text-sm text-muted">Use a magic link or your email and password.</p>

          {!supabaseConfigured ? (
            <InlineAlert tone="warning" title="Supabase is not configured" className="mt-5">
              Add <code>VITE_SUPABASE_URL</code> and <code>VITE_SUPABASE_ANON_KEY</code> to <code>.env</code>,
              then restart the dev server. See <code>.env.example</code>.
            </InlineAlert>
          ) : null}

          {error ? (
            <InlineAlert tone="danger" title="Sign-in failed" className="mt-5">
              {error}
            </InlineAlert>
          ) : null}
          {message ? (
            <InlineAlert tone="success" title="Almost there" className="mt-5">
              {message}
            </InlineAlert>
          ) : null}

          <div className="mt-5 flex rounded-input border border-border bg-surface-2 p-1 text-xs">
            <button
              type="button"
              onClick={() => setMode('magic')}
              className={`flex-1 rounded-md px-3 py-1.5 font-medium ${mode === 'magic' ? 'bg-surface text-fg' : 'text-muted'}`}
            >
              Magic link
            </button>
            <button
              type="button"
              onClick={() => setMode('password')}
              className={`flex-1 rounded-md px-3 py-1.5 font-medium ${mode === 'password' ? 'bg-surface text-fg' : 'text-muted'}`}
            >
              Password
            </button>
          </div>

          {mode === 'magic' ? (
            <form className="mt-4 space-y-3" onSubmit={sendMagicLink}>
              <FormField label="Email" htmlFor="email" required>
                <Input
                  id="email"
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  placeholder="you@example.com"
                />
              </FormField>
              <Button type="submit" variant="primary" className="w-full" loading={busy} disabled={!supabaseConfigured}>
                <Mail className="h-4 w-4" aria-hidden />
                Email me a link
              </Button>
            </form>
          ) : (
            <form
              className="mt-4 space-y-3"
              onSubmit={(event) => {
                event.preventDefault();
                void passwordAuth('signin');
              }}
            >
              <FormField label="Email" htmlFor="email-password" required>
                <Input
                  id="email-password"
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  placeholder="you@example.com"
                />
              </FormField>
              <FormField label="Password" htmlFor="password" required>
                <Input
                  id="password"
                  type="password"
                  autoComplete="current-password"
                  required
                  minLength={8}
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  placeholder="At least 8 characters"
                />
              </FormField>
              <Button type="submit" variant="primary" className="w-full" loading={busy} disabled={!supabaseConfigured}>
                <LockKeyhole className="h-4 w-4" aria-hidden />
                Sign in
              </Button>
              <Button
                type="button"
                variant="ghost"
                className="w-full"
                disabled={busy || !supabaseConfigured}
                onClick={() => void passwordAuth('signup')}
              >
                Create an account
                <ArrowRight className="h-4 w-4" aria-hidden />
              </Button>
            </form>
          )}

          <div className="my-5 flex items-center gap-3">
            <Separator />
            <span className="text-[11px] uppercase tracking-wider text-muted">or</span>
            <Separator />
          </div>

          <Button type="button" variant="secondary" className="w-full" onClick={() => void google()} disabled={!supabaseConfigured}>
            Continue with Google
          </Button>

          <Card className="mt-6 p-3 text-xs text-muted">
            By signing in you agree to keep demo data honest. WorkOS never submits applications or
            posts on your behalf without approval.
          </Card>

          <p className="mt-5 text-center text-xs text-muted">
            <Link to="/" className="underline-offset-4 hover:underline">
              Back to WorkOS
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
