# Scoped reader pin recovery

This scenario is source only. It starts one actual authenticated storage process, and kills and
restarts it two times on the same admitted durable history. It observes the existing public reader
reclamation API.

> **Note:** It has one voter, one qualified local byte copy and one labelled domain, all explicit.
> It is not failover, WAN or physical power-loss evidence.

## Sequence

1. The fixture issues 34 reader capabilities at revision 2, and discards 33 tokens.
2. A retained removed object version proves that the actual reader pins persist over the first checkpoint and restart.
3. A scan before revocation must release nothing.
4. An explicit ACL revocation to revision 3 denies the old capability.
5. A new current capability must continue to work before and after reclamation and restart.
6. The second checkpoint and restart occur after the first committed page. Traversal continues from the cursor that the caller holds.

## Reclamation pages

- Each reclamation call examines at most one catalog row.
- Full pages always keep their last cursor, also the final full page. Only the empty page after it ends traversal.
- Exact counts of total examined and released rows charge malformed, legacy, future-generation and
  wrong-kind scoped records as examined rows, without a release.

## Assertions

- Administrator admission, exact ACL revision, count limits, cursor scope and refusal of an active capture have explicit assertions.
- The recovery snapshot must keep the current reader, staged, backup, unknown, malformed and future pins.
- Its derived root index must lose the retired version that only a reader held, keep the current and
  the unknown and backup bytes, and distinguish staging from permanent retention.
- Physical byte digests do not change: reader recovery does not delete bytes.

## Fixture preparation

- Unknown, legacy and wrong-kind pins are prepared offline through the native Volume and Lifecycle
  owners, in the exact directory that the daemon serves later.
- Ordinary public reader capabilities cannot make those records.
- There is no fake admin unpin, raw-capability replacement or alternative deletion route.

## Status

The scenario source passed the V16 source-only diagnostics, with the unreachable terminal assertion
tail kept in scan. Build and runtime execution have not run. The parent integrates and freezes the
source before those final gates.
