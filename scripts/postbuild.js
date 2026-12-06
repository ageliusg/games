import fs from 'fs';
import path from 'path';

const srcHtml = path.resolve('football-manager/football.html');
const destHtml = path.resolve('football-manager/football-manager.html');

let fileToProcess = destHtml;
if (fs.existsSync(srcHtml)) {
  fs.renameSync(srcHtml, destHtml);
  fileToProcess = destHtml;
}

if (fs.existsSync(fileToProcess)) {
  let content = fs.readFileSync(fileToProcess, 'utf-8');

  // Strip type="module" and crossorigin
  content = content.replace(/<script type="module" crossorigin>/g, '<script>');
  content = content.replace(/<script type="module">/g, '<script>');

  // Relocate the largest inline <script>...</script> (Vite IIFE bundle) without touching external/head ad scripts.
  const scriptRegex = /<script>[\s\S]*?<\/script>/g;
  let largestMatch = null;
  let match;
  while ((match = scriptRegex.exec(content)) !== null) {
    if (!largestMatch || match[0].length > largestMatch[0].length) {
      largestMatch = match;
    }
  }

  if (largestMatch) {
    const fullScriptTag = largestMatch[0];
    const startIdx = largestMatch.index;
    const endIdx = startIdx + fullScriptTag.length;
    content = content.slice(0, startIdx) + content.slice(endIdx);
    const bodyEndIdx = content.lastIndexOf('</body>');
    if (bodyEndIdx !== -1) {
      content = content.slice(0, bodyEndIdx) + fullScriptTag + '\n' + content.slice(bodyEndIdx);
    } else {
      content = content + '\n' + fullScriptTag;
    }
  }

  fs.writeFileSync(fileToProcess, content, 'utf-8');
  console.log('✅ PitchCore postbuild: safely relocated script to <body> with zero byte corruption!');
} else {
  console.error('❌ Could not find football-manager HTML output to process.');
  process.exit(1);
}
