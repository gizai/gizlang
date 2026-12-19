# Facts in a GPT's weights: written against trained

`run.vok` compares two ways to put facts (subject, relation to object) into the same GPT shape of `@vok/ai/nn`:
`@vok/ai/written/facts`, which writes every weight and trains none, and AdamW training from a random start. The world has
256 entities and 8 relations; a chain is a question of two or three relations whose facts the world holds.

## Run

Build once and run on the GPU host (the written runs use the CPU only):

```sh
bin/vok build bench/ai/written/facts/run.vok -o $S/factsrun
scp $S/factsrun gpu-host:/tmp/vok/facts/
ssh gpu-host 'cd /tmp/vok/facts && ./factsrun written 256 512 768 1024'
ssh gpu-host 'cd /tmp/vok/facts && ./factsrun grown 512 8 500'
ssh gpu-host 'cd /tmp/vok/facts && ./factsrun trained 512 0.5 1500 gpu'
ssh gpu-host 'cd /tmp/vok/facts && ./factsrun sequential 512 8 100 gpu'
```

## Results

An RTX 4070 Ti SUPER host, 2026-11-14. Both networks have dim 256 and 1,024 MLP cells a layer. No chain is ever
written; the trained GPT sees the given share of the two-hop chains.

| Network | Facts | One hop | Two hops, not seen | Three hops |
| --- | --- | --- | --- | --- |
| Written | 512 | 100% | 100% of 1,025 | 100% of 2,000 |
| Written | 768 | 100% | 100% of 2,000 | 100% of 2,000 |
| Written | 1,024 | 100% | 77.5% | 26.1% |
| Trained, no chain seen | 512 | 100% (35 steps) | 1.4% | |
| Trained, half of the chains seen | 512 | 100% | 7.0% | |
| Trained, 90% of the chains seen | 512 | 100% | 20% | |

- A write takes 1 ms and keeps every fact before it. Training the 512 facts in 8 parts of 64, 100 steps each, leaves
  0 to 14% of each earlier part.
- `grown` starts with no fact and answers 8 rounds of 500 chain questions it never saw, asking a teacher only for
  the facts it does not hold. Right answers before each round's teaching: 0.8%, 61.8%, 88.6%, 97.8%, 99.4%, 98.6%,
  100%, 100%. Teacher calls a question: 0.70, 0.23, 0.07, 0.01, 0.01, 0.01, 0, 0. From its saved parameters alone it
  then answers 100% of the facts and of their two-hop and three-hop chains.

## Limits

- The network follows chains because its layers were written to; the comparison shows what training does not find
  in the same shape, not that the written network found it.
- The memory holds about as many facts as it has cells (1,024), and a chain fails before a single fact does.
- A fact costs 1,024 to 2,048 bits of f32 memory at these loads; its object is 8 bits of information.
- The score of an answer does not tell a fact the network does not hold once half the cells are in use (0.65 at
  512 facts against 0.99 for a held one). `Facts.holds` reads the record of what was written.
