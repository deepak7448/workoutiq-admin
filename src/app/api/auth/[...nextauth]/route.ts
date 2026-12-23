/* NextAuth's routes (sign-in, sign-out, session, CSRF token). */
import NextAuth from 'next-auth';
import { authOptions } from '@/server/auth';

const handler = NextAuth(authOptions());

export { handler as GET, handler as POST };
