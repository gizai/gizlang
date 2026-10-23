#include <stdint.h>
#define GEO_MAX 64
#define GEO_MASK 0xff
#define GEO_SCALE 2.5
#define GEO_NAME "geo"
typedef struct { double x; double y; } Point;
typedef enum { RED, GREEN = 5, BLUE } Color;
static inline double dot(Point a, Point b) { return a.x * b.x + a.y * b.y; }
Point mid(Point a, Point b);
uint32_t count(const char *text, uint8_t *out, int32_t *found);
void each(void (*visit)(void *user, int value), void *user);
int64_t total(void);
