#include <stdio.h>
#include <stdlib.h>
#include <stdint.h>
/* 30 MB to Base64 and back, a byte table each way (the scalar codec; the
 * runtime's own is AVX2). Prints the sum of the decoded bytes. */
static const char A[] = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
int main(void) {
  long n = 30000000; uint8_t *in = malloc(n);
  for (long i = 0; i < n; i++) in[i] = (uint8_t)((i * 7919) & 255);
  long len = (n + 2) / 3 * 4, o = 0; char *text = malloc(len);
  for (long i = 0; i + 3 <= n; i += 3, o += 4) {
    uint32_t v = in[i] << 16 | in[i + 1] << 8 | in[i + 2];
    text[o] = A[v >> 18]; text[o + 1] = A[v >> 12 & 63]; text[o + 2] = A[v >> 6 & 63]; text[o + 3] = A[v & 63];
  }
  int8_t value[256]; for (int k = 0; k < 256; k++) value[k] = -1; for (int k = 0; k < 64; k++) value[(uint8_t)A[k]] = (int8_t)k;
  uint8_t *back = malloc(n); long b = 0;
  for (long j = 0; j < o; j += 4) {
    int a = value[(uint8_t)text[j]], c = value[(uint8_t)text[j + 1]], d = value[(uint8_t)text[j + 2]], e = value[(uint8_t)text[j + 3]];
    if ((a | c | d | e) < 0) return 1;
    uint32_t v = a << 18 | c << 12 | d << 6 | e; back[b++] = v >> 16; back[b++] = v >> 8; back[b++] = v;
  }
  long sum = 0; for (long i = 0; i < b; i++) sum += back[i];
  printf("%ld\n", sum); return 0;
}
