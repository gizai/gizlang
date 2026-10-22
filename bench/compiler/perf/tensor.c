// tensor.giz in C: i-k-j matmul (the inner loop vectorizes) and ten
// relu(a*b+c) passes, each into a fresh buffer, summed in double.
#include <stdio.h>
#include <stdlib.h>
int main(void) {
    const int n = 1024;
    float *a = malloc(sizeof(float) * n * n), *b = malloc(sizeof(float) * n * n), *c = calloc((size_t)n * n, sizeof(float));
    for (int i = 0; i < n * n; i++) { a[i] = (float)((i * 7) % 7) - 3.0f; b[i] = (float)((i * 5) % 5) - 2.0f; }
    for (int i = 0; i < n; i++)
        for (int p = 0; p < n; p++) { float v = a[i * n + p]; for (int j = 0; j < n; j++) c[i * n + j] += v * b[p * n + j]; }
    double total = 0;
    for (int i = 0; i < n * n; i++) total += c[i];
    const int m = 1 << 24;
    float *x = malloc(sizeof(float) * m), scale[1024];
    for (int i = 0; i < m; i++) x[i] = (float)i;
    for (int j = 0; j < 1024; j++) scale[j] = 0.5f;
    for (int r = 0; r < 10; r++) {
        float *y = malloc(sizeof(float) * m), add = (float)r - 4.0f;
        for (int i = 0; i < m; i++) { float v = x[i] * scale[i & 1023] + add; y[i] = v > 0 ? v : 0; }
        for (int i = 0; i < m; i++) total += y[i];
        free(y);
    }
    printf("%lld\n", (long long)total);
    return 0;
}
