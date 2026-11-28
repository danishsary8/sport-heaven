import { describe, expect, it } from 'vitest';
import { metaPixelId, startMetaPixel, trackPageView } from './metaPixel';

describe('Meta Pixel', () => {
  it('stays off without an ID, and loads nothing', () => {
    expect(metaPixelId).toBeUndefined();
    expect(startMetaPixel(undefined)).toBe(false);
    expect(startMetaPixel('not-a-number')).toBe(false);
    expect(document.querySelector('script[src*="fbevents"]')).toBeNull();
    expect(window.fbq).toBeUndefined();
  });

  it('with an ID, loads Meta\'s script once and queues init and page views', () => {
    expect(startMetaPixel('1234567890')).toBe(true);
    expect(startMetaPixel('1234567890')).toBe(true);
    trackPageView();
    expect(document.querySelectorAll('script[src="https://connect.facebook.net/en_US/fbevents.js"]').length).toBe(1);
    expect(window.fbq!.queue).toEqual([['init', '1234567890'], ['track', 'PageView']]);
  });
});
