/* The admin's calls to the backend (src/server/apiProxy.ts). */
import type { NextRequest } from 'next/server';
import { proxyToApi } from '@/server/apiProxy';

type Ctx = { params: Promise<{ path: string[] }> };

const handle = async (req: NextRequest, ctx: Ctx) => proxyToApi(req, (await ctx.params).path);

export { handle as GET, handle as POST, handle as PUT, handle as PATCH, handle as DELETE };
