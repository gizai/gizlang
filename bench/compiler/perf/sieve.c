#include <stdio.h>
#include <stdlib.h>
#include <stdbool.h>
int main(void) { long n = 20000000; bool *p = malloc(n + 1); for (long i = 0; i <= n; i++) p[i] = true; long c = 0;
  for (long i = 2; i <= n; i++) if (p[i]) { c++; for (long j = i * i; j <= n; j += i) p[j] = false; } printf("%ld\n", c); return 0; }
