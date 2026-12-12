"use client";

import { useId, useState, type InputHTMLAttributes, type ReactNode } from "react";
import { Eye, EyeOff, Loader2, type LucideIcon } from "lucide-react";

type FieldProps = InputHTMLAttributes<HTMLInputElement> & {
  label: string;
  icon?: LucideIcon;
  hint?: string;
  trailing?: ReactNode;
};

/* Kit input-field-text: 12px radius, 1px outline, Royal Blue focus border + 1px ring, white surface. */
const INPUT =
  "min-h-12 w-full rounded-xl border border-slate-300 bg-white py-3 text-[15px] text-slate-900 outline-none transition duration-150 " +
  "placeholder:text-slate-400 hover:border-slate-400 focus:border-blue-600 focus:ring-1 focus:ring-blue-600 " +
  "aria-[invalid=true]:border-rose-500 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100 dark:placeholder:text-slate-500 " +
  "dark:hover:border-slate-500 dark:focus:border-blue-400 dark:focus:ring-blue-400";

/** Labelled input with an optional leading icon, helper text and trailing slot. */
export function AuthField({ label, icon: Icon, hint, trailing, className = "", ...input }: FieldProps) {
  const id = useId();
  const hintId = hint ? `${id}-hint` : undefined;
  return (
    <div className={`flex flex-col gap-1 ${className}`}>
      <label htmlFor={id} className="text-xs font-semibold tracking-[0.2px] text-slate-900 dark:text-slate-100">
        {label}
        {input.required && <span aria-hidden className="ml-0.5 text-rose-500">*</span>}
      </label>
      <div className="group relative">
        {Icon && (
          <Icon
            aria-hidden
            className="pointer-events-none absolute left-4 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-slate-500 transition-colors group-focus-within:text-blue-600 dark:text-slate-400 dark:group-focus-within:text-blue-400"
          />
        )}
        <input
          id={id}
          aria-describedby={hintId}
          className={`${INPUT} ${Icon ? "pl-11" : "pl-4"} ${trailing ? "pr-12" : "pr-4"}`}
          {...input}
        />
        {trailing && <div className="absolute inset-y-0 right-1 flex items-center">{trailing}</div>}
      </div>
      {hint && (
        <p id={hintId} className="text-xs leading-4 tracking-[0.1px] text-slate-600 dark:text-slate-400">
          {hint}
        </p>
      )}
    </div>
  );
}

type PasswordProps = Omit<FieldProps, "type" | "trailing"> & { showLabel: string; hideLabel: string };

/** Password input with a show/hide toggle. */
export function PasswordField({ showLabel, hideLabel, ...props }: PasswordProps) {
  const [isVisible, setIsVisible] = useState(false);
  const Toggle = isVisible ? EyeOff : Eye;
  return (
    <AuthField
      {...props}
      type={isVisible ? "text" : "password"}
      trailing={
        <button
          type="button"
          onClick={() => setIsVisible((v) => !v)}
          aria-label={isVisible ? hideLabel : showLabel}
          aria-pressed={isVisible}
          className="inline-flex h-11 w-11 items-center justify-center rounded-lg text-slate-500 transition hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-blue-600 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
        >
          <Toggle aria-hidden className="h-[18px] w-[18px]" />
        </button>
      }
    />
  );
}

type SubmitProps = { isLoading: boolean; label: string; loadingLabel: string; icon?: LucideIcon };

/** Full-width primary submit (kit button-primary: label first, icon after) with a spinner while the request runs. */
export function SubmitButton({ isLoading, label, loadingLabel, icon: Icon }: SubmitProps) {
  return (
    <button
      type="submit"
      disabled={isLoading}
      aria-busy={isLoading}
      className="group inline-flex min-h-[52px] w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-6 text-sm font-semibold tracking-[0.1px] text-white transition duration-150 ease-out hover:bg-blue-700 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 disabled:cursor-wait disabled:opacity-80 dark:bg-blue-400 dark:text-slate-950 dark:hover:bg-blue-300"
    >
      {isLoading ? loadingLabel : label}
      {isLoading ? (
        <Loader2 aria-hidden className="h-[18px] w-[18px] animate-spin" />
      ) : (
        Icon && <Icon aria-hidden className="h-[18px] w-[18px] transition-transform group-hover:translate-x-0.5" />
      )}
    </button>
  );
}

/** Error banner that shakes each time `nonce` changes, so a repeated error is still noticed. */
export function AuthError({ message, nonce }: { message: string | null; nonce: number }) {
  if (!message) return null;
  return (
    <div
      key={nonce}
      role="alert"
      className="animate-shake rounded-xl border border-rose-200 bg-rose-100 px-4 py-3 text-xs font-semibold leading-4 text-rose-900 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300"
    >
      {message}
    </div>
  );
}

/** Maps an auth API failure to a localized message. */
export function authErrorMessage(
  status: number,
  msgs: { errInvalid: string; errEmailExists: string; errTooMany: string; errGeneric: string }
): string {
  if (status === 401) return msgs.errInvalid;
  if (status === 409) return msgs.errEmailExists;
  if (status === 429) return msgs.errTooMany;
  return msgs.errGeneric;
}
