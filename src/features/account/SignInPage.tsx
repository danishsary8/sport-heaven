import { CircleAlert, Eye, EyeOff, MapPin, Package, ShieldCheck, Star } from 'lucide-react';
import { useEffect, useId, useState, type FormEvent, type ReactNode } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router';
import { useAuth, type PhoneConfirmation } from '../../lib/auth';
import { useI18n } from '../../lib/i18n';
import { Button, PageTitle, Picture, Seo, cx } from '../../ui';
import { GoogleMark } from '../../ui/GoogleMark';
import { SIGN_IN_PHOTO } from '../../lib/siteImages';
import { toE164 } from './phone';

function friendly(e: unknown, t: ReturnType<typeof useI18n>['t']): string {
  const msg = e instanceof Error ? e.message : String(e);
  if (/invalid-verification-code|code-expired/.test(msg)) return t('signIn.err.code');
  if (/too-many-requests|quota/.test(msg)) return t('signIn.err.tooMany');
  if (/invalid-phone-number/.test(msg)) return t('signIn.err.phone');
  if (/popup-closed|cancelled-popup/.test(msg)) return t('signIn.err.popup');
  if (/billing-not-enabled|operation-not-allowed|admin-restricted|captcha-check-failed/.test(msg)) return t('signIn.err.phoneOff');
  if (/invalid-credential|wrong-password|user-not-found|invalid-login/.test(msg)) return t('signIn.err.wrong');
  if (/email-already-in-use/.test(msg)) return t('signIn.err.emailUsed');
  if (/weak-password/.test(msg)) return t('signIn.err.weak');
  if (/invalid-email/.test(msg)) return t('signIn.err.email');
  if (/account-exists-with-different-credential/.test(msg)) return t('signIn.err.otherMethod');
  if (/not set up/.test(msg)) return t('signIn.err.notSetUp');
  if (/network/.test(msg)) return t('signIn.err.network');
  return msg && !msg.startsWith('auth/') ? msg : t('common.error');
}

/** Phone (SMS) needs Firebase's paid plan; VITE_AUTH_PHONE=false hides the tab until it is on. */
const PHONE_ON = import.meta.env.VITE_AUTH_PHONE !== 'false';
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
type Tab = 'phone' | 'email';
type EmailMode = 'signin' | 'register' | 'reset';

