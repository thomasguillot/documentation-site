# Control it from a script

Everything the app does, from the command line or over your own network.

## Turn the lamp off

```sh tab="Command line"
lampwick off --fade 60
```

```js tab="JavaScript"
await fetch( 'http://lampwick.local/off?fade=60', { method: 'POST' } );
```

## Every command

| Command | Option | Default | What it does |
| --- | --- | --- | --- |
| `off` | `--fade` | `60` | Turns the lamp off, over this many seconds |
| `on` | `--warm` | none | Turns it on, in a warm color |
| `status` | none | none | Says which lamps are on |

### What it answers

A command prints one line, and ends with 0 when the lamp did what you asked.
