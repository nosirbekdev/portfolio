import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type { Request, Response } from 'express';

export type ErrorCode =
  | 'VALIDATION_FAILED'
  | 'UNAUTHENTICATED'
  | 'FORBIDDEN'
  | 'NOT_FOUND'
  | 'CONFLICT'
  | 'RATE_LIMITED'
  | 'PAYLOAD_TOO_LARGE'
  | 'BAD_REQUEST'
  | 'INTERNAL';

const CODE_BY_STATUS: Record<number, ErrorCode> = {
  400: 'BAD_REQUEST',
  401: 'UNAUTHENTICATED',
  403: 'FORBIDDEN',
  404: 'NOT_FOUND',
  409: 'CONFLICT',
  413: 'PAYLOAD_TOO_LARGE',
  422: 'VALIDATION_FAILED',
  429: 'RATE_LIMITED',
};

const TITLE_BY_CODE: Record<ErrorCode, string> = {
  VALIDATION_FAILED: 'Request validation failed',
  UNAUTHENTICATED: 'Authentication required',
  FORBIDDEN: 'Not allowed',
  NOT_FOUND: 'Not found',
  CONFLICT: 'Conflict',
  RATE_LIMITED: 'Too many requests',
  PAYLOAD_TOO_LARGE: 'Request body too large',
  BAD_REQUEST: 'Bad request',
  INTERNAL: 'Internal server error',
};

/** Errors raised by body-parser (express.json & co.) before a route is reached. */
interface BodyParserError {
  type: string;
  status: number;
}

function isBodyParserError(err: unknown): err is BodyParserError {
  if (typeof err !== 'object' || err === null) return false;
  const { type, status } = err as Partial<BodyParserError>;
  return (
    typeof type === 'string' &&
    typeof status === 'number' &&
    status >= 400 &&
    status < 500
  );
}

interface Problem {
  status: number;
  code: ErrorCode;
  detail?: string;
  errors?: string[];
}

/**
 * One error shape for every response: { status, code, title, detail?, errors?, traceId }.
 * Clients branch on `code`; anything unexpected is logged in full and returned as INTERNAL.
 */
@Catch()
export class ProblemFilter implements ExceptionFilter {
  private readonly logger = new Logger(ProblemFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const req = ctx.getRequest<Request & { id?: string }>();
    const res = ctx.getResponse<Response>();
    const problem = this.toProblem(exception);

    if (problem.status >= 500) {
      this.logger.error(
        { err: exception, method: req.method, path: req.path },
        'Unhandled exception',
      );
    }

    // Errors are never cached: this overrides the Cache-Control a route decorator set
    // before its handler ran (a 404 must not be cached for a year like a stored upload).
    res.setHeader('Cache-Control', 'no-store');
    res.status(problem.status).json({
      status: problem.status,
      code: problem.code,
      title: TITLE_BY_CODE[problem.code],
      detail: problem.detail,
      errors: problem.errors,
      traceId: req.id,
    });
  }

  private toProblem(exception: unknown): Problem {
    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const body = exception.getResponse();
      const message = typeof body === 'object' ? (body as { message?: unknown }).message : body;
      const explicit = typeof body === 'object' ? (body as { code?: ErrorCode }).code : undefined;

      // ValidationPipe reports an array of field messages.
      if (Array.isArray(message)) {
        return { status, code: 'VALIDATION_FAILED', errors: message.map(String) };
      }
      return {
        status,
        code: explicit ?? CODE_BY_STATUS[status] ?? (status >= 500 ? 'INTERNAL' : 'BAD_REQUEST'),
        detail: status < 500 && typeof message === 'string' ? message : undefined,
      };
    }

    if (exception instanceof Prisma.PrismaClientKnownRequestError) {
      if (exception.code === 'P2002') {
        return { status: HttpStatus.CONFLICT, code: 'CONFLICT', detail: 'Value already in use' };
      }
      if (exception.code === 'P2025') {
        return { status: HttpStatus.NOT_FOUND, code: 'NOT_FOUND' };
      }
      if (exception.code === 'P2000') {
        // A value longer than its column: the DTO should have refused it, so say which column.
        this.logger.warn({ column: exception.meta?.column_name }, 'Value too long for column');
        return {
          status: HttpStatus.UNPROCESSABLE_ENTITY,
          code: 'VALIDATION_FAILED',
          detail: 'Value too long',
        };
      }
      if (exception.code === 'P2003') {
        return {
          status: HttpStatus.CONFLICT,
          code: 'CONFLICT',
          detail: 'Referenced record does not exist',
        };
      }
    }

    if (isBodyParserError(exception)) {
      if (exception.status === HttpStatus.PAYLOAD_TOO_LARGE) {
        return { status: HttpStatus.PAYLOAD_TOO_LARGE, code: 'PAYLOAD_TOO_LARGE' };
      }
      return { status: HttpStatus.BAD_REQUEST, code: 'BAD_REQUEST', detail: 'Malformed request body' };
    }

    return { status: HttpStatus.INTERNAL_SERVER_ERROR, code: 'INTERNAL' };
  }
}
