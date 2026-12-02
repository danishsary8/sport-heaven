import { Suspense, lazy } from 'react';
import { PageFallback } from '../PageFallback';
import { Outlet, ScrollRestoration, useLocation } from 'react-router';
import { HomeAnnouncement } from '../../features/catalog/home/HomeAnnouncement';
import { Header } from '../../features/shell/Header';
import { useStandalone } from '../../lib/standalone';

// The footer sits below every page, so it loads after the first screen instead of with it.
// The app's tab bar loads only for the home-screen app.
const AppTabBar = lazy(() => import('../../features/shell/AppTabBar').then((m) => ({ default: m.AppTabBar })));
const Footer = lazy(() => import('../../features/shell/Footer').then((m) => ({ default: m.Footer })));

export function StoreLayout() {
  const app = useStandalone();
  const { pathname } = useLocation();
  return (
    <div className="flex min-h-dvh flex-col">
      {pathname === '/' && <HomeAnnouncement />}
      <Header />
      <main id="main" className="min-h-dvh flex-1">
        <Suspense fallback={<PageFallback />}>
          <Outlet />
        </Suspense>
      </main>
      <Suspense fallback={null}>
        <Footer />
      </Suspense>
      {app && (
        <Suspense fallback={null}>
          <AppTabBar />
        </Suspense>
      )}
      <ScrollRestoration />
    </div>
  );
}
