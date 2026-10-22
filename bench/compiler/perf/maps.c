// Open addressing as in gizlang:collections, on integer and string keys.
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
static uint64_t mix(uint64_t x) { x ^= x >> 33; x *= 18397679294719823053ull; x ^= x >> 33; x *= 14181476777654086739ull; return x ^ (x >> 33); }
static uint64_t hs(const char *s) { uint64_t h = 14695981039346656037ull; for (; *s; s++) h = (h ^ (unsigned char)*s) * 1099511628211ull; return mix(h); }
typedef struct { long *keys; long *values; char **skeys; long *slots; long n, cap; } Table;
static void grow(Table *t, int strings) { long cap = t->cap ? t->cap * 2 : 16; long *slots = calloc(cap, sizeof(long));
  for (long i = 0; i < t->n; i++) { uint64_t h = strings ? hs(t->skeys[i]) : mix((uint64_t)t->keys[i]); long at = h & (cap - 1); while (slots[at]) at = (at + 1) & (cap - 1); slots[at] = i + 1; }
  free(t->slots); t->slots = slots; t->cap = cap; t->keys = realloc(t->keys, cap * sizeof(long)); t->values = realloc(t->values, cap * sizeof(long)); t->skeys = realloc(t->skeys, cap * sizeof(char *)); }
static long find(Table *t, long key, const char *skey) { if (!t->cap) return -1; uint64_t h = skey ? hs(skey) : mix((uint64_t)key); long at = h & (t->cap - 1);
  while (t->slots[at]) { long e = t->slots[at] - 1; if (skey ? !strcmp(t->skeys[e], skey) : t->keys[e] == key) return at; at = (at + 1) & (t->cap - 1); } return -1 - at; }
static void set(Table *t, long key, const char *skey, long value) { long at = find(t, key, skey); if (at >= 0) { t->values[t->slots[at] - 1] = value; return; }
  if (2 * (t->n + 1) > t->cap) { grow(t, skey != NULL); at = find(t, key, skey); } at = -1 - at; t->keys[t->n] = key; t->skeys[t->n] = skey ? strdup(skey) : NULL; t->values[t->n] = value; t->slots[at] = ++t->n; }
int main(void) { Table ints = {0}, words = {0}; char buf[32]; long hits = 0, sum = 0;
  for (long i = 0; i < 1000000; i++) set(&ints, i * 7, NULL, i);
  for (long i = 0; i < 2000000; i++) if (find(&ints, i, NULL) >= 0) hits++;
  for (long i = 0; i < 300000; i++) { snprintf(buf, sizeof buf, "w%ld", i % 100000); set(&words, 0, buf, i); }
  for (long i = 0; i < 100000; i++) { snprintf(buf, sizeof buf, "w%ld", i); long at = find(&words, 0, buf); if (at >= 0) sum += words.values[words.slots[at] - 1]; }
  printf("%ld\n", hits + sum + words.n); return 0; }
