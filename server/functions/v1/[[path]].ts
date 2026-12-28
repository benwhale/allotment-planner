/** Where Cloudflare Pages starts, for every address under `/v1/`. Everything is in `service.ts`. */
import { type Env, handle } from '../../service';

export const onRequest = (context: { request: Request; env: Env }) =>
  handle(context.request, context.env);
