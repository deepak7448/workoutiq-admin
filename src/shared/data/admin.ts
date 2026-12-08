/* admin_demo.json: roles matrix (RBAC), staff accounts, sample users / analytics / reports, upload limits. */
import adminDemoJson from '@/data/admin_demo.json';
import type { AdminDemoFile } from '@/shared/types/data';

export const ADMIN_DEMO = adminDemoJson as unknown as AdminDemoFile;
