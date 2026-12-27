// Turns one drawing into a PNG: node drawing.mjs from.svg to.png. A process of its own, because a drawing can keep the converter busy for
// minutes, and only a process can be stopped.
import { readFileSync } from 'node:fs';
import sharp from 'sharp';

const [ from, to ] = process.argv.slice( 2 );
await sharp( readFileSync( from ), { density: 144 } ).png().toFile( to );
