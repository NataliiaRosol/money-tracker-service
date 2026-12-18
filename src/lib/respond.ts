import type { Response } from 'express';
import { z } from 'zod';
import { ok, paginated, type paginationMetaSchema } from '../docs/common.js';

// Every success response with a body goes through sendOk/sendPage, with the schema its *.docs.ts documents.
// Without them the docs only describe the response, and the two drift apart unnoticed:
// - at compile time the data is checked against the schema (tsc fails in CI on any difference);
// - at runtime the data is parsed with the schema, so a field missing from the docs is never sent

// what JSON.stringify makes of a value: Date and Prisma Decimal have toJSON() → string
type Jsonify<T> = T extends { toJSON(): infer J }
  ? J
  : T extends readonly (infer U)[]
    ? Jsonify<U>[]
    : T extends object
      ? { [K in keyof T]: Jsonify<T[K]> }
      : T;

type Primitive = string | number | boolean | bigint | symbol | undefined;

// every difference between the data and the docs, as "path: problem"; never when they match
type Diff<Real, Doc, Path extends string> =
  | (null extends Real ? (null extends Doc ? never : `${Path}: can be null, docs say no`) : never)
  | DiffNonNull<NonNullable<Real>, NonNullable<Doc>, Path>;

type DiffNonNull<R, D, Path extends string> = [R] extends [Primitive]
  ? [R] extends [D]
    ? never
    : // a plain string in the DB, a list of values in the docs (currency, icon): the input
      // schemas only let those values in, but TypeScript can't know that
      [string] extends [R]
      ? [D] extends [string]
        ? never
        : `${Path}: type differs from docs`
      : `${Path}: type differs from docs`
  : [R] extends [readonly (infer RI)[]]
    ? [D] extends [readonly (infer DI)[]]
      ? Diff<RI, DI, `${Path}[]`>
      : `${Path}: array, docs say no`
    : [D] extends [object]
      ? | {
            [K in Exclude<keyof R, keyof D> & string]-?: `${Path}.${K}: sent, not in docs`;
          }[Exclude<keyof R, keyof D> & string]
        | {
            [K in Exclude<keyof D, keyof R> & string]-?: `${Path}.${K}: in docs, never sent`;
          }[Exclude<keyof D, keyof R> & string]
        | {
            [K in keyof R & keyof D & string]-?: Diff<R[K], D[K], `${Path}.${K}`>;
          }[keyof R & keyof D & string]
      : `${Path}: object, docs say no`;

// when T doesn't match Doc, the call fails to compile, and the error names every difference:
// Property 'docsMismatch' is missing ... { docsMismatch: "data.passwordHash: sent, not in docs" }
type MatchesDocs<T, Doc> = T &
  ([Diff<Jsonify<T>, Doc, 'data'>] extends [never]
    ? unknown
    : { docsMismatch: Diff<Jsonify<T>, Doc, 'data'> });

// { success: true, data }
export function sendOk<S extends z.ZodType, T>(
  res: Response,
  status: 200 | 201,
  schema: S,
  data: MatchesDocs<T, z.output<S>>,
) {
  send(res, status, ok(schema), { success: true, data });
}

// a page of a list: { success: true, data: items, meta }
export function sendPage<S extends z.ZodType, T extends { items: unknown; meta: unknown }>(
  res: Response,
  schema: S,
  page: MatchesDocs<T, { items: z.output<S>[]; meta: z.output<typeof paginationMetaSchema> }>,
) {
  send(res, 200, paginated(schema), { success: true, data: page.items, meta: page.meta });
}

function send(res: Response, status: number, schema: z.ZodType, body: unknown) {
  // the schema describes the JSON (dates and Decimals as strings), not the Prisma objects
  const result = schema.safeParse(JSON.parse(JSON.stringify(body)));
  // our bug, not the client's: a plain Error becomes a 500, a ZodError would become a 400 VALIDATION_ERROR
  if (!result.success) {
    throw new Error(`Response does not match its docs schema:\n${z.prettifyError(result.error)}`, {
      cause: result.error,
    });
  }
  res.status(status).json(result.data);
}
