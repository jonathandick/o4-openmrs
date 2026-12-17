#!/usr/bin/env node
// The O4 site build tool. Its code is TypeScript in ../src, run directly by Node, which strips
// the types itself (Node 22.18 and later). There is no compile step to forget.
// Commands and contract: specs/site-build-first-experiment.md.
import process from 'node:process';
import { main } from '../src/cli.ts';

process.exitCode = await main(process.argv.slice(2));
