'use client';

import type { SignInProvider } from '@/domain/account';
import { providerSignInHref } from '@/lib/searchParams/sessionSearchParams';
import cn from '@/lib/cn';
import { rememberSignInProvider, useLastSignInProvider } from './lastSignInProvider';

// Colors from Apple's and Google's sign-in button guidelines: Apple's black
// button on a light page and white on a dark one; Google's light and dark
// themes. light-dark() follows the page's color-scheme, which the site theme
// (OS or the toggle) sets on :root.
const BUTTON = `
  relative flex h-12 items-center justify-center gap-2.5 rounded-[10px] border text-base
  font-medium no-underline transition-opacity hover:no-underline hover:opacity-90 max-sm:h-[52px]
`;

const PROVIDERS: { id: SignInProvider; label: string; logo: React.ReactNode; className: string }[] =
  [
    {
      id: 'apple',
      label: 'Continue with Apple',
      logo: <AppleLogo />,
      className: `
      border-transparent bg-[light-dark(#000,#fff)] text-[light-dark(#fff,#000)]
      hover:text-[light-dark(#fff,#000)]
    `,
    },
    {
      id: 'google',
      label: 'Continue with Google',
      logo: <GoogleLogo />,
      className: `
      border-[light-dark(#747775,#8e918f)] bg-[light-dark(#fff,#131314)]
      text-[light-dark(#1f1f1f,#e3e3e3)] hover:text-[light-dark(#1f1f1f,#e3e3e3)]
    `,
    },
  ];

/**
 * Plain links to the User Service's sign-in start (they work without JS). With
 * JS, the one this browser used last is marked, and a click records the choice.
 */
export default function SignInButtons({
  returnTo,
  selectAccount,
}: {
  returnTo: string;
  selectAccount: boolean;
}) {
  const last = useLastSignInProvider();
  return (
    <div className="flex flex-col gap-3">
      {PROVIDERS.map((p) => (
        <a
          key={p.id}
          href={providerSignInHref(p.id, returnTo, selectAccount)}
          onClick={() => rememberSignInProvider(p.id)}
          className={cn(BUTTON, p.className)}
        >
          {p.logo}
          {p.label}
          {last === p.id && (
            <span
              className="
                absolute -top-2.5 right-3 rounded-full bg-relisten-500 px-2 py-0.5 text-[11px]
                leading-4 font-medium text-relisten-950 ring-2 ring-surface-raised
                max-sm:ring-surface
              "
            >
              Last Used
            </span>
          )}
        </a>
      ))}
    </div>
  );
}

function AppleLogo() {
  return (
    <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
      <path d="M12.152 6.896c-.948 0-2.415-1.078-3.96-1.04-2.04.027-3.91 1.183-4.961 3.014-2.117 3.675-.546 9.103 1.519 12.09 1.013 1.454 2.208 3.09 3.792 3.039 1.52-.065 2.09-.987 3.935-.987 1.831 0 2.35.987 3.96.948 1.637-.026 2.676-1.48 3.676-2.948 1.156-1.688 1.636-3.325 1.662-3.415-.039-.013-3.182-1.221-3.22-4.857-.026-3.04 2.48-4.494 2.597-4.559-1.429-2.09-3.623-2.324-4.39-2.376-2-.156-3.675 1.09-4.61 1.09zM15.53 3.83c.843-1.012 1.4-2.427 1.245-3.83-1.207.052-2.662.805-3.532 1.818-.78.896-1.454 2.338-1.273 3.714 1.338.104 2.715-.688 3.559-1.701" />
    </svg>
  );
}

function GoogleLogo() {
  return (
    <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24">
      <path
        fill="#4285F4"
        d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.05 21.3 7.17 24 12 24z"
      />
      <path
        fill="#FBBC05"
        d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.17 0 3.05 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
      />
    </svg>
  );
}
