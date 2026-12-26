/* TEST-ONLY fake backend handlers: exercise media (image and video slots, each upload kept as a version). See server.ts. */
import { validateMediaFile } from '@/shared/lib/domain/content';
import { uploadLimitsFrom } from '@/shared/lib/domain/config';
import { ApiError } from '@/shared/lib/api/errors';
import type { AdminApi, MediaRow, UploadOptions } from '@/shared/lib/api/types';
import { simulateTransfer } from './connection';
import { ADMIN_DEMO, nowIst } from './data';
import { commit, getDb } from './store';
import { pendingMedia } from './seed';
import { guard, listOf, mediaRow, must, read, write, type ListSpec } from './core';
import { caller } from './session';

/** The server names the stored file (API.md §19: never the picked name); images are re-encoded to WebP, videos to MP4. */
const storedName = (exerciseId: string, kind: 'image' | 'video', version: number) => `${exerciseId}_${kind}_v${version}.${kind === 'image' ? 'webp' : 'mp4'}`;

/** The media list as the server has it (API.md §19 "Lists"): status matches either slot. */
const MEDIA: ListSpec<MediaRow> = {
  filters: { status: (r, v) => r.media.image.status === v || r.media.video.status === v },
  search: (r, q) => r.name.toLowerCase().includes(q),
  sorts: { name: (r) => r.name, image: (r) => r.media.image.status, video: (r) => r.media.video.status },
};

export const mediaApi: Pick<AdminApi, 'media'> = {
  media: {
    list: (o) => read('media', o, ({ db }) => listOf(db.exercises.map((e) => mediaRow(db, e.id)), o, MEDIA)),
    get: (id, o) => read('media', o, ({ db }) => mediaRow(db, id)),
    summary: (o) => read('media', o, ({ db }) => {
      const rows = db.exercises.map((e) => mediaRow(db, e.id).media);
      return { total: rows.length, images_ready: rows.filter((m) => m.image.status === 'ready').length, videos_ready: rows.filter((m) => m.video.status === 'ready').length };
    }),
    async upload(exerciseId, kind, input, o: UploadOptions = {}) {
      const db0 = getDb();
      guard(caller(db0).role, 'media', 'create');
      must(db0.exercises.find((e) => e.id === exerciseId));
      const err = validateMediaFile(kind, input.facts, uploadLimitsFrom(ADMIN_DEMO.upload_limits, db0.config.uploads)[kind]);
      if (err) {
        // A refused file is kept on the slot (a ready slot stays ready) and reported; nothing is stored.
        const slot = (db0.media[exerciseId] ??= pendingMedia())[kind];
        if (slot.status !== 'ready') slot.status = 'failed';
        commit();
        throw new ApiError('validation', { message: err, fields: { [kind]: err } });
      }
      await simulateTransfer({ onProgress: o.onProgress, onSlow: o.onSlow, signal: o.signal });
      o.onChecking?.();
      return write('media', 'create', { signal: o.signal }, ({ db, me, audit }) => {
        const slot = (db.media[exerciseId] ??= pendingMedia())[kind];
        const all = [slot.current, ...slot.history].filter(Boolean) as NonNullable<typeof slot.current>[];
        const version = all.reduce((a, f) => Math.max(a, f.version), 0) + 1;
        if (slot.current) slot.history.unshift(slot.current);
        slot.current = { version, file_name: storedName(exerciseId, kind, version), size_mb: input.facts.size_mb, uploaded: nowIst(), by: me.userId };
        slot.status = 'ready';
        if (kind === 'video') { db.seq += 1; db.videoChecks.push({ id: `vc_${db.seq}`, exercise_id: exerciseId, by: me.userId, at: nowIst(), reason: null }); }
        audit('media.upload', { type: 'media', id: exerciseId });
        return mediaRow(db, exerciseId);
      });
    },
    remove: (exerciseId, kind, o) => write('media', 'delete', o, ({ db, audit }) => {
      const slot = (db.media[exerciseId] ??= pendingMedia())[kind];
      if (slot.current) slot.history.unshift(slot.current);
      slot.current = null;
      slot.status = 'pending';
      audit('media.delete', { type: 'media', id: exerciseId });
      return mediaRow(db, exerciseId);
    }),
  },
};
