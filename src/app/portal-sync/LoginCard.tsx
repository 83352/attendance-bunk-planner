'use client';

import { useRef, useState, type FormEvent } from 'react';
import { SHOW_DATA_CHECK } from '@/lib/data-check';
import { CheckIcon, CrossIcon } from '../icons';

/** Roll numbers look like 24261A05A1: 5 digits, a letter, 2 digits, then 2 letters or digits. */
const ROLL_NUMBER = /^\d{5}[A-Z]\d{2}[A-Z0-9]{2}$/;

type FieldErrors = { rollNumber?: string; password?: string };

const LABEL = 'text-[14px] font-bold leading-[1.2]';
// A field's focus mark is its lift onto the hard shadow (input-box), so the site-wide ring is left off: one mark, not two.
const INPUT = 'input-box focus-visible:outline-none!';
const FIELD_ERROR = 'text-[13px] font-medium leading-[1.35] text-error';

/**
 * Sign-in form. The password is sent through this app's server action to
 * CampX to get a sign-in token, and is never logged. It is kept while
 * "Keep me signed in" is ticked (the default), encrypted in their own browser (see
 * remember.ts), so dontbunk can sign them back in when CampX signs them out.
 */
export function LoginCard({ formAction, pending, error, timings, notice, canRemember = false }: { formAction: (formData: FormData) => void; pending: boolean; error: string | null; /** Call-by-call timings behind a slow or failed sync. */ timings?: { label: string; status: number | 'failed'; ms: number }[]; /** e.g. "You're logged out" after Log out. */ notice?: string | null; /** Offer "Keep me signed in". */ canRemember?: boolean }) {
  const [rollNumber, setRollNumber] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState<FieldErrors>({});
  const why = useRef<HTMLDialogElement>(null);

  // Our own inline errors instead of the browser's bubbles (the form is noValidate).
  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    const form = new FormData(event.currentTarget);
    const roll = String(form.get('rollNumber') ?? '').trim();
    const password = String(form.get('password') ?? '');
    const next: FieldErrors = {};
    if (!roll) next.rollNumber = 'Enter your roll number.';
    else if (!ROLL_NUMBER.test(roll)) next.rollNumber = 'Roll numbers are 10 characters, like 24261A05A1.';
    if (!password) next.password = 'Enter your CampX password.';
    setErrors(next);
    if (next.rollNumber || next.password) {
      event.preventDefault();
      // Take the student straight to the first thing to fix; its message is read out with the field.
      event.currentTarget.querySelector<HTMLInputElement>(next.rollNumber ? '#rollNumber' : '#password')?.focus();
    }
  };

  return (
    // Phones: one column. Wide screens (lg): the title on the left, the form on the right, their tops level.
    <section className="grid gap-5 pt-3 lg:grid-cols-[minmax(0,1fr)_440px] lg:gap-x-16 lg:gap-y-8 lg:pt-12">
      {notice && (
        // Its own row above both columns, so it never pushes the title out of line with the form.
        <p role="status" className="slip animate-enter flex items-start gap-2 px-3 py-2.5 text-[14px] leading-[1.4] lg:col-span-full lg:justify-self-start">
          <CheckIcon className="mt-0.5 text-present" />
          <span>{notice}</span>
        </p>
      )}

      <div>
        <h1 className="font-display text-h1-lg tracking-[.005em] phone:text-[46px] lg:text-[52px]">Can I bunk?</h1>
        <p className="mt-2.5 text-body text-muted lg:mt-3.5 lg:text-lead lg:leading-[1.5]">
          Sign in with your CampX roll number and password.{' '}
          {/* Inline in the sentence on phones; its own line beside the form on wide screens. The ::after makes the tap target 44px tall. */}
          <button type="button" onClick={() => why.current?.showModal()} className="btn-quiet relative inline min-h-0 [font-size:inherit] leading-[inherit] after:absolute after:-inset-x-1 after:-inset-y-[13px] after:content-[''] lg:block">
            Why does dontbunk need this?
          </button>
        </p>
      </div>

      <form action={formAction} onSubmit={onSubmit} noValidate className="slip grid gap-[18px] px-4 pt-[18px] pb-[22px] phone:px-6 phone:pt-[22px] phone:pb-[26px]">
        <div className="grid gap-1.5">
          <label htmlFor="rollNumber" className={LABEL}>Roll number</label>
          <span id="rollNumberHint" className="-mt-px font-mono text-meta font-medium leading-[1.2] text-muted">e.g. 24261A05A1</span>
          <input
            id="rollNumber"
            aria-describedby={errors.rollNumber ? 'rollNumberHint rollNumberError' : 'rollNumberHint'}
            aria-invalid={!!errors.rollNumber}
            name="rollNumber"
            required
            autoComplete="username"
            autoCapitalize="characters"
            spellCheck={false}
            value={rollNumber}
            onChange={(event) => {
              setRollNumber(event.target.value.toUpperCase());
              if (errors.rollNumber) setErrors((current) => ({ ...current, rollNumber: undefined }));
            }}
            // The form shows its own errors, so the browser's :user-invalid border stays off.
            data-managed-validation
            className={`${INPUT} ${errors.rollNumber ? 'input-error' : ''}`}
          />
          {errors.rollNumber && <span id="rollNumberError" className={FIELD_ERROR}>{errors.rollNumber}</span>}
        </div>
        <div className="grid gap-1.5">
          <label htmlFor="password" className={LABEL}>CampX password</label>
          <div className="relative">
            <input
              id="password"
              name="password"
              type={showPassword ? 'text' : 'password'}
              required
              autoComplete="current-password"
              aria-invalid={!!errors.password}
              aria-describedby={errors.password ? 'passwordError' : undefined}
              onChange={() => { if (errors.password) setErrors((current) => ({ ...current, password: undefined })); }}
              data-managed-validation
              className={`${INPUT} pr-[70px] ${errors.password ? 'input-error' : ''}`}
            />
            {/* Inside the field, 44px tall; one width for Show and Hide, so the word doesn't shift when it changes. */}
            <button
              type="button"
              onClick={() => setShowPassword((value) => !value)}
              aria-pressed={showPassword}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              className="absolute inset-y-0.5 right-0.5 min-w-[66px] cursor-pointer px-3.5 text-[13.5px] font-bold leading-none text-ink decoration-[1.5px] underline-offset-[3px] hover:underline focus-visible:outline-offset-[-5px]!"
            >
              {showPassword ? 'Hide' : 'Show'}
            </button>
          </div>
          {errors.password && <span id="passwordError" className={FIELD_ERROR}>{errors.password}</span>}
        </div>

        {canRemember && (
          <label className="flex cursor-pointer items-start gap-3">
            <input type="checkbox" name="remember" value="1" defaultChecked aria-describedby="rememberHint" className="check-box mt-px" />
            <span className="text-small leading-[1.45] text-pretty text-muted">
              <span className="mb-0.5 block text-[14.5px] font-bold leading-[1.3] text-ink">Keep me signed in</span>
              <span id="rememberHint" className="block">Keeps your password encrypted on this device to sign you back in. Untick on a shared computer.</span>
            </span>
          </label>
        )}

        {error && (
          <p role="alert" className="flex items-start gap-2 border border-error bg-error-tint px-3 py-2.5 text-[14px] leading-[1.4] text-ink">
            <CrossIcon className="mt-0.5 text-error" />
            <span>{error}</span>
          </p>
        )}
        {SHOW_DATA_CHECK && error && timings && timings.length > 0 && (
          <details className="-my-2 font-mono text-meta text-muted">
            <summary className="inline-flex min-h-11 items-center underline decoration-[1.5px] underline-offset-[3px]">What took the time</summary>
            <ul className="grid gap-0.5 pb-1">
              {timings.map((call, index) => (
                <li key={index}>{call.label.replace('/student-api/student-attendance/', '').replace('/student-api/', '')}: {call.status === 'failed' ? 'no answer' : call.status} · {(call.ms / 1000).toFixed(1)} s</li>
              ))}
            </ul>
          </details>
        )}

        <button type="submit" disabled={pending} className="btn-primary mt-1">
          {pending ? <>Signing in<i aria-hidden="true" className="inline-flex gap-1"><i className="dot-pulse" /><i className="dot-pulse" style={{ animationDelay: '.15s' }} /><i className="dot-pulse" style={{ animationDelay: '.3s' }} /></i></> : 'Sign in'}
        </button>
      </form>

      <dialog
        ref={why}
        aria-labelledby="why-title"
        onClick={(event) => { if (event.target === why.current) why.current?.close(); }}
        className="sheet frame m-auto max-h-[min(86dvh,760px)] w-[calc(100%-32px)] max-w-[560px] overflow-y-auto overscroll-contain p-0"
      >
        <div className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b border-rule bg-panel px-5 py-3">
          <h2 id="why-title" className="section-title text-[19px]">Why dontbunk needs your CampX password</h2>
          <button type="button" onClick={() => why.current?.close()} className="btn-secondary">Close</button>
        </div>
        <div className="grid gap-3 px-5 pt-4 pb-6 text-[15px] leading-[1.55] normal-nums">
          <p>CampX only shows your attendance to a signed-in student, so dontbunk signs in as you.</p>
          <p>Your password goes over HTTPS through dontbunk&rsquo;s server to CampX, only to get a sign-in token. It&rsquo;s never logged or saved in a database. The token stays in a cookie on this device; CampX ends it after about a day.</p>
          <p>With Keep me signed in ticked, your roll number and password are also kept here, encrypted with a key only dontbunk&rsquo;s server has. Anyone with both that cookie and the key could read your password, so untick it on a device that isn&rsquo;t yours.</p>
          <p>Log out revokes the token at CampX and clears everything dontbunk saved here.</p>
          <p className="text-muted">dontbunk isn&rsquo;t run by CampX or your college. Accounts with two-step verification (MFA) aren&rsquo;t supported yet.</p>
        </div>
      </dialog>
    </section>
  );
}
