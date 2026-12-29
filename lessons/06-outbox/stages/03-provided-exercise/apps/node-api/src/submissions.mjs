import express from 'express';
import sharp from 'sharp';
import { createHash } from 'node:crypto';
import { LOOKUPS } from './reference-data.mjs';
const uuid = (value) =>
  typeof value === 'string' &&
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
    value
  );
function stable(value) {
  if (Array.isArray(value)) return '[' + value.map(stable).join(',') + ']';
  if (value && typeof value === 'object')
    return (
      '{' +
      Object.keys(value)
        .sort()
        .map((k) => JSON.stringify(k) + ':' + stable(value[k]))
        .join(',') +
      '}'
    );
  return JSON.stringify(value);
}
const fail = (res, status, code, message) =>
  res.status(status).json({ error: { code, message } });

export function mountSubmissions(app, db, beforeAcknowledgement) {
  app.use('/api/submissions', (req, res, next) => {
    if (!req.session.user)
      return fail(
        res,
        401,
        'sign_in',
        'Sign in again to send. Your queued work remains on this device.'
      );
    next();
  });
  app.get('/api/submissions', (req, res) => {
    const cursor = Number(req.query.before || Number.MAX_SAFE_INTEGER);
    if (!Number.isSafeInteger(cursor) || cursor < 1)
      return fail(res, 400, 'invalid', 'Invalid report cursor.');
    const reports = db
      .prepare(
        'SELECT id,operation_id,form,created_at,(SELECT COUNT(*) FROM attachments a WHERE a.report_id=reports.id) AS photos FROM reports WHERE owner_id=? AND id<? ORDER BY id DESC LIMIT 101'
      )
      .all(req.session.user.id, cursor);
    const more = reports.length > 100;
    res.json({
      reports: reports.slice(0, 100).map((r) => ({
        receipt: String(r.id),
        operationId: r.operation_id,
        title: JSON.parse(r.form).title,
        photos: r.photos,
        createdAt: r.created_at
      })),
      nextBefore: more ? reports[99].id : null
    });
  });
  app.get('/api/submissions/:receipt/photos/:attachment', (req, res) => {
    const row = db
      .prepare(
        'SELECT a.bytes,a.media_type FROM attachments a JOIN reports r ON r.id=a.report_id WHERE r.id=? AND r.owner_id=? AND a.attachment_id=?'
      )
      .get(req.params.receipt, req.session.user.id, req.params.attachment);
    if (!row) return fail(res, 404, 'not_found', 'Photo not found.');
    res
      .set({ 'Content-Type': row.media_type, 'Content-Disposition': 'attachment' })
      .send(row.bytes);
  });
  app.post(
    '/api/submissions',
    express.json({ limit: '10mb', strict: true }),
    async (req, res) => {
      const body = req.body;
      if (!body || body.ownerId !== req.session.user.id)
        return fail(
          res,
          403,
          'owner',
          'This form belongs to another account. Sign in as its owner.'
        );
      if (!uuid(body.operationId))
        return fail(res, 422, 'validation', 'Invalid operation identifier.');
      if (
        Object.keys(body).some(
          (key) => !['operationId', 'ownerId', 'form', 'attachments'].includes(key)
        )
      )
        return fail(res, 422, 'validation', 'Unexpected submission fields.');
      const fingerprint = createHash('sha256').update(stable(body)).digest('hex');
      const existing = db
        .prepare(
          'SELECT id,fingerprint FROM reports WHERE owner_id=? AND operation_id=?'
        )
        .get(body.ownerId, body.operationId);
      if (existing) {
        if (existing.fingerprint !== fingerprint)
          return fail(
            res,
            409,
            'conflict',
            'This operation ID was already used with different contents.'
          );
        if (beforeAcknowledgement)
          await beforeAcknowledgement(req, res, { id: existing.id, duplicate: true });
        if (res.destroyed || res.headersSent) return;
        return res.json({
          receipt: String(existing.id),
          photos: db
            .prepare('SELECT COUNT(*) AS n FROM attachments WHERE report_id=?')
            .get(existing.id).n,
          duplicate: true
        });
      }
      const f = body.form,
        loc = LOOKUPS.locations.find((x) => x.id === f?.location);
      if (
        !f ||
        Object.keys(f).some(
          (key) => !['title', 'location', 'room', 'category', 'notes'].includes(key)
        ) ||
        typeof f.title !== 'string' ||
        f.title.trim().length < 3 ||
        f.title.length > 120 ||
        !loc ||
        !loc.rooms.includes(f.room) ||
        !LOOKUPS.categories.includes(f.category) ||
        typeof f.notes !== 'string' ||
        f.notes.length > 6000
      )
        return fail(
          res,
          422,
          'validation',
          'Check the title, location, room, category and details.'
        );
      if (!Array.isArray(body.attachments) || body.attachments.length > 4)
        return fail(res, 422, 'validation', 'Attach at most four photos.');
      const decoded = [],
        ids = new Set();
      let total = 0;
      for (const a of body.attachments) {
        if (
          !a ||
          Object.keys(a).some(
            (key) => !['attachmentId', 'name', 'base64'].includes(key)
          ) ||
          !uuid(a.attachmentId) ||
          ids.has(a.attachmentId) ||
          typeof a.name !== 'string' ||
          a.name.length < 1 ||
          a.name.length > 200 ||
          typeof a.base64 !== 'string' ||
          a.base64.length > 2796204 ||
          !a.base64.length ||
          a.base64.length % 4 !== 0 ||
          !/^([A-Za-z0-9+/]{4})*([A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(a.base64)
        )
          return fail(res, 422, 'validation', 'Invalid photo attachment.');
        const bytes = Buffer.from(a.base64, 'base64');
        total += bytes.length;
        if (bytes.length > 2 * 1048576 || total > 6 * 1048576)
          return fail(res, 422, 'validation', 'Photos exceed the size limit.');
        try {
          const image = sharp(bytes, { limitInputPixels: 12000000 }),
            meta = await image.metadata();
          if (!['jpeg', 'png', 'webp'].includes(meta.format) || meta.pages > 1)
            throw Error();
          await image.clone().raw().toBuffer();
          decoded.push({
            ...a,
            bytes,
            mediaType: meta.format === 'jpeg' ? 'image/jpeg' : 'image/' + meta.format
          });
          ids.add(a.attachmentId);
        } catch {
          return fail(
            res,
            422,
            'validation',
            'Choose a valid JPEG, PNG or WebP photo.'
          );
        }
      }
      // Recheck after asynchronous image decoding: another request may have committed.
      const commit = () => { // Exercise: report/photo writes are not grouped yet.
        const prior = db
          .prepare(
            'SELECT id,fingerprint FROM reports WHERE owner_id=? AND operation_id=?'
          )
          .get(body.ownerId, body.operationId);
        if (prior)
          return {
            id: prior.id,
            duplicate: true,
            conflict: prior.fingerprint !== fingerprint
          };
        const insert = db
          .prepare(
            'INSERT INTO reports(owner_id,operation_id,fingerprint,form,created_at) VALUES(?,?,?,?,?)'
          )
          .run(
            body.ownerId,
            body.operationId,
            fingerprint,
            JSON.stringify(f),
            new Date().toISOString()
          );
        for (const a of decoded)
          db.prepare(
            'INSERT INTO attachments(report_id,attachment_id,name,media_type,bytes) VALUES(?,?,?,?,?)'
          ).run(insert.lastInsertRowid, a.attachmentId, a.name, a.mediaType, a.bytes);
        return { id: insert.lastInsertRowid, duplicate: false };
      };
      const result = commit();
      if (result.conflict)
        return fail(
          res,
          409,
          'conflict',
          'This operation ID was already used with different contents.'
        );
      if (beforeAcknowledgement) await beforeAcknowledgement(req, res, result);
      if (res.destroyed || res.headersSent) return;
      res.json({
        receipt: String(result.id),
        photos: decoded.length,
        duplicate: result.duplicate
      });
    }
  );
}
