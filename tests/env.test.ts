/* Configuration comes from env vars, checked at start-up with one clear error. */
import { describe, expect, it } from 'vitest';
import { readEnv } from '@/server/env';

const HTTP = {
  WORKOUTIQ_API_URL: 'https://api.example.test/api/v1/',
  NEXTAUTH_SECRET: 'x'.repeat(32),
  NEXTAUTH_URL: 'http://localhost:3000',
};

describe('readEnv', () => {
  it('nothing set: every missing value is named (there is no offline demo mode)', () => {
    const run = () => readEnv({});
    expect(run).toThrow(/WORKOUTIQ_API_URL/);
    expect(run).toThrow(/NEXTAUTH_SECRET/);
    expect(run).toThrow(/NEXTAUTH_URL/);
  });
  it('values are read and trailing slashes dropped', () => {
    expect(readEnv(HTTP)).toEqual({ apiUrl: 'https://api.example.test/api/v1', authSecret: 'x'.repeat(32), authUrl: 'http://localhost:3000' });
  });
  it('names every problem at once', () => {
    const run = () => readEnv({ WORKOUTIQ_API_URL: 'https://api.example.test', NEXTAUTH_SECRET: 'short' });
    expect(run).toThrow(/WORKOUTIQ_API_URL/);
    expect(run).toThrow(/NEXTAUTH_SECRET/);
    expect(run).toThrow(/NEXTAUTH_URL/);
  });
  it('production: both URLs must be https (localhost / 127.0.0.1 excepted)', () => {
    const prod = { ...HTTP, NODE_ENV: 'production' };
    expect(() => readEnv({ ...prod, NEXTAUTH_URL: 'http://admin.example.test' })).toThrow(/NEXTAUTH_URL must be https/);
    expect(() => readEnv({ ...prod, WORKOUTIQ_API_URL: 'http://api.example.test/api/v1' })).toThrow(/WORKOUTIQ_API_URL must be https/);
    expect(readEnv({ ...prod, NEXTAUTH_URL: 'https://admin.example.test' }).authUrl).toBe('https://admin.example.test');
    expect(readEnv({ ...prod, WORKOUTIQ_API_URL: 'http://127.0.0.1:8000/api/v1' }).apiUrl).toBe('http://127.0.0.1:8000/api/v1');
    expect(readEnv(prod).authUrl).toBe('http://localhost:3000');
    // a look-alike host is not localhost
    expect(() => readEnv({ ...prod, NEXTAUTH_URL: 'http://localhost.evil.test' })).toThrow(/NEXTAUTH_URL must be https/);
  });
  it('outside production http stays allowed (development)', () => {
    expect(readEnv({ ...HTTP, NODE_ENV: 'development', NEXTAUTH_URL: 'http://admin.example.test' }).authUrl).toBe('http://admin.example.test');
  });
  it('trims whitespace, falls back to VERCEL_URL, and rejects the example placeholder secret', () => {
    const { NEXTAUTH_URL: _, ...withoutAuthUrl } = HTTP;
    expect(readEnv({ ...withoutAuthUrl, VERCEL_URL: ' workoutiq-preview.vercel.app ' }).authUrl).toBe('https://workoutiq-preview.vercel.app');
    expect(() => readEnv({ ...HTTP, NEXTAUTH_SECRET: 'replace-with-a-generated-secret' })).toThrow(/NEXTAUTH_SECRET/);
  });
});
