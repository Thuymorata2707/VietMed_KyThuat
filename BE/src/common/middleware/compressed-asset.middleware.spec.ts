import { Request, Response } from 'express';
import { serveCompressedAsset } from './compressed-asset.middleware';

describe('precompressed cPanel assets', () => {
  const asset = '/assets/index-A12_h-k9.js';

  it.each([
    ['/api/dashboard/summary', 'gzip'],
    ['/assets/index.js', 'gzip'],
    [asset, 'identity'],
  ])('leaves %s with %s to the normal handler', (path, encoding) => {
    const request = { method: 'GET', path, acceptsEncodings: () => encoding };
    const next = jest.fn();
    serveCompressedAsset(
      request as Request,
      { vary: jest.fn() } as unknown as Response,
      next,
    );
    expect(next).toHaveBeenCalled();
  });

  it('negotiates gzip and falls back when a bundle has no compressed copy', () => {
    const request = {
      method: 'GET',
      path: asset,
      headers: {},
      acceptsEncodings: () => 'gzip',
    };
    const response = { vary: jest.fn(), sendFile: jest.fn() };
    const next = jest.fn();
    serveCompressedAsset(
      request as Request,
      response as unknown as Response,
      next,
    );
    expect(response.vary).toHaveBeenCalledWith('Accept-Encoding');
    const [file, options, done] = response.sendFile.mock.calls[0];
    expect(file).toContain(asset + '.gz');
    expect(options.headers['Content-Encoding']).toBe('gzip');
    expect(options.headers['Content-Type']).toBe('text/javascript');
    done({ code: 'ENOENT' });
    expect(next).toHaveBeenCalledWith(undefined);
  });
});
