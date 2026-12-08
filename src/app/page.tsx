import { redirect } from 'next/navigation';

/* "/" has no screen of its own: the dashboard is home (the shell sends signed-out visitors to sign-in). */
export default function Home() {
  redirect('/dashboard');
}
