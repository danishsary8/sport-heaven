import { ArrowLeft, Check, CircleAlert, Eye, EyeOff, MailCheck, ShieldCheck } from 'lucide-react';
import { useCallback, useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from 'react-router';
import { useAuth, type PhoneConfirmation } from '../../lib/auth';
import { useI18n } from '../../lib/i18n';
import { Button, Picture, Seo, cx } from '../../ui';
import { Wordmark } from '../shell/Wordmark';
import { GoogleMark } from '../../ui/GoogleMark';
import { SIGN_IN_PHOTO } from '../../lib/siteImages';
import { toE164 } from './phone';
import { Turnstile } from '../../lib/turnstile';
import { REGISTRATION_BLOCKED, TURNSTILE_ON, verifyHuman } from '../../lib/turnstile.helpers';
import { friendly } from './SignInPage.helpers';

/** Counts down from `seconds` after `start()`; used to space out "resend" taps. */
function useCooldown(seconds: number): [number, () => void] {
  const [left, setLeft] = useState(0);
  useEffect(() => {
    if (left <= 0) return;
    const id = window.setTimeout(() => setLeft((n) => n - 1), 1000);
    return () => window.clearTimeout(id);
  }, [left]);
  return [left, useCallback(() => setLeft(seconds), [seconds])];
}

const RESEND_SECONDS = 60;

/** Phone (SMS) needs Firebase's paid plan; VITE_AUTH_PHONE=false hides the tab until it is on. */
const PHONE_ON = import.meta.env.VITE_AUTH_PHONE !== 'false';
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
type Tab = 'phone' | 'email';
type EmailMode = 'signin' | 'register' | 'reset';
const modeFrom = (v: string | null): EmailMode => (v === 'register' || v === 'reset' ? v : 'signin');

export function SignInPage() {
  const { t, lang } = useI18n();
  const { status, adapter, sessionThrottled } = useAuth();
  const [params] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  const from = ((location.state as { from?: string } | null)?.from ?? '/account').startsWith('/') ? ((location.state as { from?: string } | null)?.from ?? '/account') : '/account';

  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [confirmation, setConfirmation] = useState<PhoneConfirmation | null>(null);
  const [busy, setBusy] = useState<'send' | 'confirm' | 'google' | 'email' | 'resend' | null>(null);
  const [tab, setTab] = useState<Tab>('email');
  const tabId = useId();
  const [mode, setMode] = useState<EmailMode>(() => modeFrom(params.get('mode')));
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPw, setConfirmPw] = useState('');
  const [verifyFor, setVerifyFor] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  // The check runs as soon as the widget is solved, so a button never waits for it: Google's popup
  // must open straight from the tap, or browsers block it.
  const humanCheck = useRef<Promise<void> | null>(null);
  const [signupUnavailable, setSignupUnavailable] = useState(false);
  const [deliveryFailed, setDeliveryFailed] = useState(false);
  const registrationBlocked = mode === 'register' && (REGISTRATION_BLOCKED || signupUnavailable);
  const [humanOk, setHumanOk] = useState(false);
  const onHuman = useCallback((token: string | null) => {
    setHumanOk(false);
    setSignupUnavailable(false);
    if (!token) {
      humanCheck.current = null;
      return;
    }
    const check = verifyHuman(token);
    humanCheck.current = check;
    check.then(
      () => {
        if (humanCheck.current === check) setHumanOk(true);
      },
      (err: unknown) => {
        if (humanCheck.current === check && err instanceof Error && err.message === 'human-check-unavailable') {
          setSignupUnavailable(true);
        }
      },
    );
  }, []);
  const [humanReset, setHumanReset] = useState(0);
  const [cooldown, startCooldown] = useCooldown(RESEND_SECONDS);
  const [name, setName] = useState('');
  const [resetSentTo, setResetSentTo] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [signedIn, setSignedIn] = useState(false);

  useEffect(() => {
    if (signedIn && status === 'member') void navigate(from, { replace: true });
  }, [signedIn, status, from, navigate]);

  // Stay on the page while an account is being created and while the "check your email" step shows.
  if (status === 'member' && !signedIn && !verifyFor && busy !== 'email') return <Navigate to={from} replace />;

  /** Waits for the Cloudflare check (when on), then runs `action`; a token works once, so a fresh one is asked for afterwards. */
  const withHuman = async (action: () => Promise<void>, existingOnly = false) => {
    try {
      if (TURNSTILE_ON) {
        if (!humanCheck.current) throw new Error('human-check-missing');
        try {
          await humanCheck.current;
        } catch (err) {
          if (!existingOnly || !(err instanceof Error) || err.message !== 'human-check-unavailable') throw err;
        }
      }
      await action();
    } finally {
      if (TURNSTILE_ON) setHumanReset((n) => n + 1);
    }
  };

  const send = async (e: FormEvent) => {
    e.preventDefault();
    const e164 = toE164(phone);
    if (!e164) return setError(t('signIn.err.phone'));
    setError(null);
    setBusy('send');
    try {
      await withHuman(async () => setConfirmation(await adapter.startPhone(e164, 'recaptcha')));
      startCooldown();
    } catch (err) {
      const message = friendly(err, t, 'phone');
      setError(message);
      // SMS is off on the server: send people straight to a way that works.
      if (message === t('signIn.err.phoneOff')) setTab('email');
    } finally {
      setBusy(null);
    }
  };

  const confirm = async (e: FormEvent) => {
    e.preventDefault();
    if (!confirmation) return;
    if (!/^\d{6}$/.test(code.trim())) return setError(t('signIn.err.code'));
    setError(null);
    setBusy('confirm');
    try {
      await confirmation.confirm(code.trim());
      setSignedIn(true);
    } catch (err) {
      setError(friendly(err, t, 'phone'));
    } finally {
      setBusy(null);
    }
  };

  const submitEmail = async (e: FormEvent) => {
    e.preventDefault();
    if (registrationBlocked) return;
    const addr = email.trim();
    if (!EMAIL_RE.test(addr)) return setError(t('signIn.err.email'));
    if (mode === 'register' && !name.trim()) return setError(t('signIn.err.name'));
    if (mode === 'signin' && !password) return setError(t('signIn.err.missingPassword'));
    if (mode === 'register' && password.length < 8) return setError(t('signIn.err.weak'));
    if (mode === 'register' && password !== confirmPw) return setError(t('signIn.err.match'));
    setError(null);
    setNotice(null);
    setBusy('email');
    try {
      await withHuman(async () => {
        if (mode === 'reset') {
          try {
            await adapter.sendPasswordReset(addr);
          } catch (err) {
            // Don't reveal whether an account exists when resetting.
            if (!/user-not-found/.test(err instanceof Error ? err.message : '')) throw err;
          }
          setResetSentTo(addr);
          startCooldown();
        } else if (mode === 'register') {
          const { verificationSent } = await adapter.emailRegister(name.trim(), addr, password);
          setVerifyFor(addr);
          setDeliveryFailed(!verificationSent);
          if (verificationSent) startCooldown();
        } else {
          await adapter.emailSignIn(addr, password);
          setSignedIn(true);
        }
      }, mode === 'signin');
    } catch (err) {
      setError(friendly(err, t, 'email'));
    } finally {
      setBusy(null);
    }
  };

  /** "Resend" for the verification email, the reset link or the SMS code. */
  const resend = async (what: 'verify' | 'reset' | 'code') => {
    if (cooldown > 0) return;
    setError(null);
    setNotice(null);
    setBusy('resend');
    try {
      if (what === 'verify') {
        await adapter.resendVerification();
        setDeliveryFailed(false);
      } else
        await withHuman(async () => {
          if (what === 'reset' && resetSentTo) {
            await adapter.sendPasswordReset(resetSentTo).catch((err: unknown) => {
              if (!/user-not-found/.test(err instanceof Error ? err.message : '')) throw err;
            });
          } else if (what === 'code') {
            const e164 = toE164(phone);
            if (!e164) throw new Error('auth/invalid-phone-number');
            setConfirmation(await adapter.startPhone(e164, 'recaptcha'));
            setCode('');
          }
        });
      startCooldown();
      setNotice(t('signIn.resent'));
    } catch (err) {
      setError(friendly(err, t, what === 'code' ? 'phone' : 'email'));
    } finally {
      setBusy(null);
    }
  };

  const goMode = (m: EmailMode) => {
    setMode(m);
    setError(null);
    setNotice(null);
    setResetSentTo(null);
    setPassword('');
    setConfirmPw('');
  };

  const signInWithGoogle = async () => {
    setError(null);
    // No waiting before the popup (see onHuman): the check must already have passed.
    if (registrationBlocked) return setError(t('signIn.err.unavailable'));
    if (TURNSTILE_ON && !humanOk && !signupUnavailable) return setError(t('signIn.err.human'));
    setBusy('google');
    try {
      await adapter.google();
      setSignedIn(true);
    } catch (err) {
      setError(friendly(err, t, 'google'));
    } finally {
      setBusy(null);
      if (TURNSTILE_ON) setHumanReset((n) => n + 1);
    }
  };

  return (
    <main className="grid min-h-dvh bg-paper lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
      <Seo title={t('signIn.title')} noindex />
      <section aria-labelledby="sign-in-heading" className="flex min-w-0 flex-col px-5 pb-[max(2rem,env(safe-area-inset-bottom))] pt-[max(1rem,env(safe-area-inset-top))] sm:px-8 lg:min-h-dvh lg:px-12 lg:pt-7">
        <div className="grid grid-cols-[2.75rem_1fr_2.75rem] items-center justify-items-center">
          <button
            type="button"
            onClick={() => (location.key !== 'default' && window.history.state?.idx > 0 ? void navigate(-1) : void navigate('/'))}
            aria-label={t('signIn.backToShop')}
            className="grid size-11 place-items-center justify-self-start rounded-full text-obsidian transition-colors hover:bg-stone active:bg-stone"
          >
            <ArrowLeft className="size-6" aria-hidden />
          </button>
          <Wordmark />
        </div>

        <div className="mx-auto flex w-full max-w-[460px] flex-1 flex-col justify-center pt-7 sm:py-10 lg:py-8">
        <h1 id="sign-in-heading" className="text-balance font-sans text-[clamp(1.75rem,5vw,2.625rem)] font-bold leading-tight tracking-[-0.025em] text-obsidian">
          {verifyFor ? t(deliveryFailed ? 'signIn.deliveryTitle' : 'signIn.verifyTitle') : mode === 'register' ? t('signIn.registerTitle') : mode === 'reset' ? t('signIn.resetTitle') : t('signIn.welcome')}
        </h1>
        <p role={deliveryFailed ? 'alert' : undefined} className="mt-2 max-w-[42ch] text-[15px] leading-relaxed text-graphite sm:text-base">{verifyFor ? t(deliveryFailed ? 'signIn.deliveryFailed' : 'signIn.verifyBody', { email: verifyFor }) : mode === 'reset' ? t('signIn.resetBody') : mode === 'register' ? t('signIn.registerBody') : t('signIn.welcomeBody')}</p>

        {registrationBlocked && !verifyFor && <p role="alert">{t('signIn.err.unavailable')}</p>}
        {sessionThrottled && <p role="status">{t('signIn.err.sessionThrottled')}</p>}
        {error && (
          <p role="alert" className="mt-6 flex gap-2.5 rounded-[10px] bg-vermilion/[0.07] px-3.5 py-3 text-[15px] font-medium text-vermilion">
            <CircleAlert className="mt-0.5 size-[18px] shrink-0" aria-hidden />
            {error}
          </p>
        )}
        {notice && !error && (
          <p role="status" className="mt-6 flex gap-2.5 rounded-[10px] bg-success/10 px-3.5 py-3 text-[15px] font-medium">
            <Check className="mt-0.5 size-[18px] shrink-0 text-success" aria-hidden />
            {notice}
          </p>
        )}

        {verifyFor && (
          <div className="mt-6 flex flex-col gap-4">
            <div className="flex items-start gap-3 rounded-[10px] border border-stone bg-chalk px-4 py-3.5">
              <MailCheck className="mt-0.5 size-5 shrink-0 text-obsidian" aria-hidden />
              <p className="text-[15px] leading-relaxed text-graphite">{t('signIn.spamTip')}</p>
            </div>
            <Button type="button" variant="primary" size="lg" block onClick={() => setSignedIn(true)} className="h-12 rounded-[6px] text-[16px] font-bold uppercase tracking-[0.04em]">
              {t('signIn.continue')}
            </Button>
            <ResendButton label={t('signIn.resendEmail')} left={cooldown} busy={busy === 'resend'} onClick={() => void resend('verify')} />
          </div>
        )}

        {!verifyFor && PHONE_ON && mode === 'signin' && (
          <div role="tablist" aria-label={t('signIn.title')} className="mt-5 grid grid-cols-2 rounded-lg border border-stone bg-chalk p-1">
            {(['email', 'phone'] as const).map((k) => (
              <button
                key={k}
                type="button"
                role="tab"
                id={`${tabId}-${k}`}
                aria-controls={`${tabId}-${k}-panel`}
                aria-selected={tab === k}
                tabIndex={tab === k ? 0 : -1}
                onClick={() => (setTab(k), setError(null))}
                onKeyDown={(event) => {
                  if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
                  event.preventDefault();
                  const next = event.key === 'Home' ? 'email' : event.key === 'End' ? 'phone' : k === 'email' ? 'phone' : 'email';
                  setTab(next);
                  setError(null);
                  document.getElementById(`${tabId}-${next}`)?.focus();
                }}
                className={cx('min-h-11 rounded-md px-2 text-sm font-semibold transition-colors', tab === k ? 'bg-obsidian text-white' : 'text-graphite hover:bg-stone hover:text-obsidian')}
              >
                {t(k === 'phone' ? 'signIn.tabPhone' : 'signIn.tabEmail')}
              </button>
            ))}
          </div>
        )}
        {PHONE_ON && mode === 'signin' && (['email', 'phone'] as const).filter((k) => k !== tab).map((k) => (
          <div key={k} id={`${tabId}-${k}-panel`} role="tabpanel" aria-labelledby={`${tabId}-${k}`} hidden />
        ))}

        <div hidden={!!verifyFor} id={`${tabId}-${tab}-panel`} role={PHONE_ON && mode === 'signin' ? 'tabpanel' : undefined} aria-labelledby={PHONE_ON && mode === 'signin' ? `${tabId}-${tab}` : undefined}>
        {tab === 'phone' && !confirmation && (
          <form onSubmit={send} noValidate className="mt-6 flex flex-col gap-4">
            <PhoneField value={phone} onChange={setPhone} invalid={!!error && error === t('signIn.err.phone')} />
            <Turnstile onToken={onHuman} resetKey={humanReset} lang={lang} />
            <Button type="submit" variant="primary" size="lg" block loading={busy === 'send'} className="h-12 rounded-[6px] text-[16px] font-bold uppercase tracking-[0.04em]">
              {t('signIn.send')}
            </Button>
          </form>
        )}
        {tab === 'phone' && confirmation && (
          <form onSubmit={confirm} noValidate className="mt-6 flex flex-col gap-4">
            <div className="flex items-center justify-between gap-3 rounded-[10px] bg-stone/70 px-3.5 py-3">
              <p className="text-[15px]">{t('signIn.sent', { phone: toE164(phone) ?? phone })}</p>
              <button
                type="button"
                className="shrink-0 text-sm font-semibold underline underline-offset-4"
                onClick={() => {
                  setConfirmation(null);
                  setCode('');
                  setError(null);
                }}
              >
                {t('signIn.changePhone')}
              </button>
            </div>
            <CodeField value={code} onChange={setCode} />
            <Button type="submit" variant="primary" size="lg" block loading={busy === 'confirm'} className="h-12 rounded-[6px] text-[16px] font-bold uppercase tracking-[0.04em]">
              {t('signIn.confirm')}
            </Button>
            <Turnstile onToken={onHuman} resetKey={humanReset} lang={lang} />
            <ResendButton label={t('signIn.resendCode')} left={cooldown} busy={busy === 'resend'} onClick={() => void resend('code')} />
          </form>
        )}

        {tab === 'email' && (
          <form onSubmit={submitEmail} noValidate className="mt-6 flex flex-col gap-4">
            {mode === 'reset' && resetSentTo ? (
              <>
                <p role="status" className="rounded-[10px] bg-success/10 px-3.5 py-3 text-[15px]">
                  {t('signIn.resetSent', { email: resetSentTo })}
                </p>
                <p className="text-sm text-graphite">{t('signIn.spamTip')}</p>
                <Turnstile onToken={onHuman} resetKey={humanReset} lang={lang} />
                <ResendButton label={t('signIn.resendLink')} left={cooldown} busy={busy === 'resend'} onClick={() => void resend('reset')} />
              </>
            ) : (
              <>
                {mode === 'register' && <TextInput label={t('signIn.name')} value={name} onChange={setName} autoComplete="name" />}
                <TextInput label={t('signIn.email')} value={email} onChange={setEmail} type="email" autoComplete="email" inputMode="email" />
                {mode !== 'reset' && (
                  <PasswordInput
                    label={t('signIn.password')}
                    value={password}
                    onChange={setPassword}
                    autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
                    hint={mode === 'register' ? t('signIn.passwordHint') : undefined}
                  />
                )}
                {mode === 'register' && (
                  <PasswordInput
                    label={t('signIn.confirmPassword')}
                    value={confirmPw}
                    onChange={setConfirmPw}
                    autoComplete="new-password"
                    invalid={confirmPw.length > 0 && confirmPw !== password}
                    hint={confirmPw.length === 0 ? undefined : confirmPw === password ? t('signIn.matchOk') : t('signIn.err.match')}
                  />
                )}
                {mode === 'signin' && (
                  <button type="button" onClick={() => goMode('reset')} className="-my-2.5 inline-flex min-h-11 items-center self-end text-sm font-semibold text-obsidian underline decoration-stone underline-offset-4 hover:decoration-current">
                    {t('signIn.forgot')}
                  </button>
                )}
                <Turnstile onToken={onHuman} resetKey={humanReset} lang={lang} />
                <Button type="submit" variant="primary" size="lg" block disabled={registrationBlocked} loading={busy === 'email'} className="h-12 rounded-[6px] text-[16px] font-bold uppercase tracking-[0.04em]">
                  {t(mode === 'register' ? 'signIn.register' : mode === 'reset' ? 'signIn.resetSend' : 'signIn.emailSubmit')}
                </Button>
              </>
            )}
            {mode !== 'signin' && (
              <button type="button" onClick={() => goMode('signin')} className="self-center text-sm font-semibold underline underline-offset-4">
                {t('signIn.back')}
              </button>
            )}
          </form>
        )}
        <div id="recaptcha" />
        </div>

        {mode !== 'reset' && !verifyFor && (
          <>
            <div className="my-4 flex items-center gap-3 text-xs font-medium uppercase tracking-widest text-graphite" aria-hidden>
              <span className="h-px flex-1 bg-stone" />
              {t('signIn.or')}
              <span className="h-px flex-1 bg-stone" />
            </div>
            <button type="button" onClick={() => void signInWithGoogle()} disabled={busy !== null || registrationBlocked} aria-busy={busy === 'google' || undefined}
              className="grid min-h-[50px] w-full grid-cols-[1.5rem_1fr_1.5rem] items-center gap-3 rounded-lg border border-graphite/45 bg-white px-4 py-2 text-sm font-semibold text-obsidian shadow-sm transition-colors hover:bg-chalk active:bg-stone disabled:opacity-60 sm:text-base">
              {busy === 'google' ? <span aria-hidden className="mx-auto size-5 animate-spin rounded-full border-2 border-current border-r-transparent motion-reduce:animate-none" /> : <GoogleMark className="mx-auto size-5" />}
              <span>{t('signIn.google')}</span>
            </button>
          </>
        )}

        {tab === 'email' && mode !== 'reset' && !verifyFor && (
          <p className="mt-5 text-center text-[15px]">
            {t(mode === 'register' ? 'signIn.haveAccount' : 'signIn.newHere')}{' '}
            <button type="button" onClick={() => goMode(mode === 'register' ? 'signin' : 'register')} className="font-semibold underline underline-offset-4">
              {t(mode === 'register' ? 'signIn.emailSubmit' : 'signIn.registerLink')}
            </button>
          </p>
        )}
        {tab === 'phone' && !verifyFor && (
          <p className="mt-5 text-center text-[15px]">
            {t('signIn.newHere')}{' '}
            <button type="button" onClick={() => (setTab('email'), goMode('register'))} className="font-semibold underline underline-offset-4">
              {t('signIn.registerLink')}
            </button>
          </p>
        )}

        {from === '/checkout' && (
          <Link to="/checkout" className="mt-3 block text-center font-semibold underline underline-offset-4">
            {t('signIn.guest')}
          </Link>
        )}
        </div>
        {tab === 'phone' && <p className="mx-auto mt-4 flex max-w-[460px] items-start gap-2 text-xs leading-relaxed text-graphite">
          <ShieldCheck className="mt-0.5 size-3.5 shrink-0" aria-hidden />
          {t('signIn.why')}
        </p>}
      </section>

      {/* Desktop: the photo fills the right half, edge to edge. */}
      <div aria-hidden className="sticky top-0 hidden h-dvh overflow-hidden bg-obsidian lg:block">
        <Picture src={SIGN_IN_PHOTO} alt="" sizes="50vw" width={1440} height={1920} className="absolute inset-0" imgClassName="object-[50%_58%]" />
        <div className="absolute inset-0 bg-[linear-gradient(to_top,rgb(14_17_19/0.55)_0%,transparent_35%)]" />
        <div className="absolute inset-x-10 bottom-9 text-paper">
          <span className="flag-rule mb-4 block h-2 w-12" />
          <p className="max-w-[20ch] font-display text-[40px] font-bold leading-[0.95]">{t('signIn.panelTitle')}</p>
        </div>
      </div>
    </main>
  );
}


