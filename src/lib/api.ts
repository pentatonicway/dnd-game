/**
 * /src/lib/api.ts — Shared utilities for Next.js App Router API routes.
 *
 * Provides a consistent JSON envelope:
 *   { success: true,  data: T }          — 2xx responses
 *   { success: false, error: string }    — error responses
 */

import { NextResponse } from 'next/server';

// ---------------------------------------------------------------------------
// Response envelope types
// ---------------------------------------------------------------------------

export type ApiSuccess<T> = { success: true; data: T };
export type ApiError = { success: false; error: string };
export type ApiResponse<T> = ApiSuccess<T> | ApiError;

// ---------------------------------------------------------------------------
// Response factories
// ---------------------------------------------------------------------------

/** 200 OK with typed data payload. */
export function ok<T>(data: T, status = 200): NextResponse<ApiSuccess<T>> {
  return NextResponse.json({ success: true, data }, { status });
}

/** 400 Bad Request — validation errors. */
export function badRequest(message: string): NextResponse<ApiError> {
  return NextResponse.json({ success: false, error: message }, { status: 400 });
}

/** 404 Not Found. */
export function notFound(message = 'Not found'): NextResponse<ApiError> {
  return NextResponse.json({ success: false, error: message }, { status: 404 });
}

/** 500 Internal Server Error. */
export function serverError(message = 'Internal server error'): NextResponse<ApiError> {
  return NextResponse.json({ success: false, error: message }, { status: 500 });
}

// ---------------------------------------------------------------------------
// Validation helpers
// ---------------------------------------------------------------------------

const VALID_CLASSES = ['fighter', 'wizard', 'rogue', 'cleric'] as const;
export type ValidClass = (typeof VALID_CLASSES)[number];

/** Return true when value is one of the four playable classes. */
export function isValidClass(value: unknown): value is ValidClass {
  return VALID_CLASSES.includes(value as ValidClass);
}
