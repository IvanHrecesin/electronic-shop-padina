import { BadRequestException } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { randomUUID } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { extname, resolve } from 'node:path';
import { diskStorage } from 'multer';
import { env } from '../config/env';

export const IMAGE_MIME = ['image/jpeg', 'image/png', 'image/webp'];

export const uploadRoot = () => resolve(process.cwd(), env().UPLOAD_DIR);

/** Multer interceptor storing validated images under uploads/<folder>/ with random names. */
export function ImageUpload(folder: string) {
  return FileInterceptor('file', {
    storage: diskStorage({
      destination: (_req, _file, cb) => {
        const dir = resolve(uploadRoot(), folder);
        mkdirSync(dir, { recursive: true });
        cb(null, dir);
      },
      filename: (_req, file, cb) => {
        const ext = extname(file.originalname).toLowerCase().replace(/[^.a-z0-9]/g, '') || '.img';
        cb(null, `${randomUUID()}${ext}`);
      },
    }),
    limits: { fileSize: env().UPLOAD_MAX_MB * 1024 * 1024, files: 1 },
    fileFilter: (_req, file, cb) => {
      if (!IMAGE_MIME.includes(file.mimetype)) {
        return cb(new BadRequestException('validation.imageType'), false);
      }
      cb(null, true);
    },
  });
}

export const publicUrl = (folder: string, filename: string) => `/uploads/${folder}/${filename}`;

export function requireFile(file: Express.Multer.File | undefined): Express.Multer.File {
  if (!file) throw new BadRequestException('validation.fileRequired');
  return file;
}
