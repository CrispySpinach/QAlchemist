import type { RequestHandler } from 'express';
import { getEvidenceService } from './evidence.service.js';
import type { IncomingEvidenceFile } from './evidence.validator.js';

export const uploadEvidence: RequestHandler = async (req, res, next) => {
  try {
    const files = ((req.files ?? []) as Express.Multer.File[]).map((file): IncomingEvidenceFile => ({
      originalname: file.originalname,
      mimetype: file.mimetype,
      buffer: file.buffer,
      size: file.size,
    }));
    const evidence = await getEvidenceService().uploadEvidence(req.user!.id, String(req.params.reportId), files);
    res.status(201).json({ evidence });
  } catch (error) {
    next(error);
  }
};

export const downloadEvidence: RequestHandler = async (req, res, next) => {
  try {
    const { record, data } = await getEvidenceService().getEvidenceForDownload(
      req.user!.id,
      String(req.params.reportId),
      String(req.params.evidenceId),
    );
    const disposition = record.category === 'image' ? 'inline' : 'attachment';
    const safeName = record.file_name.replace(/["\\\r\n]/g, '_');
    res.setHeader('Content-Type', record.mime_type);
    res.setHeader('Content-Length', String(data.length));
    res.setHeader('Content-Disposition', `${disposition}; filename="${safeName}"; filename*=UTF-8''${encodeURIComponent(safeName)}`);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'private, no-store');
    res.send(data);
  } catch (error) {
    next(error);
  }
};

export const deleteEvidence: RequestHandler = async (req, res, next) => {
  try {
    await getEvidenceService().deleteEvidence(req.user!.id, String(req.params.reportId), String(req.params.evidenceId));
    res.status(204).end();
  } catch (error) {
    next(error);
  }
};