/** Phone number with the +855 country code shown as a fixed prefix (typing it, or a leading 0, still works). */
function PhoneField({ value, onChange, invalid }: { value: string; onChange(v: string): void; invalid: boolean }) {
  const { t } = useI18n();
  const id = useId();
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-sm font-semibold">
        {t('co.phone')}
      </label>
      <div
        className={cx(
          'flex h-12 items-center overflow-hidden rounded-[6px] border bg-paper transition-[border-color,box-shadow] focus-within:border-obsidian focus-within:shadow-[0_0_0_3px_rgb(14_17_19/0.08)]',
          invalid ? 'border-vermilion' : 'border-[#C9C5BB] hover:border-[#A29E94]',
        )}
      >
        <span aria-hidden className="flex h-full items-center gap-2 border-r border-[#E2DED5] bg-chalk px-3.5 text-[15px] font-semibold">
          <span className="flag-rule block h-3.5 w-5 rounded-[2px]" />
          +855
        </span>
        <input
          id={id}
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          maxLength={20}
          placeholder="12 345 678"
          aria-invalid={invalid || undefined}
          aria-describedby={`${id}-hint`}
          className="h-full min-w-0 flex-1 bg-transparent px-3.5 text-[17px] tracking-[0.02em] outline-none placeholder:text-graphite/60"
        />
      </div>
      <p id={`${id}-hint`} className="text-sm text-graphite">
        {t('signIn.phoneHint')}
      </p>
    </div>
  );
}

