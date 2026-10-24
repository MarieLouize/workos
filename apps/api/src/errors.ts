import type { NextFunction, Request, RequestHandler, Response } from 'express';
import { ZodError } from 'zod';

export class HttpError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly issues?: unknown,
  ) {
    super(message);
    this.name = 'HttpError';
  }
}

export function asyncHandler(
  handler: (req: Request, res: Response, next: NextFunction) => Promise<unknown>,
): RequestHandler {
  return (req, res, next) => {
    handler(req, res, next).catch(next);
  };
}

export function notFoundHandler(_req: Request, res: Response): void {
  res.status(404).json({ code: 'not_found', message: 'Not found' });
}

export function errorHandler(
  error: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction,
): void {
  if (error instanceof HttpError) {
    res.status(error.status).json({ code: error.code, message: error.message, issues: error.issues });
    return;
  }

  if (error instanceof ZodError) {
    res.status(400).json({
      code: 'validation_error',
      message: 'Request validation failed',
      issues: error.issues,
    });
    return;
  }

  console.error('[api] unhandled error', error);
  res.status(500).json({ code: 'internal_error', message: 'Internal server error' });
}
