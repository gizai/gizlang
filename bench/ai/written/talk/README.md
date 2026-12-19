# A talk with a Reader of written weights

`run.vok` trains a Reader (`@vok/ai/written/reader`: a GPT of dim 256 and 4 layers that keeps its facts in a written
memory of 1,024 cells) on the small English of `@vok/ai/written/english`: 64 people, 32 cities, 8 countries, 16 foods
and 16 jobs, five relations (lives in, likes, is in, works as, friend), five sentence forms and ten question forms
that follow one, two or three facts. Each training step draws a world it never saw, with a share of its facts (from
none to all) not written. `chat` then answers the lines of standard input: a sentence is written into the memory
with no gradient, a question is answered from it, and the file is saved again at the end.

## Run

```sh
bin/vok build --release bench/ai/written/talk/run.vok -o $S/talk
zstd -1 -q -c $S/talk | ssh gpu-host 'zstd -d -q -f -o /tmp/vok/facts/talk && chmod +x /tmp/vok/facts/talk'
ssh gpu-host 'cd /tmp/vok/facts && ./talk train reader.bin 3500 gpu'
ssh gpu-host 'cd /tmp/vok/facts && ./talk chat reader.bin < turns.txt'
```

## Results

An RTX 4070 Ti SUPER host, 2026-11-14: 3,500 training steps (about 20 minutes; the stop rule of 25 good worlds in a
row was not reached), a file of 22 MB. Worlds the training never drew, the share of questions answered as the
world says (`unknown` for a fact not written), by the facts a question follows:

| World | 1 fact | 2 facts | 3 facts |
| --- | --- | --- | --- |
| 288 sentences, read once by the Reader | 100.0% | 98.8% | 93.8% |
| then every person moved to another city (64 sentences over held facts) | 100.0% | 97.7% | 93.8% |
| half a world read (153 sentences), the rest to be unknown | 99.3% | 100.0% | 93.8% |
| studied alone | 100.0% | 98.8% | 96.9% |

- Studying alone, the Reader asks itself each of the 288 facts and takes the teacher's sentence where it says
  `unknown`: 288 of 288 in the first round, 0 in the second and third.
- A talk of 22 turns takes 0.4 s on the CPU, with the load and the save.

A talk (new names are bound to free entities as they come):

```text
> Maya lives in Vell.                        OK.
> Vell is in Orland.                         OK.
> Where does Maya live?                      Vell.
> Maya likes plums.                          OK.
> Omar works as a baker.                     OK.
> Maya's friend is Omar.                     OK.
> Omar lives in Tarn.                        OK.
> What does Omar like?                       I don't know.
> Tarn is in Kessia.                         OK.
> Omar likes bread.                          OK.
> Which country does Maya live in?           Orland.
> What does Maya's friend do?                Baker.
> Where does Maya's friend live?             Tarn.
> Which country does Maya's friend live in?  I don't know.        (wrong: Kessia)
> What does Maya's friend like?              Bread.
> Where does Lena live?                      I cannot read that: I know no person named lena.
> Maya is very tall.                         I cannot read that: a sentence of a form I was not taught ...
> Why is the sky blue?                       I cannot read that: a question of a form I was not taught ...
> Maya lives in Tarn.                        OK.
> Where does Maya live?                      Tarn.
> Which country does Maya live in?           I don't know.        (wrong: Kessia)
> What does Maya like?                       Plums.
```

After the process ended and started again with the saved file:

```text
> Where does Maya live?                      Tarn.
> What does Maya like?                       Plums.
> Who is Maya's friend?                      Omar.
> Which country does Maya's friend live in?  I don't know.        (wrong: Kessia)
> What does Omar do?                         Baker.
> Where is Vell?                             Orland.
> Where is Tarn?                             Kessia.
> What does Maya do?                         I don't know.
```

## Limits

- Two chains through `Tarn is in Kessia` fail in the talk above, though the fact itself is answered: a chain's second
  key comes from a value the Reader wrote itself, and the Reader says `unknown` when that key is off. Chains of two
  and three facts are 94 to 99% on whole worlds, not 100%.
- It reads only the five sentence forms and ten question forms it was trained on. Any other line is refused with
  its reason. No pronouns, no negation, no sentence with two facts.
- A name is bound to an entity in a table kept in the file, not in weights. The weights hold the facts between
  entities.
- The keys and values are fixed codes taught in training; a new relation needs training.
- 64 people, 32 cities, 8 countries, 16 foods and 16 jobs can have names. The memory holds about as many facts as
  it has cells.
