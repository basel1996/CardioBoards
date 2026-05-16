const fs = require('fs');

const replaceInFile = (file) => {
  let content = fs.readFileSync(file, 'utf8');
  
  // Replace card style
  content = content.replace(/bg-white p-6 rounded-x?l border border-slate-200 shadow-sm/g, 'card p-6');
  content = content.replace(/bg-white p-6 rounded-2xl shadow-sm border border-slate-200/g, 'card p-6');
  content = content.replace(/bg-white p-8 rounded-[a-zA-Z0-9]+ border border-slate-200 shadow-sm/g, 'card p-8');
  content = content.replace(/bg-white p-5 rounded-[a-zA-Z0-9]+ border border-slate-200 shadow-sm/g, 'card p-5');
  content = content.replace(/bg-white p-4 rounded-[a-zA-Z0-9]+ border border-slate-200 shadow-sm/g, 'card p-4');
  
  // Replace sub card style
  // content = content.replace(/bg-white border border-slate-200 rounded-lg shadow-sm/g, 'card-sub p-3');
  
  // Clean utilities
  content = content.replace(/bg-slate-50/g, 'bg-transparent');
  content = content.replace(/bg-slate-900/g, 'bg-[#1a1a1a]');
  
  fs.writeFileSync(file, content);
};

['src/App.tsx', 'src/Dashboard.tsx', 'src/Study.tsx', 'src/ExamMode.tsx'].forEach(replaceInFile);
