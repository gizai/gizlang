# The student

`run.vok` asks a language model trained from nothing by `vok ai tokens | train` ([Training language
models](../../../../docs/guides/training.md)) through the engine that every other model runs on, and writes the
environment's own training text. No other model's weights, logits or text enter the student by this program.

## Run

```sh
bin/vok build --release bench/ai/llm/student/run.vok -o $S/student
student world data 40000000                       # the environment's own talks, as data/world.jsonl
student sums data 400000000                       # school sums told to their computed answers, as data/sums.jsonl
vok ai tokens data data/world.jsonl stories.txt   # the tokenizer and the token shards
vok ai train data model 20000 --size 30m          # goes on from the run that model/ holds
student verify model                              # the engine's logits against the training graph's
student score model                               # answers the student writes by itself, by kind of question
student blind model blind.jsonl                   # a blind set of bench/ai/llm/student/blind
student chat model < turns.txt
student sleep model data slept 64 800 5 gpu
```

`student train`, `held` and `pairs` are `vok ai train` and `vok ai score` with the suite's rows (suite.vok): the
speed, the held-out bits a byte and the pairs right.

## What is measured

- `train` says the loss, tokens a second and the model's TFLOP a second, and at each `keep` steps the held-out loss
  in nats a token and bits a byte (documents that no step trains on: one in fifty).
- `score` asks talks of seeds that no training talk has, and the student writes each answer by itself to the end of
  its turn. An answer counts when every letter is right, by kind: `sum`, `sort`, `home`, `moved` (the home after a
  move), `food`, `job`, `friend`, `chain` (a fact of a friend), `untold` (a fact not told: "I don't know."),
  `stranger`. `other words` asks the same questions in words that no training talk has, and counts an answer that
  holds the right word.
- `pairs` (`vok ai score`) gives the share of pairs where the good sentence is the likelier one (BLiMP's files have this form), or of
  questions (`context`, `endings`, `label`) where the right ending has the highest log probability a byte, as
  lm-eval's `acc_norm` (ARC, PIQA and HellaSwag in lm-eval's prompts have this form). No such set is training text.
- `blind` gives the answers that hold what a blind set expects, and the same after a restart. No blind set is
  training text.
- `verify` says how far the engine's logits are from the training graph's, on the host and on the GPU. A score
  counts only for a model whose distances are a BF16 rounding (about 1% of the largest logit).
- `sleep` says, for each night, what was read by day, what earlier facts were lost before it, the dreams and how
  many of them are told facts or invented, the old held-out loss before and after, and whether the night was kept.

## Other files

- `corpus.vok` writes a teacher's text for the student: dialogues, explanations and teach-then-ask talks from a served
  model's chat interface (text only). It waits while the serve is busy and stops when its calls slow down.
- `blind/` holds the blind sets of `blind`. They are test data only, never training text.

## Sleep

By day the student is told of new people and answers from the turns in its context. By night it trains on what it
was told, with the told turns taken away, on questions of made-up strangers with "I don't know.", and on old text in
half the rows. An earlier fact that it no longer answers is trained three times. Dreams (questions it asks itself)
are counted, told or invented, and never trained on: an answer nobody checked is not a fact.
The night's model is a candidate in `OUT.candidate`: it becomes `OUT` only when the old held-out loss rose by at
most 3% and it answers more than half of what it read by day with no told turn; else the night is undone: the run goes on from `OUT`, its weights, optimizers and step. Each
morning the engine loads `OUT` again: the weights are all that a day leaves.

## Results

The suite's numbers are kept with the benchmark results
(`vok bench record ai/llm/student`, from a model that `vok ai train mix base100 260000 --size 100m --rows 16` wrote: 2.1 B
tokens of FineWeb-Edu and Ultra-FineWeb, 21 hours on one RTX 4070 Ti SUPER).

The scores of that model and of `30m` after one pass over FineWeb-Edu (876 M tokens, 2.7 hours), 2026-11-15:

| Test | 100m | 30m |
| --- | --- | --- |
| Held-out text, bits a byte | 1.047 | 1.122 |
| BLiMP, 8 files of 1,000 pairs | 83.2% | 78.1% |
| `existential_there_quantifiers_1` | 961 | 974 |
| `determiner_noun_agreement_1` | 972 | 960 |
| `regular_plural_subject_verb_agreement_1` | 920 | 926 |
| `anaphor_gender_agreement` | 938 | 899 |
| `irregular_past_participle_verbs` | 801 | 886 |
| `wh_questions_object_gap` | 815 | 690 |
| `principle_A_c_command` | 629 | 592 |
| `npi_present_1` | 621 | 317 |
| ARC-Easy (2,376, chance 25%) | 42.4% | 37.2% |
| ARC-Challenge (1,172, chance 25%) | 24.0% | 22.9% |
| PIQA (1,838, chance 50%) | 60.7% | 56.8% |
| HellaSwag (10,042, chance 25%) | 31.2% | 28.3% |

The larger model learns structure across a clause: `wh_questions_object_gap` and `npi_present_1` gain most
("ever" needs a negation or a question). ARC-Challenge stays near chance.
