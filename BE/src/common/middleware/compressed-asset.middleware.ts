import { NextFunction, Request, Response } from 'express';
import { join } from 'node:path';

// Only serve Vite's fingerprinted bundles. Other files use ServeStaticModule.
export function serveCompressedAsset(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  if (
    !['GET', 'HEAD'].includes(req.method) ||
    !/^\/assets\/[\w.-]+-[\w-]{8}\.(js|css)$/.test(req.path)
  ) {
    return next();
  }
  res.vary('Accept-Encoding');
  if (
    req.acceptsEncodings('gzip', 'identity') !== 'gzip' ||
    req.headers.range
  ) {
    return next();
  }
  res.sendFile(
    join(process.cwd(), 'public', req.path + '.gz'),
    {
      headers: {
        'Content-Type': req.path.endsWith('.js')
          ? 'text/javascript'
          : 'text/css',
        'Content-Encoding': 'gzip',
        'Cache-Control': 'public, max-age=31536000, immutable',
      },
    },
    (error) => {
      if (error)
        next('code' in error && error.code === 'ENOENT' ? undefined : error);
    },
  );
}
