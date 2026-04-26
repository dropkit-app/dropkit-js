# @dropkit/sdk

## 0.2.0

### Minor Changes

- `signFileUrl` (and `client.sign`) now accept an optional `transform` option to bake image-resize params into the signed URL. The CDN applies them on read so a single signed URL works as an `<img src>` for a thumbnail.

  ```ts
  const { data } = await client.sign(fileId, {
    expiresIn: 3600,
    transform: { w: 200, h: 200, fit: "cover", format: "webp" },
  });
  ```

  The signature itself only covers `fileId.exp`, so transforms can also be appended to an existing signed URL with `&w=...&fit=...` after the fact.
