import type { Metadata } from 'next';
import { Suspense } from 'react';
import { t } from '@/shared/copy';
import { SignInForm } from '@/features/auth/components/SignInForm';

export const metadata: Metadata = { title: t('sign_in.submit') };

export default function SignInPage() {
  return (
    <main className="signed-out" id="main">
      <Suspense>
        <SignInForm />
      </Suspense>
    </main>
  );
}
