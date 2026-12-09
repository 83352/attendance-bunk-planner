import { InstallController, InstallLink } from './InstallPrompt';
import { MadeBy } from './MadeBy';
import { SiteHeader } from './SiteHeader';

/**
 * The frame every app page sits in: the ink header, the content column, and the footer.
 * At least a screen tall, so on a short page (sign-in) the footer rests at the bottom edge.
 */
export function PageShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col">
      <SiteHeader />
      <main className="page-column flex-1 pt-[18px] lg:pt-8">
        {children}
      </main>
      <footer className="page-column flex flex-col items-center gap-1 pt-[22px] pb-[calc(26px_+_env(safe-area-inset-bottom))] text-center">
        <MadeBy />
        <InstallLink />
      </footer>
      <InstallController />
    </div>
  );
}
