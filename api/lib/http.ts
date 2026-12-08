import type { Request, Response } from 'express';
import { errorMessage } from './errors.js';

/** First value of a query string parameter, or undefined. */
export function queryParam(req: Request, name: string): string | undefined {
  const value = req.query[name];
  const first = Array.isArray(value) ? value[0] : value;
  return typeof first === 'string' && first !== '' ? first : undefined;
}

/** Comma separated query parameter as a list ("a,b" -> ["a", "b"]). */
export function queryList(req: Request, name: string): string[] | undefined {
  return queryParam(req, name)?.split(',').filter(Boolean);
}

export function sendError(res: Response, error: unknown, status = 500): void {
  res.status(status).json({ error: errorMessage(error) });
}
