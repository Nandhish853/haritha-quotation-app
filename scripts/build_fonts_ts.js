const fs = require('fs');
const path = require('path');

const regPath = path.join(__dirname, '..', 'src', 'lib', 'fonts', 'NotoSans-Regular.ttf');
const boldPath = path.join(__dirname, '..', 'src', 'lib', 'fonts', 'NotoSans-Bold.ttf');

const regB64 = fs.readFileSync(regPath).toString('base64');
const boldB64 = fs.readFileSync(boldPath).toString('base64');

const tsContent = `export const NOTO_SANS_REGULAR_B64 = '${regB64}';\nexport const NOTO_SANS_BOLD_B64 = '${boldB64}';\n`;

fs.writeFileSync(path.join(__dirname, '..', 'src', 'lib', 'fonts', 'notoSansBase64.ts'), tsContent);
console.log('Created notoSansBase64.ts successfully! Regular size:', regB64.length, 'Bold size:', boldB64.length);