/** Six boxes over one real input, so paste, SMS autofill and screen readers all see a normal field. */
function CodeField({ value, onChange }: { value: string; onChange(v: string): void }) {
  const { t } = useI18n();
  const id = useId();
  const [focused, setFocused] = useState(false);
  const active = Math.min(value.length, 5);
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-sm font-semibold">
        {t('signIn.code')}
      </label>
      <div className="relative">
        <div aria-hidden className="grid grid-cols-6 gap-2">
          {Array.from({ length: 6 }, (_, i) => (
            <span
              key={i}
              data-active={focused && i === active}
              className={cx(
                'otp-cell grid h-14 place-items-center rounded-[10px] border bg-paper font-display text-[28px] font-bold transition-[border-color,box-shadow]',
                value[i] ? 'border-obsidian' : 'border-[#C9C5BB]',
              )}
            >
              {value[i] ?? (focused && i === active ? <span className="otp-caret block h-6 w-0.5 bg-obsidian" /> : null)}
            </span>
          ))}
        </div>
        <input
          id={id}
          inputMode="numeric"
          autoComplete="one-time-code"
          value={value}
          onChange={(e) => onChange(e.target.value.replace(/\D/g, '').slice(0, 6))}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          maxLength={6}
          autoFocus
          className="absolute inset-0 h-full w-full cursor-text bg-transparent text-transparent caret-transparent opacity-0 outline-none selection:bg-transparent"
        />
      </div>
    </div>
  );
}

