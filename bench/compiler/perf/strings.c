#include <stdio.h>
#include <stdlib.h>
#include <string.h>
int main(void) { size_t cap = 16, len = 0; char *s = malloc(cap); char buf[32];
  for (long i = 0; i < 200000; i++) { int k = snprintf(buf, sizeof buf, "%ld,", i); while (len + k + 1 > cap) { cap *= 2; s = realloc(s, cap); } memcpy(s + len, buf, k); len += k; }
  printf("%zu\n", len); return 0; }
