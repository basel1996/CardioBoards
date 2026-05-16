const fs = require('fs');
const path = require('path');

const directory = './src';

const transformations = [
    { regex: /hover:border-slate-300/g, replacement: "hover:border-sidebar-hover" },
    { regex: /border-indigo-500/g, replacement: "border-primary" },
    { regex: /text-indigo-500/g, replacement: "text-primary" },
    { regex: /text-purple-500/g, replacement: "text-primary" },
    { regex: /text-teal-500/g, replacement: "text-primary" },
    { regex: /text-teal-700/g, replacement: "text-primary-hover" },
    { regex: /bg-teal-50/g, replacement: "bg-primary/10" },
    { regex: /border-teal-500/g, replacement: "border-primary" },
    { regex: /text-purple-700/g, replacement: "text-primary-hover" },
    { regex: /bg-purple-50/g, replacement: "bg-primary/10" },
    { regex: /border-purple-500/g, replacement: "border-primary" },
    { regex: /focus:ring-blue-500/g, replacement: "focus:ring-primary" },
    { regex: /bg-slate-300/g, replacement: "bg-sidebar-hover" },
    { regex: /bg-slate-200/g, replacement: "bg-border" },
    { regex: /text-blue-500/g, replacement: "text-primary" },
    { regex: /text-blue-400/g, replacement: "text-primary text-opacity-80" },
];

function processFile(filePath) {
    if (!filePath.endsWith('.tsx') && !filePath.endsWith('.ts')) return;
    let content = fs.readFileSync(filePath, 'utf8');
    
    for (let t of transformations) {
        content = content.replace(t.regex, t.replacement);
    }
    
    fs.writeFileSync(filePath, content, 'utf8');
}

function walk(dir) {
    const list = fs.readdirSync(dir);
    list.forEach(file => {
        const filePath = path.join(dir, file);
        const stat = fs.statSync(filePath);
        if (stat.isDirectory()) {
            walk(filePath);
        } else {
            processFile(filePath);
        }
    });
}

walk(directory);
console.log("Cleanup script done.");
