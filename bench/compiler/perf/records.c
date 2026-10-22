#include <stdio.h>
#include <stdlib.h>
#include <string.h>
typedef struct { long x, y; const char *label; } Point;
int main(void) { long n = 3000000, cap = 16, len = 0; Point *v = malloc(cap * sizeof(Point));
  for (long i = 0; i < n; i++) { if (len == cap) { cap *= 2; v = realloc(v, cap * sizeof(Point)); } v[len++] = (Point){ i, i % 7, "p" }; }
  long t = 0; for (int r = 0; r < 10; r++) for (long i = 0; i < len; i++) t += v[i].x * v[i].y + (long)strlen(v[i].label); printf("%ld\n", t); return 0; }
