#!/usr/bin/env python3
"""Inline engine.js, levels.js, budgets.json and game.js into a single index.html."""
import io, json, pathlib
here = pathlib.Path(__file__).parent
shell = (here/'shell.html').read_text(encoding='utf-8')
shell = (shell.replace('  --ink:#e8eefc; --dim:#8da2c4; --dim2:#5f7characters;\n',
                       '  --ink:#e8eefc; --dim:#8da2c4;\n')
              .replace('#2f4straight', '#2f4a74'))
out = (shell
  .replace('/*ENGINE*/',  '\n' + (here/'engine.js').read_text(encoding='utf-8') + '\n')
  .replace('/*LEVELS*/',  '\n' + (here/'levels.js').read_text(encoding='utf-8') + '\n')
  .replace('/*BUDGETS*/', '\nconst BUDGETS = ' + json.dumps(json.loads((here/'budgets.json').read_text())) + ';\n')
  .replace('/*GAME*/',    '\n' + (here/'game.js').read_text(encoding='utf-8') + '\n'))
(here/'index.html').write_text(out, encoding='utf-8')
print('index.html:', len(out.encode('utf-8')), 'bytes')
