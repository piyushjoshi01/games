import { Suspense } from 'react';
import type { Metadata } from 'next';
import { HomeApp } from '@/components/HomeApp';
import { HomeIntro } from '@/components/HomeIntro';
import { Spinner } from '@/components/ui';

// invite (?join=) and preselect (?game=) variants are all the same page to search engines
export const metadata: Metadata = { alternates: { canonical: '/' } };

export default function Page() {
  return (
    <>
      {/* the app needs the browser; the text below it is rendered on the server */}
      <Suspense fallback={<div className="flex min-h-[60vh] flex-col"><Spinner label="Loading arena" /></div>}>
        <div className="flex min-h-[80vh] flex-col"><HomeApp /></div>
      </Suspense>
      <HomeIntro />
    </>
  );
}
