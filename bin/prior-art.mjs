#!/usr/bin/env node
import { main, fail } from '../skills/prior-art-radar/scripts/cli.mjs'
main(process.argv.slice(2)).catch(fail)
