const fs = require('fs');

let content = fs.readFileSync('server.ts', 'utf8');

content = content.replace(
  /async function generateContentWithFallback\(options: any\) \{/,
  "async function generateContentWithFallback(options: any, reqRes?: express.Response) {"
);

content = content.replace(
  /if \(\!result\) throw new Error\("Empty response from AI"\);\s*return result;/g,
  `if (!result) throw new Error("Empty response from AI");
        if (reqRes) {
            reqRes.setHeader('X-Model-Used', model);
        }
        return result;`
);

content = content.replace(
  /const response = await generateContentWithFallback\(\{/g,
  "const response = await generateContentWithFallback({"
);

// We need to pass `res` in all the endpoints.
// Replace `});` at the end of `generateContentWithFallback` calls with `}, res);`
content = content.replace(
  /(const response = await generateContentWithFallback\(\{[\s\S]*?\}\s*\}\s*)\}\);/g,
  "$1}, res);"
);

content = content.replace(
  /(const response = await generateContentWithFallback\(\{[\s\S]*?\}\s*)\}\);/g,
  "$1}, res);"
);

// Specifically for /api/chat which is shorter
//        }
//      });
//      res.json({ text: getResponseText(response) });
// let's do a more robust approach:
fs.writeFileSync('server.ts', content);