export function SignInPage() {
  const { t } = useI18n();
  const { status, adapter } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const from = ((location.state as { from?: string } | null)?.from ?? '/account').startsWith('/') ? ((location.state as { from?: string } | null)?.from ?? '/account') : '/account';

  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [confirmation, setConfirmation] = useState<PhoneConfirmation | null>(null);
  const [busy, setBusy] = useState<'send' | 'confirm' | 'google' | 'facebook' | 'email' | null>(null);
  const [tab, setTab] = useState<Tab>(PHONE_ON ? 'phone' : 'email');
  const [mode, setMode] = useState<EmailMode>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [resetSentTo, setResetSentTo] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [signedIn, setSignedIn] = useState(false);

  useEffect(() => {
    if (signedIn && status === 'member') void navigate(from, { replace: true });
  }, [signedIn, status, from, navigate]);

  if (status === 'member' && !signedIn) return <Navigate to={from} replace />;

  const send = async (e: FormEvent) => {
    e.preventDefault();
    const e164 = toE164(phone);
    if (!e164) return setError(t('signIn.err.phone'));
    setError(null);
    setBusy('send');
    try {
      setConfirmation(await adapter.startPhone(e164, 'recaptcha'));
    } catch (err) {
      const message = friendly(err, t);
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
      setError(friendly(err, t));
    } finally {
      setBusy(null);
    }
  };

  const submitEmail = async (e: FormEvent) => {
    e.preventDefault();
    const addr = email.trim();
    if (!EMAIL_RE.test(addr)) return setError(t('signIn.err.email'));
    if (mode === 'register' && !name.trim()) return setError(t('signIn.err.name'));
    if (mode !== 'reset' && (mode === 'register' ? password.length < 8 : !password)) return setError(t(mode === 'register' ? 'signIn.err.weak' : 'signIn.err.wrong'));
    setError(null);
    setBusy('email');
    try {
      if (mode === 'reset') {
        await adapter.sendPasswordReset(addr);
        setResetSentTo(addr);
      } else {
        if (mode === 'register') await adapter.emailRegister(name.trim(), addr, password);
        else await adapter.emailSignIn(addr, password);
        setSignedIn(true);
      }
    } catch (err) {
      // Don't reveal whether an account exists when resetting.
      if (mode === 'reset' && /user-not-found/.test(err instanceof Error ? err.message : '')) setResetSentTo(addr);
      else setError(friendly(err, t));
    } finally {
      setBusy(null);
    }
  };

  const goMode = (m: EmailMode) => {
    setMode(m);
    setError(null);
    setResetSentTo(null);
    setPassword('');
  };

  const social = async (which: 'google' | 'facebook') => {
    setError(null);
    setBusy(which);
    try {
      if (which === 'facebook') await adapter.facebook?.();
      else await adapter.google();
      setSignedIn(true);
    } catch (err) {
      setError(friendly(err, t));
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="mx-auto grid max-w-[1320px] lg:min-h-[calc(100dvh-4rem)] lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)] lg:gap-14 lg:px-8 lg:py-8">
      <Seo title={t('signIn.title')} noindex />
      {/* Phones: the photo as a short banner above the form. */}
      <div aria-hidden className="relative mx-4 mt-4 h-40 overflow-hidden rounded-[14px] bg-obsidian sm:h-52 lg:hidden">
        <Picture src={SIGN_IN_PHOTO} alt="" sizes="100vw" width={1440} height={1920} className="absolute inset-0" imgClassName="object-[50%_30%]" />
        <div className="absolute inset-0 bg-[linear-gradient(to_top,rgb(14_17_19/0.55),transparent_60%)]" />
        <span className="flag-rule absolute bottom-4 left-4 block h-2.5 w-14" />
      </div>

      <section className="mx-auto flex w-full max-w-[420px] flex-col justify-center px-4 pb-16 pt-8 lg:px-0 lg:py-10">
        <PageTitle>{t('signIn.title')}</PageTitle>
        <p className="mt-3 text-[15px] leading-relaxed text-graphite">{t('signIn.body')}</p>

        {error && (
          <p role="alert" className="mt-6 flex gap-2.5 rounded-[10px] bg-vermilion/[0.07] px-3.5 py-3 text-[15px] font-medium text-vermilion">
            <CircleAlert className="mt-0.5 size-[18px] shrink-0" aria-hidden />
            {error}
          </p>
        )}

        {PHONE_ON && mode === 'signin' && (
          <div role="tablist" aria-label={t('signIn.title')} className="mt-7 grid grid-cols-2 border-b border-[#DEDAD0]">
            {(['phone', 'email'] as const).map((k) => (
              <button
                key={k}
                type="button"
                role="tab"
                aria-selected={tab === k}
                onClick={() => (setTab(k), setError(null))}
                className={cx('-mb-px border-b-2 pb-3 text-[16px] font-semibold transition-colors', tab === k ? 'border-obsidian text-obsidian' : 'border-transparent text-graphite hover:text-obsidian')}
              >
                {t(k === 'phone' ? 'signIn.tabPhone' : 'signIn.tabEmail')}
              </button>
            ))}
          </div>
        )}

        {tab === 'phone' && !confirmation && (
          <form onSubmit={send} noValidate className="mt-6 flex flex-col gap-5">
            <PhoneField value={phone} onChange={setPhone} invalid={!!error && error === t('signIn.err.phone')} />
            <Button type="submit" variant="primary" size="lg" block loading={busy === 'send'} className="rounded-[10px]">
              {t('signIn.send')}
            </Button>
          </form>
        )}
        {tab === 'phone' && confirmation && (
          <form onSubmit={confirm} noValidate className="mt-6 flex flex-col gap-5">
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
            <Button type="submit" variant="primary" size="lg" block loading={busy === 'confirm'} className="rounded-[10px]">
              {t('signIn.confirm')}
            </Button>
          </form>
        )}

        {tab === 'email' && (
          <form onSubmit={submitEmail} noValidate className="mt-6 flex flex-col gap-4">
            {mode !== 'signin' && (
              <div>
                <h2 className="text-xl font-semibold">{t(mode === 'register' ? 'signIn.registerTitle' : 'signIn.resetTitle')}</h2>
                {mode === 'reset' && <p className="mt-1 text-[15px] text-graphite">{t('signIn.resetBody')}</p>}
              </div>
            )}
            {mode === 'reset' && resetSentTo ? (
              <p role="status" className="rounded-[10px] bg-success/10 px-3.5 py-3 text-[15px]">
                {t('signIn.resetSent', { email: resetSentTo })}
              </p>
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
                {mode === 'signin' && (
                  <button type="button" onClick={() => goMode('reset')} className="-mt-1 self-end text-sm font-semibold text-vermilion underline-offset-4 hover:underline">
                    {t('signIn.forgot')}
                  </button>
                )}
                <Button type="submit" variant="primary" size="lg" block loading={busy === 'email'} className="rounded-[10px]">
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

        <div className="my-7 flex items-center gap-4 text-sm text-graphite">
          <span className="h-px flex-1 bg-[#DEDAD0]" />
          {t('signIn.or')}
          <span className="h-px flex-1 bg-[#DEDAD0]" />
        </div>
        <div className={cx('grid gap-3', adapter.facebook ? 'grid-cols-2' : 'grid-cols-1')}>
          <SocialButton onClick={() => void social('google')} busy={busy === 'google'} icon={<GoogleMark className="size-5" />} label={adapter.facebook ? t('signIn.googleShort') : t('signIn.google')} />
          {adapter.facebook && <SocialButton onClick={() => void social('facebook')} busy={busy === 'facebook'} icon={<FacebookMark className="size-5" />} label={t('signIn.facebook')} />}
        </div>

        {tab === 'email' && mode !== 'reset' && (
          <p className="mt-6 text-center text-[15px]">
            {t(mode === 'register' ? 'signIn.haveAccount' : 'signIn.newHere')}{' '}
            <button type="button" onClick={() => goMode(mode === 'register' ? 'signin' : 'register')} className="font-semibold underline underline-offset-4">
              {t(mode === 'register' ? 'signIn.emailSubmit' : 'signIn.register')}
            </button>
          </p>
        )}
        {tab === 'phone' && (
          <p className="mt-6 text-center text-[15px]">
            {t('signIn.newHere')}{' '}
            <button type="button" onClick={() => (setTab('email'), goMode('register'))} className="font-semibold underline underline-offset-4">
              {t('signIn.register')}
            </button>
          </p>
        )}

        {from === '/checkout' && (
          <Link to="/checkout" className="mt-6 block text-center font-semibold underline underline-offset-4">
            {t('signIn.guest')}
          </Link>
        )}
        <p className="mt-8 flex gap-2 text-sm leading-relaxed text-graphite">
          <ShieldCheck className="mt-0.5 size-4 shrink-0" aria-hidden />
          {t('signIn.why')}
        </p>
      </section>

      {/* Desktop: the photo, with what membership gives you. */}
      <div className="relative hidden overflow-hidden rounded-[18px] bg-obsidian lg:block">
        <Picture src={SIGN_IN_PHOTO} alt="" sizes="50vw" width={1440} height={1920} className="absolute inset-0" imgClassName="object-[50%_58%]" />
        <div aria-hidden className="absolute inset-0 bg-[linear-gradient(to_top,rgb(14_17_19/0.88)_0%,rgb(14_17_19/0.35)_45%,transparent_70%)]" />
        <div className="absolute inset-x-8 bottom-8 text-paper xl:inset-x-10 xl:bottom-10">
          <span aria-hidden className="flag-rule mb-5 block h-2.5 w-14" />
          <h2 className="max-w-[22ch] font-display text-[44px] font-bold leading-[0.95] xl:text-[52px]">{t('signIn.panelTitle')}</h2>
          <ul className="mt-6 grid gap-2.5 xl:grid-cols-3">
            {PERKS.map(({ key, Icon }) => (
              <li key={key} className="flex items-start gap-2.5 rounded-[12px] bg-paper/10 p-3 text-[14px] leading-snug backdrop-blur-md xl:flex-col">
                <Icon className="size-5 shrink-0 text-paper/85" aria-hidden />
                {t(key)}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}

const PERKS = [
  { key: 'signIn.perk.points', Icon: Star },
  { key: 'signIn.perk.addresses', Icon: MapPin },
  { key: 'signIn.perk.orders', Icon: Package },
] as const;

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
          'flex h-13 items-center overflow-hidden rounded-[10px] border bg-paper transition-[border-color,box-shadow] focus-within:border-obsidian focus-within:shadow-[0_0_0_3px_rgb(14_17_19/0.08)]',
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
  'flex h-13 items-center overflow-hidden rounded-[10px] border border-[#C9C5BB] bg-paper transition-[border-color,box-shadow] hover:border-[#A29E94] focus-within:border-obsidian focus-within:shadow-[0_0_0_3px_rgb(14_17_19/0.08)]';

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

function PasswordInput({ label, value, onChange, autoComplete, hint }: { label: string; value: string; onChange(v: string): void; autoComplete: string; hint?: string }) {
  const { t } = useI18n();
  const id = useId();
  const [show, setShow] = useState(false);
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-sm font-semibold">
        {label}
      </label>
      <div className={INPUT_BOX}>
        <input
          id={id}
          type={show ? 'text' : 'password'}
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
      {hint && <p className="text-sm text-graphite">{hint}</p>}
    </div>
  );
}

function SocialButton({ onClick, busy, icon, label }: { onClick(): void; busy: boolean; icon: ReactNode; label: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={busy}
      aria-busy={busy || undefined}
      className="inline-flex h-13 w-full items-center justify-center gap-3 rounded-[10px] border border-[#D6D2C8] bg-white text-base font-semibold text-[#1F1F1F] shadow-[0_1px_2px_rgb(14_17_19/0.05)] transition-[border-color,box-shadow] hover:border-[#A29E94] hover:shadow-[0_6px_16px_-10px_rgb(14_17_19/0.35)] disabled:opacity-60"
    >
      {busy ? <span aria-hidden className="size-5 animate-spin rounded-full border-2 border-current border-r-transparent" /> : icon}
      {label}
    </button>
  );
}

function FacebookMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden className={className}>
      <path fill="#1877F2" d="M24 12.07C24 5.4 18.63 0 12 0S0 5.4 0 12.07C0 18.1 4.39 23.1 10.13 24v-8.44H7.08v-3.49h3.05V9.41c0-3.02 1.79-4.69 4.53-4.69 1.31 0 2.68.24 2.68.24v2.97h-1.51c-1.49 0-1.95.93-1.95 1.89v2.25h3.33l-.53 3.49h-2.8V24C19.61 23.1 24 18.1 24 12.07Z" />
      <path fill="#fff" d="m16.67 15.56.53-3.49h-3.33V9.82c0-.96.46-1.89 1.95-1.89h1.51V4.96s-1.37-.24-2.68-.24c-2.74 0-4.53 1.67-4.53 4.69v2.66H7.08v3.49h3.05V24a12.2 12.2 0 0 0 3.74 0v-8.44h2.8Z" />
    </svg>
  );
}
