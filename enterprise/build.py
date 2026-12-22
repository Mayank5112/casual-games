"""Build enterprise/dist/enterprise.html from enterprise/src."""
import os, re
D = os.path.dirname(os.path.abspath(__file__))
src = lambda f: open(os.path.join(D, 'src', f), encoding='utf-8').read()
JS = ['data.js', 'rules.js', 'audio.js', 'cube.js', 'cards.js', 'conf.js', 'social.js', 'client.js']  # the rules engine runs on the server (server/engine.js)
html = ('<!DOCTYPE html>\n<html lang="en"><head><meta charset="utf-8">'
        '<meta name="viewport" content="width=device-width,initial-scale=1">'
        '<title>Mayank Enterprise</title><style>' + src('style.css') + '</style>\n</head>\n<body>\n'
        + src('markup.html') + '<script>\n' + '\n'.join(src(f) for f in JS) + '\n</script></body></html>\n')
os.makedirs(os.path.join(D, 'dist'), exist_ok=True)
open(os.path.join(D, 'dist', 'enterprise.html'), 'w', encoding='utf-8', newline='\n').write(html)
open(os.path.join(D, 'dist', 'check.js'), 'w', encoding='utf-8', newline='\n').write(re.search(r'<script>(.*)</script>', html, re.S).group(1))
print(len(html.encode('utf-8')), 'bytes')
