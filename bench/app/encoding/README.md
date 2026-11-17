# Encoding on the wire

This folder measures the bytes a response body takes after each encoding: gzip (the codec in `gizlang/compress`),
brotli and zstd. An encoder is added to `sdk/` only when its gain is material for our payloads.

brotli and zstd come from the host's `libbrotlienc` and `libzstd` through the native loader. This folder measures only.
No encoder is added to `sdk/`, and no runtime dependency is added for deploy hosts.

## Run

```sh
bin/gizlang bench/app/encoding/run.giz FILE...
```

Each file is one body, compressed alone: the size on the wire of a response of that file. The run prints each file's
sizes in bytes, then the totals and each total per mille of the gzip total. Levels: gzip is the default level,
brotli at quality 5 (dynamic) and 11 (static, precompressed), zstd at 3 and 19. Brotli uses a 22-bit window.

## Results (2026-10-22, `bin/gizlang bench/app/encoding/run.giz`)

| Payload | Files | Raw | gzip | br 5 | br 11 | zstd 3 | zstd 19 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Static: `app/**/*.js`, `app/**/*.css` (source, not minified) | 24 | 207,398 | 72,912 | 62,767 | 56,967 | 70,505 | 63,853 |
| JSON: `bench/results/**/*.json` (benchmark results) | 17 | 82,133 | 15,560 | 13,230 | 11,843 | 15,177 | 13,956 |

Per mille of the gzip total:

| Payload | br 5 | br 11 | zstd 3 | zstd 19 |
| --- | --- | --- | --- | --- |
| Static | 860 | 781 | 966 | 875 |
| JSON | 850 | 761 | 975 | 896 |

## Reading

- brotli at quality 5 saves 14% (static) and 15% (JSON) against gzip, for dynamic responses. zstd at level 3 saves about 3%, which is not
  material for our payloads.
- brotli at quality 11 saves 22% (static) and 24% (JSON) against gzip. It fits precompressed static assets: the encoder
  runs at build time, so no encoder is needed on deploy hosts.
- The payloads are small, each one a few kilobytes. Larger bodies may gain more, and minified assets gain less.
- The JSON set is benchmark results, not captured API responses. The static set is unminified source.

## Decision

Keep gzip as the only runtime encoding. A brotli encoder is worth adding only for a measured dynamic route
(14% to 15% on these payloads). Precompressed static assets at brotli 11 need the encoder only at build time.
