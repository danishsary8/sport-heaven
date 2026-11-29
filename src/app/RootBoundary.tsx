import { useEffect } from 'react';
import { Outlet, useLocation, useNavigate } from 'react-router';
import { legacyHashTarget } from './legacyHash';
import { OfflineBar } from '../ui';

export function RootBoundary() {
  const location = useLocation();
  const navigate = useNavigate();
  useEffect(() => {
    const target = legacyHashTarget(location.hash);
    if (target) void navigate(target, { replace: true });
  }, [location.hash, navigate]);
  // Meta Pixel (only when VITE_META_PIXEL_ID is set): one PageView per page.
  // Loaded only when an ID is set, so shops without the pixel download none of it.
  useEffect(() => {
    if (!import.meta.env.VITE_META_PIXEL_ID) return;
    void import('../lib/metaPixel').then((m) => {
      if (m.startMetaPixel()) m.trackPageView();
    });
  }, [location.pathname]);
  return (
    <>
      <OfflineBar />
      <Outlet />
    </>
  );
}
