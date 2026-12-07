#!/usr/bin/env python3
"""改过 js/ 或 css/ 后运行一次：给样式和所有 JS 模块换上同一个新版本号，避免浏览器新旧文件混用。"""
import json, pathlib, re, time

root = pathlib.Path(__file__).resolve().parent.parent
version = time.strftime('%Y%m%d%H%M%S')
modules = sorted(p.relative_to(root).as_posix() for p in (root / 'js').rglob('*.js'))
imports = {f'./{m}': f'./{m}?v={version}' for m in modules}
importmap = '<script type="importmap">' + json.dumps({'imports': imports}) + '</script>'

page = root / 'index.html'
html = page.read_text()
html = re.sub(r'  <script type="importmap">.*?</script>\n', '', html)
html = re.sub(r'  <script type="module" src="js/main\.js[^"]*"></script>',
              f'  {importmap}\n  <script type="module" src="js/main.js?v={version}"></script>', html)
html = re.sub(r'css/style\.css\?v=[^"]*', f'css/style.css?v={version}', html)
page.write_text(html)
print(version, len(modules), '个模块')
