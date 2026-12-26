import fs from 'node:fs';
import path from 'node:path';

const distDir = path.resolve('dist');
for (const rel of ['index.html', '404.html', '_headers', 'robots.txt', 'sitemap-index.xml', 'favicon.svg']) {
  if (!fs.existsSync(path.join(distDir, rel))) {
    console.error('MISSING:', rel);
    process.exit(1);
  }
}
console.log('PusatData Indonesia verification passed!');