const INPUT_BOX =
  'flex h-12 items-center overflow-hidden rounded-[6px] border border-[#C9C5BB] bg-paper transition-[border-color,box-shadow] hover:border-[#A29E94] focus-within:border-obsidian focus-within:shadow-[0_0_0_3px_rgb(14_17_19/0.08)]';

function TextInput({ label, value, onChange, type = 'text', autoComplete, inputMode }: { label: string; value: string; onChange(v: string): void; type?: string; autoComplete?: string; inputMode?: 'email' | 'text' }) {
  const id = useId();
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-sm font-semibold">
        {label}
      </label>
      <div className={INPUT_BOX}>
        <input id={id} type={type} value={value} onChange={(e) => onChange(e.target.value)} autoComplete={autoComplete} inputMode={inputMode} maxLength={120} className="h-full min-w-0 flex-1 bg-transparent px-3.5 text-[17px] outline-none" />
      </div>
    </div>
  );
}

function PasswordInput({ label, value, onChange, autoComplete, hint, invalid }: { label: string; value: string; onChange(v: string): void; autoComplete: string; hint?: string; invalid?: boolean }) {
  const { t } = useI18n();
  const id = useId();
  const [show, setShow] = useState(false);
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-sm font-semibold">
        {label}
      </label>
      <div className={cx(INPUT_BOX, invalid && 'border-vermilion hover:border-vermilion')}>
        <input
          id={id}
          type={show ? 'text' : 'password'}
          aria-invalid={invalid || undefined}
          aria-describedby={hint ? `${id}-hint` : undefined}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          autoComplete={autoComplete}
          maxLength={100}
          className="h-full min-w-0 flex-1 bg-transparent px-3.5 text-[17px] outline-none"
        />
        <button type="button" onClick={() => setShow(!show)} aria-label={t(show ? 'signIn.hidePassword' : 'signIn.showPassword')} aria-pressed={show} className="grid h-full w-12 place-items-center text-graphite hover:text-obsidian">
          {show ? <EyeOff aria-hidden className="size-5" /> : <Eye aria-hidden className="size-5" />}
        </button>
      </div>
      {hint && (
        <p id={`${id}-hint`} className={cx('text-sm', invalid ? 'text-vermilion' : 'text-graphite')}>
          {hint}
        </p>
      )}
    </div>
  );
}

/** A quiet "resend" link that counts down so people don't tap it ten times. */
function ResendButton({ label, left, busy, onClick }: { label: string; left: number; busy: boolean; onClick(): void }) {
  const { t } = useI18n();
  const waiting = left > 0;
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={waiting || busy}
      aria-live="polite"
      className="inline-flex min-h-11 items-center justify-center self-center text-sm font-semibold text-obsidian underline underline-offset-4 disabled:cursor-not-allowed disabled:text-graphite disabled:no-underline"
    >
      {busy ? <span aria-hidden className="mr-2 size-4 animate-spin rounded-full border-2 border-current border-r-transparent motion-reduce:animate-none" /> : null}
      {waiting ? t('signIn.resendIn', { s: left }) : label}
    </button>
  );
}
