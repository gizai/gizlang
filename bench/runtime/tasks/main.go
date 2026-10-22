// Tasks at scale: the goroutine side of main.giz (README.md).
package main

import (
	"fmt"
	"os"
	"runtime"
	"strconv"
	"sync"
	"time"
)

func main() {
	runtime.GOMAXPROCS(1)
	n, _ := strconv.Atoi(os.Getenv("N"))
	rounds, err := strconv.Atoi(os.Getenv("ROUNDS"))
	if err != nil {
		rounds = 10
	}
	t0 := time.Now()
	var wg sync.WaitGroup
	results := make([]int, n)
	wg.Add(n)
	for i := 0; i < n; i++ {
		go func(i int) {
			for r := 0; r < rounds; r++ {
				runtime.Gosched()
			}
			results[i] = 1
			wg.Done()
		}(i)
	}
	t1 := time.Now()
	wg.Wait()
	t2 := time.Now()
	done := 0
	for _, v := range results {
		done += v
	}
	fmt.Printf("goroutines %d spawn %d ms, run+join %d ms\n", done, t1.Sub(t0).Milliseconds(), t2.Sub(t1).Milliseconds())
}
