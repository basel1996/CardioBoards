const fs = require('fs');

let content = fs.readFileSync('server.ts', 'utf8');

content = content.replace(
  /        \},\n      \}\);\n      res\.json\(JSON\.parse\(getResponseText\(response\)\)\);/g,
  `        },
      }, res);
      res.json(JSON.parse(getResponseText(response)));`
);

fs.writeFileSync('server.ts', content);
