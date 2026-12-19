#!/bin/bash
# SPDX-FileCopyrightText: 2026 Giz Inc.
# SPDX-License-Identifier: Apache-2.0

# VokDB on ClickBench's shared driver (lib/benchmark-common.sh of github.com/ClickHouse/ClickBench): the server runs
# as a daemon, so the driver restarts it and drops the page cache before each query's first run, and runs the
# concurrent test with its own settings.
export BENCH_DOWNLOAD_SCRIPT="download-hits-tsv"
exec ../lib/benchmark-common.sh
