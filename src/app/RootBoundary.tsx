import { useEffect } from 'react';
import { Outlet, useLocation, useNavigate } from 'react-router';
import { legacyHashTarget } from './legacyHash';
import { startMetaPixel, trackPageView } from '../lib/metaPixel';

export function RootBoundary() {
  const location = useLocation();
  const navigate = useNavigate();
  useEffect(() => {
    const target = legacyHashTarget(location.hash);
    if (target) void navigate(target, { replace: true });
  }, [location.hash, navigate]);
  // Meta Pixel (only when VITE_META_PIXEL_ID is set): one PageView per page.
  useEffect(() => {
    if (startMetaPixel()) trackPageView();
  }, [location.pathname]);
  return <Outlet />;
}
