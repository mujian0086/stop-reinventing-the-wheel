#!/usr/bin/env node
import { main, fail } from '../skills/srtw/scripts/cli.mjs'
main(process.argv.slice(2)).catch(fail)
