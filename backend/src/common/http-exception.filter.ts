import { ArgumentsHost, Catch, ExceptionFilter, HttpException, HttpStatus, Logger } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type { Response } from 'express';

/**
 * Normalises every error into { statusCode, message, errors? }.
 * `message` is an i18n key (e.g. "products.skuExists") translated by the frontend.
 */
@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger('Exceptions');

  catch(exception: unknown, host: ArgumentsHost) {
    const res = host.switchToHttp().getResponse<Response>();

    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const body = exception.getResponse();
      if (typeof body === 'string') return res.status(status).json({ statusCode: status, message: body });
      const b = body as { message?: string | string[]; errors?: unknown };
      if (Array.isArray(b.message)) {
        // class-validator errors
        return res.status(status).json({ statusCode: status, message: 'validation.failed', errors: b.message });
      }
      return res.status(status).json({ statusCode: status, message: b.message ?? exception.message, errors: b.errors });
    }

    if (exception instanceof Prisma.PrismaClientKnownRequestError) {
      if (exception.code === 'P2002') {
        return res.status(HttpStatus.CONFLICT).json({ statusCode: 409, message: 'validation.duplicate', errors: exception.meta?.target });
      }
      if (exception.code === 'P2025') {
        return res.status(HttpStatus.NOT_FOUND).json({ statusCode: 404, message: 'errors.notFound' });
      }
      if (exception.code === 'P2003') {
        return res.status(HttpStatus.CONFLICT).json({ statusCode: 409, message: 'errors.referenced' });
      }
    }

    this.logger.error(exception instanceof Error ? exception.stack : String(exception));
    return res.status(500).json({ statusCode: 500, message: 'errors.internal' });
  }
}
