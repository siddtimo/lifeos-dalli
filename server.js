const express = require('express');
const path = require('path');
const app = express();
const PORT = process.env.PORT || 3000;

app.disable('x-powered-by');
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  next();
});
app.use(express.json({ limit: '1mb' }));
app.use(express.static(path.join(__dirname, 'public'), {
  setHeaders(res, file) {
    if (file.endsWith('sw.js')) res.setHeader('Cache-Control', 'no-cache');
    else if (/\.(css|js|svg|webmanifest)$/.test(file)) res.setHeader('Cache-Control', 'public, max-age=3600');
  }
}));

const opportunities = [
  { id:'opp1', title:'VTU Internyet Internships', type:'Internship', org:'VTU', deadline:'2027-01-04', source:'https://vtu.internyet.in/internships', note:'VTU-registered companies. Verify listing, fee and duration on the official portal before applying.', tags:['CSE','Internship','Karnataka'] },
  { id:'opp2', title:'Unstop Internships & Hackathons', type:'Internship', org:'Unstop', deadline:'2027-01-31', source:'https://unstop.com/internships', note:'Filter remote / Bengaluru hybrid. Never pay a fee to apply.', tags:['Remote','Hackathon','CSE'] },
  { id:'opp3', title:'Internshala Work-From-Home Internships', type:'Internship', org:'Internshala', deadline:'2027-01-31', source:'https://internshala.com/internships/work-from-home-internship/', note:'Check stipend, duration and certificate terms on each listing.', tags:['Remote','Part-time','Student'] },
  { id:'opp4', title:'National Scholarship Portal', type:'Scholarship', org:'Government of India', deadline:'2027-03-31', source:'https://scholarships.gov.in/', note:'Official portal. Eligibility and dates vary by scheme — verify there.', tags:['Scholarship','Government'] },
  { id:'opp5', title:'myScheme — Government Schemes', type:'Government Scheme', org:'Government of India', deadline:'2027-12-31', source:'https://www.myscheme.gov.in/', note:'Find schemes by profile. Apply only via official links.', tags:['Government','Benefits'] },
  { id:'opp6', title:'GitHub Student Developer Pack', type:'Student Benefit', org:'GitHub', deadline:'2027-12-31', source:'https://education.github.com/pack', note:'Free tools for verified students.', tags:['Student','Developer','Free'] }
];

app.get('/api/health', (req, res) => res.json({ ok: true, app: 'LIFEOS', version: '2.0.0', time: new Date().toISOString() }));
app.get('/api/opportunities', (req, res) => res.json({ opportunities, disclaimer: 'Curated starting points. Always verify deadline and eligibility at the official source.' }));
app.get('*', (req, res) => {
  if (req.path.startsWith('/api/')) return res.status(404).json({ error: 'Not found' });
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

if (require.main === module) app.listen(PORT, () => console.log(`LIFEOS running at http://localhost:${PORT}`));
module.exports = app;
