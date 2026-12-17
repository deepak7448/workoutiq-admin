/* Demo server handlers: the 3D body model (GLB versions, manifest, mesh-ID mapping) and exercise media uploads. See server.ts. */
import { ADMIN_DEMO } from '@/shared/data';
import { nowIst } from '@/shared/lib/format';
import { currentVersion, manifestDiff, meshEditable, validateMeshMapping, versionDiff, versionOf } from '@/shared/lib/domain/anatomy';
import { validateGlbFile, validateMediaFile } from '@/shared/lib/domain/content';
import { uploadLimitsFrom } from '@/shared/lib/domain/config';
import type { ModelState } from '@/shared/types/admin';
import { ApiError } from '../errors';
import { simulateTransfer, modeConfig } from '../connection';
import type { AdminApi, GlbUploadResult, UploadOptions } from '../types';
import { commit, getDb } from './store';
import { bodyManifest, pendingMedia } from './seed';
import { conflict, glbNames, guard, mediaRow, muscleName, must, notFound, read, wait, write } from './core';
import { caller } from './session';

/** Audit target for every anatomy change: there is one body, so the id only names it. */
const BODY = { type: 'anatomy', id: 'body' } as const;

export const assetsApi: Pick<AdminApi, 'anatomy' | 'media'> = {
  anatomy: {
    model: (o) => read('anatomy', o, ({ db }) => db.model),
    manifest: (version, o) => read('anatomy', o, ({ db }) => {
      const v = must(versionOf(db.model, version));
      // indexed once: no lookup per row
      const base = new Map(bodyManifest().structures.map((x) => [x.mesh_name, x]));
      const owner = new Map(Object.entries(v.mapping).flatMap(([id, ns]) => ns.map((n) => [n, id] as const)));
      return {
        version: v.version, status: v.status,
        rows: v.mesh_names.map((n) => {
          const s = base.get(n);
          return { mesh_name: n, structure_id: s?.structure_id ?? null, side: s?.side ?? null, layer: s?.layer ?? null, mapped_to: owner.get(n) ?? null };
        }),
      };
    }),
    diff: (version, mapping, o) => read('anatomy', o, ({ db }) => versionDiff(db.model, must(versionOf(db.model, version)), mapping)),

    async uploadGlb(input, o: UploadOptions = {}) {
      // Auth first, without the network: the upload button is only offered to roles that may create.
      const db0 = getDb();
      guard(caller(db0).role, 'anatomy', 'create');
      const lim = uploadLimitsFrom(ADMIN_DEMO.upload_limits, db0.config.uploads).glb;
      // D-22: the server takes no 3D models, so with no GLB limit in the data there is nothing to upload to
      if (!lim) throw notFound();
      const liveVersion = currentVersion(db0.model).version;
      const file = input.facts;
      const fc = validateGlbFile(file, lim);
      if (!fc.okType || !fc.okSize) {
        return {
          ok: false, file, liveVersion, wrongType: !fc.okType, tooBig: fc.okType && !fc.okSize, message: fc.msg ?? undefined,
          checks: { type: fc.okType ? 'ok' : 'bad', size: fc.okType ? (fc.okSize ? 'ok' : 'bad') : 'na', unique: 'na', compare: 'na' },
        } satisfies GlbUploadResult;
      }
      await simulateTransfer({ onProgress: o.onProgress, onSlow: o.onSlow, signal: o.signal });
      o.onChecking?.();
      await wait(modeConfig().id === 'normal' ? 300 : 600, o.signal);
      const names = await glbNames(input);
      return write('anatomy', 'create', { signal: o.signal }, ({ db, me, audit }): GlbUploadResult => {
        const md = db.model;
        const live = currentVersion(md);
        if (!names) {
          return { ok: false, file, liveVersion: live.version, wrongType: true, message: { key: 'anatomy.error_wrong_type' }, checks: { type: 'bad', size: 'ok', unique: 'na', compare: 'na' } };
        }
        const check = manifestDiff(names, live.mesh_names);
        if (check.duplicates.length) {
          return {
            ok: false, file, liveVersion: live.version, duplicates: check.duplicates, manifest: check,
            message: { key: 'anatomy.error_duplicate_meshes', params: { list: check.duplicates.join(', ') } },
            checks: { type: 'ok', size: 'ok', unique: 'bad', compare: 'na' },
          };
        }
        // never reuse a number, not even a deleted draft's: the audit log names versions by number
        const version = Math.max(md.last_version ?? 0, ...md.versions.map((v) => v.version)) + 1;
        md.last_version = version;
        const keep = new Set(names);
        const mapping = Object.fromEntries(Object.entries(live.mapping).map(([id, ns]) => [id, ns.filter((n) => keep.has(n))]));
        const ver = { version, status: 'draft' as const, placeholder: false, uploaded: nowIst(), by: me.userId, size_mb: file.size_mb, file_name: file.name, mesh_names: names.slice(), mapping, noMesh: {} };
        md.versions.push(ver);
        const diff = versionDiff(md, ver);
        audit('anatomy.upload', { ...BODY, version });
        return {
          ok: true, file, liveVersion: live.version, version, manifest: check, diff,
          checks: { type: 'ok', size: 'ok', unique: 'ok', compare: diff.added.length || diff.removed.length ? 'info' : 'ok' },
        };
      });
    },

    saveMeshMapping: (version, mapping, o) => write('anatomy', 'edit', o, ({ db, audit }) => {
      const md = db.model;
      const v = must(versionOf(md, version));
      if (!meshEditable(md, v)) throw conflict({ key: 'anatomy.old_version_note', params: { version } });
      const bad = validateMeshMapping(v, mapping, new Set(db.muscles.map((m) => m.id)), muscleName(db));
      if (bad) throw new ApiError('validation', { fields: { mesh: bad.msg }, details: { muscleId: bad.muscleId } });
      // a muscle's meshes are a set, kept in manifest order
      const ord = (n: string) => v.mesh_names.indexOf(n);
      v.mapping = Object.fromEntries(db.muscles.map((m) => [m.id, [...new Set(mapping[m.id] ?? [])].sort((a, b) => ord(a) - ord(b))]));
      audit('anatomy.mapping_edit', { ...BODY, version });
      return v;
    }),
    acceptLoss: (version, muscleId, o) => write('anatomy', 'edit', o, ({ db, audit }) => {
      const md = db.model;
      const v = must(versionOf(md, version));
      if (v.status !== 'draft') throw conflict({ key: 'anatomy.old_version_note', params: { version } });
      const l = versionDiff(md, v).lost.find((x) => x.id === muscleId);
      if (!l) throw notFound();
      v.noMesh[muscleId] = { names: l.names.slice(), partial: l.partial };
      audit('anatomy.mapping_edit', { ...BODY, version });
      return v;
    }),
    publish: (version, o) => write('anatomy', 'publish', o, ({ db, audit }) => {
      const md = db.model;
      const v = must(versionOf(md, version));
      if (v.status !== 'draft') throw conflict({ key: 'anatomy.delete_current_blocked' });
      const d = versionDiff(md, v);
      if (d.needs.length) throw conflict({ key: 'anatomy.publish_blocked', count: d.needs.length, params: { version, list: d.needs.map((l) => `${muscleName(db)(l.id)} (${l.names.join(', ')})`).join('; ') } }, { needs: d.needs });
      const cur = currentVersion(md);
      cur.status = 'previous';
      v.status = 'current';
      md.history.push(cur.version);
      audit('anatomy.publish', { ...BODY, version });
      return md;
    }),
    rollback: (o) => write('anatomy', 'publish', o, ({ db, audit }): ModelState => {
      const md = db.model;
      const target = md.history[md.history.length - 1];
      if (target == null) throw conflict({ key: 'anatomy.rollback_none' });
      const cur = currentVersion(md);
      md.history.pop();
      cur.status = 'rolled_back';
      must(versionOf(md, target)).status = 'current';
      audit('anatomy.rollback', { ...BODY, version: target });
      return md;
    }),
    deleteDraft: (version, o) => write('anatomy', 'delete', o, ({ db, audit }) => {
      const md = db.model;
      const v = must(versionOf(md, version));
      if (v.status !== 'draft') throw conflict({ key: 'anatomy.delete_current_blocked' });
      md.last_version = Math.max(md.last_version ?? 0, version); // its number stays used
      md.versions = md.versions.filter((x) => x !== v);
      audit('anatomy.delete_draft', { ...BODY, version });
      return md;
    }),
  },

  media: {
    list: (o) => read('media', o, ({ db }) => db.exercises.map((e) => mediaRow(db, e.id))),
    get: (id, o) => read('media', o, ({ db }) => mediaRow(db, id)),
    async upload(exerciseId, kind, input, o: UploadOptions = {}) {
      const db0 = getDb();
      guard(caller(db0).role, 'media', 'create');
      must(db0.exercises.find((e) => e.id === exerciseId));
      const err = validateMediaFile(kind, input.facts, uploadLimitsFrom(ADMIN_DEMO.upload_limits, db0.config.uploads)[kind]);
      if (err) {
        // A failed check is kept on the slot (a ready slot stays ready) and reported; nothing is uploaded.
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
        slot.current = { version, file_name: input.facts.name, size_mb: input.facts.size_mb, uploaded: nowIst(), by: me.userId };
        slot.status = 'ready';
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
