const fs = require('fs');
const path = require('path');

const directory = './src';

const transformations = [
    // Backgrounds
    { regex: /bg-slate-900/g, replacement: "bg-sidebar" },
    { regex: /bg-slate-800/g, replacement: "bg-sidebar-hover" },
    { regex: /bg-slate-100/g, replacement: "bg-page" },
    { regex: /bg-slate-50\/50/g, replacement: "bg-page" },
    { regex: /bg-slate-50/g, replacement: "bg-page" },
    { regex: /bg-white\/50/g, replacement: "bg-surface/50" },
    { regex: /bg-white\/10/g, replacement: "bg-white/10" },
    { regex: /bg-white/g, replacement: "bg-surface" },
    { regex: /bg-blue-600/g, replacement: "bg-primary" },
    { regex: /bg-blue-700/g, replacement: "bg-primary-hover" },
    { regex: /bg-blue-50/g, replacement: "bg-primary/10" },
    { regex: /bg-indigo-50/g, replacement: "bg-primary/10" },
    { regex: /bg-[a-z]+-500\/10/g, replacement: "bg-primary/10" },
    { regex: /bg-[a-z]+-600\/10/g, replacement: "bg-primary/10" },
    { regex: /bg-transparent/g, replacement: "bg-transparent" },
    { regex: /bg-red-100/g, replacement: "bg-danger-bg" },
    { regex: /bg-red-50/g, replacement: "bg-danger-bg" },
    { regex: /bg-amber-50/g, replacement: "bg-amber-500/10" },

    // Text
    { regex: /text-slate-900/g, replacement: "text-text-main" },
    { regex: /text-slate-800/g, replacement: "text-text-main" },
    { regex: /text-slate-700/g, replacement: "text-text-main text-opacity-90" },
    { regex: /text-slate-600/g, replacement: "text-text-muted text-opacity-90" },
    { regex: /text-slate-500/g, replacement: "text-text-muted" },
    { regex: /text-slate-400/g, replacement: "text-text-muted text-opacity-70" },
    { regex: /text-slate-300/g, replacement: "text-sidebar-text" },
    { regex: /text-blue-600/g, replacement: "text-primary" },
    { regex: /text-blue-700/g, replacement: "text-primary-hover" },
    { regex: /text-indigo-700/g, replacement: "text-primary" },
    { regex: /text-indigo-600/g, replacement: "text-primary" },
    { regex: /text-white/g, replacement: "text-primary-fg" },
    { regex: /text-red-700/g, replacement: "text-danger-fg" },
    { regex: /text-red-600/g, replacement: "text-danger-fg" },
    { regex: /text-red-500/g, replacement: "text-danger" },
    { regex: /text-emerald-600/g, replacement: "text-success" },
    { regex: /text-emerald-500/g, replacement: "text-success" },
    { regex: /text-emerald-400/g, replacement: "text-success text-opacity-80" },
    
    // Borders
    { regex: /border-slate-200/g, replacement: "border-border" },
    { regex: /border-slate-100/g, replacement: "border-border border-opacity-50" },
    { regex: /border-slate-700/g, replacement: "border-white/10" },
    { regex: /border-blue-600/g, replacement: "border-primary" },
    { regex: /border-blue-500/g, replacement: "border-primary" },
    { regex: /border-blue-200/g, replacement: "border-primary/30" },
    { regex: /border-blue-100/g, replacement: "border-primary/20" },
    { regex: /border-indigo-100/g, replacement: "border-primary/20" },
    { regex: /border-red-100/g, replacement: "border-danger-bg border-opacity-50" },
    { regex: /border-white\/10/g, replacement: "border-sidebar-hover" },

    // Focus rings
    { regex: /focus:ring-blue-500\/20/g, replacement: "focus:ring-primary/20" },
    
    // Hover text
    { regex: /hover:text-blue-600/g, replacement: "hover:text-primary" },
    { regex: /hover:text-blue-800/g, replacement: "hover:text-primary-hover" },
    
    // Fill/Stroke maybe?
    { regex: /text-white\/50/g, replacement: "text-sidebar-text opacity-50" },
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
console.log("Done modifying colors in TSX files.");
