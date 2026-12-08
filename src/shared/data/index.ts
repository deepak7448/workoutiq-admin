/* The synced canonical data (src/data, written by `npm run sync`; never edited here), typed. Split by weight:
   copy.ts (first-load strings), admin.ts (roles + sample admin data), content.ts (large content data). Shell code
   imports the specific module; this barrel is for the mock API and tests. */
export * from './copy';
export * from './admin';
export * from './content';
