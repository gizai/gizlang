#include "geo.h"
#include <string.h>
static int64_t sum;
Point mid(Point a, Point b) { Point m = { (a.x + b.x) / 2, (a.y + b.y) / 2 }; return m; }
uint32_t count(const char *text, uint8_t *out, int32_t *found) {
    size_t n = strlen(text); *found = 0;
    for (size_t i = 0; i < n; i++) { out[i] = (uint8_t)(text[i] - 32); if (text[i] == 'a') (*found)++; }
    return (uint32_t)n;
}
void each(void (*visit)(void *user, int value), void *user) { for (int i = 1; i <= 3; i++) visit(user, i * 10); }
int64_t total(void) { return sum; }
