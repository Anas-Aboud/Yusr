'use client';

import { Analytics, type BeforeSend } from '@vercel/analytics/next';

// Limit page views to the two public pages. Ignore URL parameters and fragments.
const publicPage: BeforeSend = event => {
  if (event.type !== 'pageview') return null;
  const url = new URL(event.url, window.location.origin);
  if (url.origin !== window.location.origin || !['/', '/privacy'].includes(url.pathname)) return null;
  return { ...event, url: url.origin + url.pathname };
};

export default function VisitorAnalytics() {
  return <Analytics beforeSend={publicPage} />;
}
